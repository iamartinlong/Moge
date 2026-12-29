package httpapi

import (
	"context"
	"errors"
	"io"
	"io/fs"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/go-chi/chi/v5"

	"github.com/iamartinlong/Moge/server/internal/account"
	"github.com/iamartinlong/Moge/server/internal/store"
)

const accountHeader = "X-Account-Id"

type storeContextKey struct{}
type accountIDContextKey struct{}

// currentStore 返回当前请求所属公众号的 Store（由 withAccount 注入）。
func (a *API) store(r *http.Request) *store.Store {
	st, _ := r.Context().Value(storeContextKey{}).(*store.Store)
	return st
}

func currentAccountID(r *http.Request) string {
	id, _ := r.Context().Value(accountIDContextKey{}).(string)
	return id
}

// withAccount 按请求头 X-Account-Id 解析公众号；未传时回落到默认公众号，兼容旧脚本。
func (a *API) withAccount(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id := strings.TrimSpace(r.Header.Get(accountHeader))
		st, err := a.accounts.StoreFor(id)
		if err != nil {
			if errors.Is(err, account.ErrAccountNotFound) {
				writeErr(w, http.StatusNotFound, err)
			} else {
				writeErr(w, http.StatusInternalServerError, err)
			}
			return
		}
		if id == "" {
			if resolved, derr := a.accounts.DefaultAccountID(); derr == nil {
				id = resolved
			}
		}
		ctx := context.WithValue(r.Context(), storeContextKey{}, st)
		ctx = context.WithValue(ctx, accountIDContextKey{}, id)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func (a *API) listAccounts(w http.ResponseWriter, r *http.Request) {
	items, err := a.accounts.ListAccounts()
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (a *API) createAccount(w http.ResponseWriter, r *http.Request) {
	var in account.AccountInput
	if err := decode(r, &in); err != nil {
		writeErr(w, http.StatusBadRequest, err)
		return
	}
	item, err := a.accounts.CreateAccount(in)
	if err != nil {
		code := statusFor(err)
		if errors.Is(err, account.ErrAccountNameExists) {
			code = http.StatusConflict
		}
		writeErr(w, code, err)
		return
	}
	writeJSON(w, http.StatusCreated, item)
}

func (a *API) updateAccount(w http.ResponseWriter, r *http.Request) {
	var in account.AccountInput
	if err := decode(r, &in); err != nil {
		writeErr(w, http.StatusBadRequest, err)
		return
	}
	item, err := a.accounts.UpdateAccount(chi.URLParam(r, "id"), in)
	if err != nil {
		code := statusFor(err)
		if errors.Is(err, account.ErrAccountNameExists) {
			code = http.StatusConflict
		}
		writeErr(w, code, err)
		return
	}
	writeJSON(w, http.StatusOK, item)
}

func (a *API) deleteAccount(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if err := a.accounts.DeleteAccount(id); err != nil {
		writeErr(w, statusFor(err), err)
		return
	}
	// 归档后把该公众号从 MCP 令牌授权里移除，仅授权它的令牌会被吊销
	if err := a.auth.RemoveAccountFromTokens(id); err != nil {
		log.Printf("清理公众号 %s 的 MCP 令牌授权失败: %v", id, err)
	}
	w.WriteHeader(http.StatusNoContent)
}

const maxAvatarBytes = 5 << 20

var avatarNameRe = regexp.MustCompile(`^[0-9A-Za-z_-]{1,100}\.(png|jpg|jpeg|gif|webp)$`)

func (a *API) uploadAccountAvatar(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	acc, err := a.accounts.GetAccount(id)
	if err != nil {
		writeErr(w, statusFor(err), err)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, int64(maxAvatarBytes+1<<20))
	if err := r.ParseMultipartForm(2 << 20); err != nil {
		writeErr(w, http.StatusBadRequest, errors.New("上传数据不合法或超过大小限制"))
		return
	}
	defer func() {
		if r.MultipartForm != nil {
			_ = r.MultipartForm.RemoveAll()
		}
	}()
	file, _, err := r.FormFile("file")
	if err != nil {
		writeErr(w, http.StatusBadRequest, errors.New("未收到头像文件（表单字段 file）"))
		return
	}
	defer file.Close()
	data, err := io.ReadAll(io.LimitReader(file, maxAvatarBytes+1))
	if err != nil {
		writeErr(w, http.StatusBadRequest, errors.New("读取头像文件失败"))
		return
	}
	if len(data) == 0 {
		writeErr(w, http.StatusBadRequest, errors.New("头像文件为空"))
		return
	}
	if len(data) > maxAvatarBytes {
		writeErr(w, http.StatusBadRequest, errors.New("头像不能超过 5MB"))
		return
	}
	ext := ""
	switch http.DetectContentType(data) {
	case "image/png":
		ext = ".png"
	case "image/jpeg":
		ext = ".jpg"
	case "image/gif":
		ext = ".gif"
	case "image/webp":
		ext = ".webp"
	default:
		writeErr(w, http.StatusBadRequest, errors.New("只支持 PNG / JPG / GIF / WEBP 图片"))
		return
	}
	dir := a.accounts.AvatarDir()
	if err := os.MkdirAll(dir, 0o755); err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	name := id + "-" + store.NewID() + ext
	if err := os.WriteFile(filepath.Join(dir, name), data, 0o644); err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	avatarURL := "/avatars/" + name
	updated, err := a.accounts.UpdateAccount(acc.ID, account.AccountInput{
		Name:        acc.Name,
		Description: acc.Description,
		Color:       acc.Color,
		Avatar:      avatarURL,
	})
	if err != nil {
		_ = os.Remove(filepath.Join(dir, name))
		writeErr(w, statusFor(err), err)
		return
	}
	if strings.HasPrefix(acc.Avatar, "/avatars/") {
		old := filepath.Base(acc.Avatar)
		if avatarNameRe.MatchString(old) {
			_ = os.Remove(filepath.Join(dir, old))
		}
	}
	writeJSON(w, http.StatusOK, updated)
}

func avatarStaticHandler(dir string) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			http.NotFound(w, r)
			return
		}
		name := strings.TrimPrefix(r.URL.Path, "/avatars/")
		if !avatarNameRe.MatchString(name) {
			http.NotFound(w, r)
			return
		}
		f, err := os.Open(filepath.Join(dir, name))
		if err != nil {
			if errors.Is(err, fs.ErrNotExist) {
				http.NotFound(w, r)
				return
			}
			http.Error(w, "读取头像失败", http.StatusInternalServerError)
			return
		}
		defer f.Close()
		info, err := f.Stat()
		if err != nil || info.IsDir() {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
		http.ServeContent(w, r, name, info.ModTime().UTC(), f)
	})
}
