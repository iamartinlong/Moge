package httpapi

import (
	"context"
	"errors"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/iamartinlong/Moge/server/internal/account"
	"github.com/iamartinlong/Moge/server/internal/auth"
)

const authCookieName = "moge_token"

type userContextKey struct{}

func currentUser(r *http.Request) *auth.User {
	u, _ := r.Context().Value(userContextKey{}).(*auth.User)
	return u
}

func bearerFromRequest(r *http.Request) string {
	if h := r.Header.Get("Authorization"); h != "" {
		parts := strings.SplitN(h, " ", 2)
		if len(parts) == 2 && strings.EqualFold(parts[0], "bearer") {
			return strings.TrimSpace(parts[1])
		}
	}
	if c, err := r.Cookie(authCookieName); err == nil {
		return c.Value
	}
	return ""
}

func isHTTPS(r *http.Request) bool {
	if r.TLS != nil {
		return true
	}
	return strings.EqualFold(r.Header.Get("X-Forwarded-Proto"), "https")
}

func setAuthCookie(w http.ResponseWriter, r *http.Request, token string, expires time.Time) {
	maxAge := int(time.Until(expires).Seconds())
	if maxAge < 1 {
		maxAge = 1
	}
	http.SetCookie(w, &http.Cookie{
		Name:     authCookieName,
		Value:    token,
		Path:     "/",
		Expires:  expires,
		MaxAge:   maxAge,
		HttpOnly: true,
		Secure:   isHTTPS(r),
		SameSite: http.SameSiteLaxMode,
	})
}

func clearAuthCookie(w http.ResponseWriter, r *http.Request) {
	http.SetCookie(w, &http.Cookie{
		Name:     authCookieName,
		Value:    "",
		Path:     "/",
		Expires:  time.Unix(0, 0),
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   isHTTPS(r),
		SameSite: http.SameSiteLaxMode,
	})
}

func (a *API) requireAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		token := bearerFromRequest(r)
		user, err := a.auth.VerifyJWT(token)
		if err != nil {
			w.Header().Set("WWW-Authenticate", `Bearer realm="moge"`)
			writeErr(w, http.StatusUnauthorized, auth.ErrInvalidToken)
			return
		}
		ctx := context.WithValue(r.Context(), userContextKey{}, user)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

type loginAttempt struct {
	count int
	reset time.Time
}

type loginLimiter struct {
	mu       sync.Mutex
	attempts map[string]*loginAttempt
}

func newLoginLimiter() *loginLimiter {
	return &loginLimiter{attempts: map[string]*loginAttempt{}}
}

func (l *loginLimiter) blocked(key string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	item := l.attempts[key]
	if item == nil {
		return false
	}
	if time.Now().After(item.reset) {
		delete(l.attempts, key)
		return false
	}
	return item.count >= 10
}

func (l *loginLimiter) fail(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := time.Now()
	item := l.attempts[key]
	if item == nil || now.After(item.reset) {
		l.attempts[key] = &loginAttempt{count: 1, reset: now.Add(5 * time.Minute)}
		return
	}
	item.count++
}

func (l *loginLimiter) reset(key string) {
	l.mu.Lock()
	delete(l.attempts, key)
	l.mu.Unlock()
}

func clientKey(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err == nil && host != "" {
		return host
	}
	return r.RemoteAddr
}

func (a *API) authStatus(w http.ResponseWriter, r *http.Request) {
	initialized, username, err := a.auth.Status()
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	out := map[string]any{"initialized": initialized}
	if initialized {
		out["username"] = username
	}
	writeJSON(w, http.StatusOK, out)
}

func (a *API) authSetup(w http.ResponseWriter, r *http.Request) {
	key := clientKey(r)
	if a.setupLimiter.blocked(key) {
		writeErr(w, http.StatusTooManyRequests, errors.New("尝试次数过多，请 5 分钟后再试"))
		return
	}
	var in struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, http.StatusBadRequest, err)
		return
	}
	token, expires, err := a.auth.Setup(in.Username, in.Password)
	if err != nil {
		a.setupLimiter.fail(key)
		switch {
		case errors.Is(err, auth.ErrAlreadyInitialized):
			writeErr(w, http.StatusConflict, err)
		case errors.Is(err, auth.ErrWeakPassword), errors.Is(err, auth.ErrInvalidUsername):
			writeErr(w, http.StatusBadRequest, err)
		default:
			writeErr(w, http.StatusInternalServerError, err)
		}
		return
	}
	user, err := a.auth.VerifyJWT(token)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	a.setupLimiter.reset(key)
	setAuthCookie(w, r, token, expires)
	writeJSON(w, http.StatusCreated, map[string]any{
		"user":       user,
		"token":      token,
		"expires_at": expires.UTC().Format(time.RFC3339),
	})
}

func (a *API) authLogin(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, http.StatusBadRequest, err)
		return
	}
	key := clientKey(r)
	if a.limiter.blocked(key) {
		writeErr(w, http.StatusTooManyRequests, errors.New("尝试次数过多，请 5 分钟后再试"))
		return
	}
	token, expires, err := a.auth.Login(in.Username, in.Password)
	if err != nil {
		a.limiter.fail(key)
		if errors.Is(err, auth.ErrInvalidCredentials) {
			writeErr(w, http.StatusUnauthorized, err)
		} else {
			writeErr(w, http.StatusInternalServerError, err)
		}
		return
	}
	a.limiter.reset(key)
	user, err := a.auth.VerifyJWT(token)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	setAuthCookie(w, r, token, expires)
	writeJSON(w, http.StatusOK, map[string]any{
		"user":       user,
		"token":      token,
		"expires_at": expires.UTC().Format(time.RFC3339),
	})
}

func (a *API) authLogout(w http.ResponseWriter, r *http.Request) {
	clearAuthCookie(w, r)
	w.WriteHeader(http.StatusNoContent)
}

func (a *API) authMe(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{"user": currentUser(r)})
}

func (a *API) changePassword(w http.ResponseWriter, r *http.Request) {
	user := currentUser(r)
	var in struct {
		CurrentPassword string `json:"current_password"`
		NewPassword     string `json:"new_password"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, http.StatusBadRequest, err)
		return
	}
	token, expires, err := a.auth.ChangePassword(user.ID, in.CurrentPassword, in.NewPassword)
	if err != nil {
		switch {
		case errors.Is(err, auth.ErrInvalidCredentials):
			writeErr(w, http.StatusBadRequest, errors.New("当前密码不正确"))
		case errors.Is(err, auth.ErrWeakPassword):
			writeErr(w, http.StatusBadRequest, err)
		default:
			writeErr(w, http.StatusInternalServerError, err)
		}
		return
	}
	updated, err := a.auth.VerifyJWT(token)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	setAuthCookie(w, r, token, expires)
	writeJSON(w, http.StatusOK, map[string]any{
		"user":       updated,
		"token":      token,
		"expires_at": expires.UTC().Format(time.RFC3339),
	})
}

func (a *API) dashboard(w http.ResponseWriter, r *http.Request) {
	data, err := a.store(r).Dashboard()
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	// 样式方案是全局共享的，统计口径与方案页保持一致
	if presets, err := a.accounts.ListPresets(); err == nil {
		data.Presets = len(presets)
	}
	writeJSON(w, http.StatusOK, data)
}

func statusForAuth(err error) int {
	switch {
	case errors.Is(err, auth.ErrTokenNotFound):
		return http.StatusNotFound
	case errors.Is(err, auth.ErrInvalidTokenName), errors.Is(err, auth.ErrInvalidScope):
		return http.StatusBadRequest
	case errors.Is(err, account.ErrAccountNotFound):
		return http.StatusBadRequest
	default:
		return http.StatusInternalServerError
	}
}

func (a *API) listTokens(w http.ResponseWriter, r *http.Request) {
	items, err := a.auth.ListAccessTokens()
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"items": items,
		"scopes": []string{
			auth.ScopeArticleWrite,
			auth.ScopeArticleRead,
			auth.ScopeImageRead,
			auth.ScopeImageWrite,
		},
	})
}

func (a *API) createToken(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Name          string   `json:"name"`
		Scopes        []string `json:"scopes"`
		AccountIDs    []string `json:"account_ids"`
		ExpiresInDays int      `json:"expires_in_days"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, http.StatusBadRequest, err)
		return
	}
	// 只接受存在的公众号；未指定时按最小权限授权 default，显式含 "*" 才表示授权全部公众号
	if len(in.AccountIDs) > 0 && !contains(in.AccountIDs, "*") {
		for _, id := range in.AccountIDs {
			if _, err := a.accounts.GetAccount(id); err != nil {
				writeErr(w, http.StatusBadRequest, errors.New("选择的公众号不存在"))
				return
			}
		}
	}
	raw, item, err := a.auth.CreateAccessToken(in.Name, in.Scopes, in.AccountIDs, in.ExpiresInDays)
	if err != nil {
		writeErr(w, statusForAuth(err), err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"token": raw, "item": item})
}

func (a *API) deleteToken(w http.ResponseWriter, r *http.Request) {
	if err := a.auth.DeleteAccessToken(chi.URLParam(r, "id")); err != nil {
		writeErr(w, statusForAuth(err), err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func contains(items []string, target string) bool {
	for _, item := range items {
		if item == target {
			return true
		}
	}
	return false
}
