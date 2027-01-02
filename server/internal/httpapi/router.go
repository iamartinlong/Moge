package httpapi

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"strconv"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"

	"github.com/iamartinlong/Moge/server/internal/account"
	"github.com/iamartinlong/Moge/server/internal/auth"
	"github.com/iamartinlong/Moge/server/internal/mcpapi"
	"github.com/iamartinlong/Moge/server/internal/store"
	"github.com/iamartinlong/Moge/server/internal/webapp"
)

type API struct {
	accounts     *account.Service
	auth         *auth.Service
	limiter      *loginLimiter
	setupLimiter *loginLimiter
	mcp          http.Handler
	version      string
	spa          bool
}

// Options 传运行期才确定的服务面设置。
type Options struct {
	// AllowPublic 表示用户显式用了 -allow-public，监听地址不再是回环。
	// 这时 Host 检查失去意义，改为严格要求 Origin 与 Host 同源。
	AllowPublic bool
}

func New(accounts *account.Service, authSvc *auth.Service, version string, opt Options) http.Handler {
	a := &API{
		accounts:     accounts,
		auth:         authSvc,
		limiter:      newLoginLimiter(),
		setupLimiter: newLoginLimiter(),
		mcp:          mcpapi.New(accounts, authSvc, version),
		version:      version,
	}
	r := chi.NewRouter()
	r.Use(middleware.Recoverer)
	r.Use(securityHeaders)
	r.Use(middleware.Compress(5,
		"text/html", "text/plain", "text/css", "text/javascript", "application/javascript",
		"application/json", "application/xml", "image/svg+xml"))
	r.Use(originGuard(opt.AllowPublic))

	r.Route("/api", func(r chi.Router) {
		r.NotFound(func(w http.ResponseWriter, r *http.Request) {
			writeErr(w, http.StatusNotFound, errors.New("接口不存在"))
		})
		r.MethodNotAllowed(func(w http.ResponseWriter, r *http.Request) {
			writeErr(w, http.StatusMethodNotAllowed, errors.New("不支持的请求方法"))
		})
		r.Get("/health", a.health)
		r.Get("/auth/status", a.authStatus)
		r.Post("/auth/setup", a.authSetup)
		r.Post("/auth/login", a.authLogin)
		r.Post("/auth/logout", a.authLogout)

		r.Group(func(r chi.Router) {
			r.Use(a.requireAuth)
			r.Use(a.withAccount)
			r.Get("/auth/me", a.authMe)
			r.Post("/auth/change-password", a.changePassword)
			r.Get("/accounts", a.listAccounts)
			r.Post("/accounts", a.createAccount)
			r.Put("/accounts/{id}", a.updateAccount)
			r.Delete("/accounts/{id}", a.deleteAccount)
			r.Post("/accounts/{id}/avatar", a.uploadAccountAvatar)
			r.Get("/dashboard", a.dashboard)
			r.Get("/articles", a.listArticles)
			r.Post("/articles", a.createArticle)
			r.Get("/articles/{id}", a.getArticle)
			r.Put("/articles/{id}", a.putArticle)
			r.Delete("/articles/{id}", a.deleteArticle)
			r.Put("/articles/{id}/group", a.setArticleGroup)
			r.Get("/article-groups", a.listArticleGroups)
			r.Post("/article-groups", a.createArticleGroup)
			r.Put("/article-groups/{id}", a.renameArticleGroup)
			r.Delete("/article-groups/{id}", a.deleteArticleGroup)
			r.Get("/presets", a.listPresets)
			r.Post("/presets", a.createPreset)
			r.Put("/presets/{id}", a.putPreset)
			r.Delete("/presets/{id}", a.deletePreset)
			r.Get("/settings", a.getSettings)
			r.Put("/settings", a.putSettings)
			r.Get("/backup", a.backup)
			r.Post("/import", a.importArchive)
			r.Post("/reindex", a.reindex)
			r.Get("/mcp-tokens", a.listTokens)
			r.Post("/mcp-tokens", a.createToken)
			r.Delete("/mcp-tokens/{id}", a.deleteToken)
			r.Get("/trash", a.listTrash)
			r.Post("/trash/{id}/restore", a.restoreTrash)
			r.Delete("/trash/{id}", a.purgeTrash)
			r.Get("/uploads", a.listUploads)
			r.Post("/uploads", a.uploadImage)
			r.Post("/uploads/batch-delete", a.batchDeleteUploads)
			r.Post("/uploads/move", a.moveUploads)
			r.Put("/uploads/{name}", a.updateUpload)
			r.Delete("/uploads/{name}", a.deleteUpload)
			r.Get("/upload-groups", a.listUploadGroups)
			r.Post("/upload-groups", a.createUploadGroup)
			r.Put("/upload-groups/{id}", a.renameUploadGroup)
			r.Delete("/upload-groups/{id}", a.deleteUploadGroup)
			r.Get("/drawings", a.listDrawings)
			r.Post("/drawings", a.createDrawing)
			r.Get("/drawings/trash", a.listDrawingTrash)
			r.Post("/drawings/trash/clear", a.clearDrawingTrash)
			r.Get("/drawings/{id}", a.getDrawing)
			r.Put("/drawings/{id}", a.putDrawing)
			r.Patch("/drawings/{id}", a.renameDrawing)
			r.Delete("/drawings/{id}", a.deleteDrawing)
			r.Post("/drawings/{id}/duplicate", a.duplicateDrawing)
			r.Post("/drawings/{id}/restore", a.restoreDrawing)
			r.Delete("/drawings/{id}/purge", a.purgeDrawing)
			r.Get("/drawings/{id}/versions", a.listDrawingVersions)
			r.Get("/drawings/{id}/versions/{version}", a.getDrawingVersion)
			r.Post("/drawings/{id}/versions/{version}/restore", a.restoreDrawingVersion)
			r.Get("/drawings/{id}/thumbnail", a.getDrawingThumbnail)
			r.Put("/drawings/{id}/thumbnail", a.putDrawingThumbnail)
		})
	})

	// MCP 使用独立访问令牌鉴权，不走浏览器 JWT；限制单次请求体避免内存/磁盘滥用。
	r.Handle("/mcp", limitRequestBody(20<<20, a.mcp))
	// 文章图片静态访问：/uploads/<account_id>/<name>，也兼容旧版 /uploads/<name>
	r.Handle("/uploads/*", uploadStaticHandler(accounts))
	// 公众号头像静态访问
	r.Handle("/avatars/*", avatarStaticHandler(accounts.AvatarDir()))

	spa, err := webapp.Handler()
	if err != nil {
		log.Printf("未找到内嵌前端产物（开发模式正常）：%v；本次仅提供 /api", err)
		return r
	}
	a.spa = true
	r.Handle("/*", spa)
	return r
}

// securityHeaders 为所有响应补充基础安全头；CSP 限制脚本仅来自本站，配合编辑器 HTML 净化形成双重防护。
func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("X-Frame-Options", "DENY")
		h.Set("Referrer-Policy", "strict-origin-when-cross-origin")
		h.Set("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
		h.Set("Content-Security-Policy",
			"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https:; "+
				"img-src 'self' data: blob: https: http:; font-src 'self' data:; connect-src 'self'; "+
				"worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'")
		next.ServeHTTP(w, r)
	})
}

func limitRequestBody(max int64, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Body != nil {
			r.Body = http.MaxBytesReader(w, r.Body, max)
		}
		next.ServeHTTP(w, r)
	})
}

// originGuard 拦住「别的网页盲发过来的写请求」。服务只监听回环，但浏览器里任何页面都能
// 向 127.0.0.1 发简单请求，multipart 的 /api/import 连预检都不触发，跨源写因此能静默发生。
// 判据按可靠性排：Sec-Fetch-Site 最准 → Origin（只放过回环主机，vite 的 5173 开发页要用）
// → 两个头都没有才当作 curl 与本机脚本。回环模式下还额外校验 Host 本身是回环名：
// DNS rebinding 会把「同源」变成真的同源，只有 Host 还分得出来。
func originGuard(allowPublic bool) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if !allowPublic && !isLoopbackHost(requestHost(r)) {
				rejectOrigin(w, r, "Host: "+r.Host)
				return
			}
			switch r.Method {
			case http.MethodGet, http.MethodHead, http.MethodOptions:
				next.ServeHTTP(w, r)
				return
			}

			site := r.Header.Get("Sec-Fetch-Site")
			origin := r.Header.Get("Origin")
			if site != "" && site != "same-origin" && site != "same-site" && site != "none" {
				rejectOrigin(w, r, "Sec-Fetch-Site: "+site)
				return
			}
			if site == "cross-site" {
				rejectOrigin(w, r, "Sec-Fetch-Site: "+site)
				return
			}
			if origin == "" {
				// 没有 Origin 的本机脚本（curl 等）放行；但浏览器明确标记 same-site 的写请求
				// 可能来自兄弟子域，不能仅凭 Sec-Fetch-Site 放行。
				if site == "same-site" {
					rejectOrigin(w, r, "Sec-Fetch-Site: "+site)
					return
				}
				next.ServeHTTP(w, r)
				return
			}
			u, err := url.Parse(origin)
			if err != nil || u.Scheme == "null" || u.Host == "" {
				rejectOrigin(w, r, "Origin: "+origin)
				return
			}
			if allowPublic {
				// 公网模式必须严格同源；same-site（兄弟子域）不算同源
				if (u.Scheme == "http" || u.Scheme == "https") && u.Host == r.Host {
					next.ServeHTTP(w, r)
					return
				}
				rejectOrigin(w, r, "Origin: "+origin)
				return
			}
			if u.Scheme == "http" && isLoopbackHost(u.Hostname()) {
				next.ServeHTTP(w, r)
				return
			}
			rejectOrigin(w, r, "Origin: "+origin)
		})
	}
}

func requestHost(r *http.Request) string {
	if h, _, err := net.SplitHostPort(r.Host); err == nil {
		return h
	}
	return r.Host
}

func isLoopbackHost(host string) bool {
	if strings.EqualFold(host, "localhost") {
		return true
	}
	ip := net.ParseIP(strings.Trim(host, "[]"))
	return ip != nil && ip.IsLoopback()
}

func rejectOrigin(w http.ResponseWriter, r *http.Request, detail string) {
	log.Printf("拒绝跨源写请求：%s %s（%s）", r.Method, r.URL.Path, detail)
	writeErr(w, http.StatusForbidden, fmt.Errorf("该接口只接受来自本机页面的写请求"))
}

func (a *API) health(w http.ResponseWriter, r *http.Request) {
	fts := false
	if st, err := a.accounts.StoreFor(""); err == nil {
		fts = st.FTSAvailable()
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"status":     "ok",
		"version":    a.version,
		"articles":   a.accounts.TotalArticles(),
		"fts":        fts,
		"spa_served": a.spa,
	})
}

func (a *API) listArticles(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query().Get("q")
	status := r.URL.Query().Get("status")
	group := strings.TrimSpace(r.URL.Query().Get("group"))
	limit := atoiOr(r.URL.Query().Get("limit"), 50)
	offset := atoiOr(r.URL.Query().Get("offset"), 0)
	items, total, err := a.store(r).ListFiltered(q, status, group, limit, offset)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items, "total": total})
}

func (a *API) createArticle(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Title string `json:"title"`
		Body  string `json:"body"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, http.StatusBadRequest, err)
		return
	}
	d, err := a.store(r).Create(in.Title, in.Body)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusCreated, d)
}

func (a *API) getArticle(w http.ResponseWriter, r *http.Request) {
	d, err := a.store(r).Get(chi.URLParam(r, "id"))
	if err != nil {
		writeErr(w, statusFor(err), err)
		return
	}
	writeJSON(w, http.StatusOK, d)
}

func (a *API) putArticle(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	var d store.Detail
	if err := decode(r, &d); err != nil {
		writeErr(w, http.StatusBadRequest, err)
		return
	}
	d.ID = id
	saved, err := a.store(r).Save(d)
	if err != nil {
		writeErr(w, statusFor(err), err)
		return
	}
	writeJSON(w, http.StatusOK, saved)
}

func (a *API) deleteArticle(w http.ResponseWriter, r *http.Request) {
	if err := a.store(r).Delete(chi.URLParam(r, "id")); err != nil {
		writeErr(w, statusFor(err), err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (a *API) listPresets(w http.ResponseWriter, r *http.Request) {
	items, err := a.accounts.ListPresets()
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (a *API) createPreset(w http.ResponseWriter, r *http.Request) {
	var p store.Preset
	if err := decode(r, &p); err != nil {
		writeErr(w, http.StatusBadRequest, err)
		return
	}
	p.ID = ""
	p.BuiltIn = false
	saved, err := a.accounts.SavePreset(p)
	if err != nil {
		writeErr(w, statusFor(err), err)
		return
	}
	writeJSON(w, http.StatusCreated, saved)
}

func (a *API) putPreset(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	existing, err := a.accounts.GetPreset(id)
	if err != nil {
		writeErr(w, statusFor(err), err)
		return
	}
	var p store.Preset
	if err := decode(r, &p); err != nil {
		writeErr(w, http.StatusBadRequest, err)
		return
	}
	p.ID = id
	p.BuiltIn = existing.BuiltIn
	saved, err := a.accounts.SavePreset(p)
	if err != nil {
		writeErr(w, statusFor(err), err)
		return
	}
	writeJSON(w, http.StatusOK, saved)
}

func (a *API) deletePreset(w http.ResponseWriter, r *http.Request) {
	if err := a.accounts.DeletePreset(chi.URLParam(r, "id")); err != nil {
		writeErr(w, statusFor(err), err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (a *API) getSettings(w http.ResponseWriter, r *http.Request) {
	items, err := a.accounts.ListSettings()
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, items)
}

func (a *API) putSettings(w http.ResponseWriter, r *http.Request) {
	var in map[string]json.RawMessage
	if err := decode(r, &in); err != nil {
		writeErr(w, http.StatusBadRequest, err)
		return
	}
	items, err := a.accounts.PutSettings(in)
	if err != nil {
		writeErr(w, statusFor(err), err)
		return
	}
	writeJSON(w, http.StatusOK, items)
}

func (a *API) reindex(w http.ResponseWriter, r *http.Request) {
	st := a.store(r)
	if err := st.Reindex(); err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"articles": st.Count(), "fts": st.FTSAvailable()})
}

func statusFor(err error) int {
	switch {
	case errors.Is(err, store.ErrNotFound), errors.Is(err, account.ErrAccountNotFound):
		return http.StatusNotFound
	case errors.Is(err, account.ErrAccountNameExists), errors.Is(err, account.ErrLastAccount), errors.Is(err, store.ErrDrawingConflict),
		errors.Is(err, store.ErrDrawingTrashConflict), errors.Is(err, store.ErrDrawingRestoreConflict):
		return http.StatusConflict
	case errors.Is(err, account.ErrInvalidAccount), errors.Is(err, account.ErrInvalidPresetName),
		errors.Is(err, account.ErrBuiltInPresetDelete), errors.Is(err, store.ErrInvalidStatus),
		errors.Is(err, store.ErrInvalidDrawing), errors.Is(err, store.ErrInvalidDrawingTitle),
		errors.Is(err, store.ErrInvalidDrawingVersion), errors.Is(err, store.ErrInvalidDrawingThumb):
		return http.StatusBadRequest
	default:
		return http.StatusInternalServerError
	}
}

const maxBody = 32 << 20

func decode(r *http.Request, v any) error {
	body := io.LimitReader(r.Body, maxBody)
	defer r.Body.Close()
	if err := json.NewDecoder(body).Decode(v); err != nil {
		return fmt.Errorf("请求体不是合法 JSON: %w", err)
	}
	return nil
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func writeErr(w http.ResponseWriter, code int, err error) {
	if code >= 500 {
		log.Printf("API 内部错误: %v", err)
		err = errors.New("服务器内部错误")
	}
	writeJSON(w, code, map[string]any{"error": err.Error()})
}

func atoiOr(s string, fallback int) int {
	if s == "" {
		return fallback
	}
	n, err := strconv.Atoi(s)
	if err != nil || n < 0 {
		return fallback
	}
	return n
}
