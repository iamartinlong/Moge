package httpapi

import (
	"errors"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/iamartinlong/Moge/server/internal/account"
	"github.com/iamartinlong/Moge/server/internal/media"
	"github.com/iamartinlong/Moge/server/internal/store"
)

type UploadItem = media.Item

func (a *API) listUploads(w http.ResponseWriter, r *http.Request) {
	items, err := media.Collect(a.store(r), currentAccountID(r))
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (a *API) uploadImage(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, int64(media.MaxImageBytes+2<<20))
	if err := r.ParseMultipartForm(4 << 20); err != nil {
		writeErr(w, http.StatusBadRequest, errors.New("上传数据不合法或超过大小限制"))
		return
	}
	defer func() {
		if r.MultipartForm != nil {
			_ = r.MultipartForm.RemoveAll()
		}
	}()
	file, fh, err := r.FormFile("file")
	if err != nil {
		writeErr(w, http.StatusBadRequest, errors.New("未收到图片文件（表单字段 file）"))
		return
	}
	defer file.Close()
	data, err := io.ReadAll(io.LimitReader(file, media.MaxImageBytes+1))
	if err != nil {
		writeErr(w, http.StatusBadRequest, errors.New("读取上传文件失败"))
		return
	}
	item, err := media.Save(a.store(r), currentAccountID(r), data, media.UploadInput{
		FileName: fh.Filename,
		GroupID:  r.FormValue("group_id"),
		Keywords: r.FormValue("keywords"),
	})
	if err != nil {
		status := http.StatusInternalServerError
		switch {
		case errors.Is(err, media.ErrEmptyImage),
			errors.Is(err, media.ErrImageTooLarge),
			errors.Is(err, media.ErrUnsupportedImage),
			errors.Is(err, media.ErrGroupNotFound):
			status = http.StatusBadRequest
		}
		writeErr(w, status, err)
		return
	}
	writeJSON(w, http.StatusCreated, item)
}

// updateUpload 修改图片显示名称和/或所属分组；物理文件名与 URL 保持不变，正文引用不会失效。
func (a *API) updateUpload(w http.ResponseWriter, r *http.Request) {
	name := chi.URLParam(r, "name")
	if !media.ValidName(name) {
		writeErr(w, http.StatusNotFound, errors.New("图片不存在"))
		return
	}
	st := a.store(r)
	path := filepath.Join(st.UploadDir(), name)
	info, err := os.Stat(path)
	if err != nil {
		if errors.Is(err, fs.ErrNotExist) {
			writeErr(w, http.StatusNotFound, errors.New("图片不存在"))
		} else {
			writeErr(w, http.StatusInternalServerError, err)
		}
		return
	}
	var in struct {
		DisplayName *string `json:"display_name"`
		GroupID     *string `json:"group_id"`
		Keywords    *string `json:"keywords"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, http.StatusBadRequest, err)
		return
	}
	metaMap, err := st.UploadMetaMap()
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	meta := metaMap[name]
	if meta.DisplayName == "" {
		meta.DisplayName = name
	}
	if in.DisplayName != nil {
		clean, ok := media.ValidDisplayName(*in.DisplayName)
		if !ok {
			writeErr(w, http.StatusBadRequest, errors.New("图片名称需为 1-100 个字符"))
			return
		}
		meta.DisplayName = clean
	}
	if in.GroupID != nil {
		groupID := strings.TrimSpace(*in.GroupID)
		if groupID != "" {
			if _, err := st.GetUploadGroup(groupID); err != nil {
				if errors.Is(err, store.ErrUploadGroupNotFound) {
					writeErr(w, http.StatusBadRequest, errors.New("所选分组不存在"))
				} else {
					writeErr(w, http.StatusInternalServerError, err)
				}
				return
			}
		}
		meta.GroupID = groupID
	}
	if in.Keywords != nil {
		keywords, ok := media.ValidKeywords(*in.Keywords)
		if !ok {
			writeErr(w, http.StatusBadRequest, errors.New("关键字最多 200 个字符"))
			return
		}
		meta.Keywords = keywords
	}
	meta.Name = name
	if err := st.SetUploadMeta(meta); err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, UploadItem{
		Name:        name,
		URL:         media.UploadURL(currentAccountID(r), name),
		DisplayName: meta.DisplayName,
		GroupID:     meta.GroupID,
		Keywords:    meta.Keywords,
		Size:        info.Size(),
		CreatedAt:   info.ModTime().UTC().Format(time.RFC3339),
	})
}

func (a *API) deleteUpload(w http.ResponseWriter, r *http.Request) {
	name := chi.URLParam(r, "name")
	if !media.ValidName(name) {
		writeErr(w, http.StatusNotFound, errors.New("图片不存在"))
		return
	}
	st := a.store(r)
	err := os.Remove(filepath.Join(st.UploadDir(), name))
	if errors.Is(err, fs.ErrNotExist) {
		writeErr(w, http.StatusNotFound, errors.New("图片不存在"))
		return
	}
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	if err := st.DeleteUploadMeta(name); err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func normalizeUploadNames(names []string) ([]string, error) {
	if len(names) == 0 {
		return nil, errors.New("请至少选择一张图片")
	}
	if len(names) > 10000 {
		return nil, errors.New("单次操作的图片数量过多")
	}
	seen := map[string]bool{}
	out := make([]string, 0, len(names))
	for _, name := range names {
		if !media.ValidName(name) {
			return nil, errors.New("包含非法的图片文件名")
		}
		if !seen[name] {
			seen[name] = true
			out = append(out, name)
		}
	}
	return out, nil
}

func (a *API) batchDeleteUploads(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Names []string `json:"names"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, http.StatusBadRequest, err)
		return
	}
	names, err := normalizeUploadNames(in.Names)
	if err != nil {
		writeErr(w, http.StatusBadRequest, err)
		return
	}
	st := a.store(r)
	dir := st.UploadDir()
	deleted := make([]string, 0, len(names))
	for _, name := range names {
		err := os.Remove(filepath.Join(dir, name))
		if err == nil {
			deleted = append(deleted, name)
			continue
		}
		if !errors.Is(err, fs.ErrNotExist) {
			writeErr(w, http.StatusInternalServerError, err)
			return
		}
		deleted = append(deleted, name)
	}
	if err := st.DeleteUploadMeta(deleted...); err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"deleted": len(deleted)})
}

func (a *API) moveUploads(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Names   []string `json:"names"`
		GroupID string   `json:"group_id"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, http.StatusBadRequest, err)
		return
	}
	names, err := normalizeUploadNames(in.Names)
	if err != nil {
		writeErr(w, http.StatusBadRequest, err)
		return
	}
	st := a.store(r)
	groupID := strings.TrimSpace(in.GroupID)
	if groupID != "" {
		if _, err := st.GetUploadGroup(groupID); err != nil {
			if errors.Is(err, store.ErrUploadGroupNotFound) {
				writeErr(w, http.StatusBadRequest, errors.New("所选分组不存在"))
			} else {
				writeErr(w, http.StatusInternalServerError, err)
			}
			return
		}
	}
	// 只为实际存在的文件写入元数据
	existing := make([]string, 0, len(names))
	for _, name := range names {
		if _, err := os.Stat(filepath.Join(st.UploadDir(), name)); err == nil {
			existing = append(existing, name)
		}
	}
	if err := st.MoveUploads(existing, groupID); err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"moved": len(existing)})
}

// ---- 图片分组 ----

func uploadGroupStatus(err error) int {
	switch {
	case errors.Is(err, store.ErrUploadGroupNotFound):
		return http.StatusNotFound
	case errors.Is(err, store.ErrUploadGroupExists):
		return http.StatusConflict
	case errors.Is(err, store.ErrInvalidUploadGroup):
		return http.StatusBadRequest
	default:
		return http.StatusInternalServerError
	}
}

func (a *API) listUploadGroups(w http.ResponseWriter, r *http.Request) {
	groups, err := media.ListGroups(a.store(r))
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": groups})
}

func (a *API) createUploadGroup(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Name string `json:"name"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, http.StatusBadRequest, err)
		return
	}
	group, err := a.store(r).CreateUploadGroup(in.Name)
	if err != nil {
		writeErr(w, uploadGroupStatus(err), err)
		return
	}
	writeJSON(w, http.StatusCreated, group)
}

func (a *API) renameUploadGroup(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Name string `json:"name"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, http.StatusBadRequest, err)
		return
	}
	group, err := a.store(r).RenameUploadGroup(chi.URLParam(r, "id"), in.Name)
	if err != nil {
		writeErr(w, uploadGroupStatus(err), err)
		return
	}
	writeJSON(w, http.StatusOK, group)
}

func (a *API) deleteUploadGroup(w http.ResponseWriter, r *http.Request) {
	if err := a.store(r).DeleteUploadGroup(chi.URLParam(r, "id")); err != nil {
		writeErr(w, uploadGroupStatus(err), err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// uploadStaticHandler 解析 /uploads/<account_id>/<name>，并兼容旧地址 /uploads/<name>（回落默认公众号）。
func uploadStaticHandler(acc *account.Service) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			http.NotFound(w, r)
			return
		}
		rest := strings.TrimPrefix(r.URL.Path, "/uploads/")
		accountID, name := "", rest
		if idx := strings.Index(rest, "/"); idx >= 0 {
			accountID, name = rest[:idx], rest[idx+1:]
		}
		if !media.ValidName(name) {
			http.NotFound(w, r)
			return
		}
		st, err := acc.StoreFor(accountID)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		path := filepath.Join(st.UploadDir(), name)
		if _, err := os.Stat(path); err != nil {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
		http.ServeFile(w, r, path)
	})
}
