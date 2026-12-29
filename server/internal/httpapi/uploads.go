package httpapi

import (
	"errors"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"

	"github.com/iamartinlong/Moge/server/internal/account"
	"github.com/iamartinlong/Moge/server/internal/store"
)

const maxImageBytes = 10 << 20

var uploadNameRe = regexp.MustCompile(`^[0-9A-Za-z_-]{6,80}\.(png|jpg|jpeg|gif|webp)$`)

type UploadItem struct {
	Name        string `json:"name"`
	URL         string `json:"url"`
	DisplayName string `json:"display_name"`
	GroupID     string `json:"group_id"`
	Keywords    string `json:"keywords"`
	Size        int64  `json:"size"`
	CreatedAt   string `json:"created_at"`
}

func uploadURL(accountID, name string) string {
	return "/uploads/" + accountID + "/" + name
}

func cleanUploadDisplayName(raw, fallback string) string {
	raw = strings.TrimSpace(filepath.Base(strings.ReplaceAll(raw, "\\", "/")))
	if raw == "" || raw == "." || raw == "/" {
		return fallback
	}
	runes := []rune(raw)
	if len(runes) > 100 {
		runes = runes[:100]
	}
	return string(runes)
}

func cleanUploadKeywords(raw string) string {
	raw = strings.TrimSpace(raw)
	runes := []rune(raw)
	if len(runes) > 200 {
		runes = runes[:200]
	}
	return string(runes)
}

func validUploadKeywords(raw string) (string, bool) {
	raw = strings.TrimSpace(raw)
	if utf8.RuneCountInString(raw) > 200 {
		return "", false
	}
	return raw, true
}

func validUploadDisplayName(name string) (string, bool) {
	name = strings.TrimSpace(name)
	n := utf8.RuneCountInString(name)
	if n < 1 || n > 100 {
		return "", false
	}
	return name, true
}

// collectUploads 合并真实文件与 upload_meta（显示名、分组），保证以文件系统为准。
func collectUploads(st *store.Store, accountID string) ([]UploadItem, error) {
	entries, err := os.ReadDir(st.UploadDir())
	if err != nil && !errors.Is(err, fs.ErrNotExist) {
		return nil, err
	}
	meta, err := st.UploadMetaMap()
	if err != nil {
		return nil, err
	}
	items := make([]UploadItem, 0, len(entries))
	for _, entry := range entries {
		if entry.IsDir() || !uploadNameRe.MatchString(entry.Name()) {
			continue
		}
		info, err := entry.Info()
		if err != nil {
			continue
		}
		m := meta[entry.Name()]
		display := m.DisplayName
		if display == "" {
			display = entry.Name()
		}
		items = append(items, UploadItem{
			Name:        entry.Name(),
			URL:         uploadURL(accountID, entry.Name()),
			DisplayName: display,
			GroupID:     m.GroupID,
			Keywords:    m.Keywords,
			Size:        info.Size(),
			CreatedAt:   info.ModTime().UTC().Format(time.RFC3339),
		})
	}
	sort.Slice(items, func(i, j int) bool { return items[i].CreatedAt > items[j].CreatedAt })
	return items, nil
}

func (a *API) listUploads(w http.ResponseWriter, r *http.Request) {
	items, err := collectUploads(a.store(r), currentAccountID(r))
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (a *API) uploadImage(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, int64(maxImageBytes+2<<20))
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
	data, err := io.ReadAll(io.LimitReader(file, maxImageBytes+1))
	if err != nil {
		writeErr(w, http.StatusBadRequest, errors.New("读取上传文件失败"))
		return
	}
	if len(data) == 0 {
		writeErr(w, http.StatusBadRequest, errors.New("图片文件为空"))
		return
	}
	if len(data) > maxImageBytes {
		writeErr(w, http.StatusBadRequest, errors.New("图片不能超过 10MB"))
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
	st := a.store(r)
	groupID := strings.TrimSpace(r.FormValue("group_id"))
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
	dir := st.UploadDir()
	if err := os.MkdirAll(dir, 0o755); err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	name := store.NewID() + ext
	path := filepath.Join(dir, name)
	if err := os.WriteFile(path, data, 0o644); err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	displayName := name
	if fh != nil {
		displayName = cleanUploadDisplayName(fh.Filename, name)
	}
	keywords := cleanUploadKeywords(r.FormValue("keywords"))
	if err := st.SetUploadMeta(store.UploadMeta{Name: name, DisplayName: displayName, GroupID: groupID, Keywords: keywords}); err != nil {
		_ = os.Remove(path)
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusCreated, UploadItem{
		Name:        name,
		URL:         uploadURL(currentAccountID(r), name),
		DisplayName: displayName,
		GroupID:     groupID,
		Keywords:    keywords,
		Size:        int64(len(data)),
		CreatedAt:   time.Now().UTC().Format(time.RFC3339),
	})
}

// updateUpload 修改图片显示名称和/或所属分组；物理文件名与 URL 保持不变，正文引用不会失效。
func (a *API) updateUpload(w http.ResponseWriter, r *http.Request) {
	name := chi.URLParam(r, "name")
	if !uploadNameRe.MatchString(name) {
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
		clean, ok := validUploadDisplayName(*in.DisplayName)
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
		keywords, ok := validUploadKeywords(*in.Keywords)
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
		URL:         uploadURL(currentAccountID(r), name),
		DisplayName: meta.DisplayName,
		GroupID:     meta.GroupID,
		Keywords:    meta.Keywords,
		Size:        info.Size(),
		CreatedAt:   info.ModTime().UTC().Format(time.RFC3339),
	})
}

func (a *API) deleteUpload(w http.ResponseWriter, r *http.Request) {
	name := chi.URLParam(r, "name")
	if !uploadNameRe.MatchString(name) {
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
	_ = st.DeleteUploadMeta(name)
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
		if !uploadNameRe.MatchString(name) {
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
	st := a.store(r)
	groups, err := st.ListUploadGroups()
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	// 计数直接来自 upload_meta，避免为了分组计数再做一次上传目录全量扫描
	meta, err := st.UploadMetaMap()
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	counts := map[string]int{}
	for _, m := range meta {
		if m.GroupID != "" {
			counts[m.GroupID]++
		}
	}
	for i := range groups {
		groups[i].Count = counts[groups[i].ID]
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
		if !uploadNameRe.MatchString(name) {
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
