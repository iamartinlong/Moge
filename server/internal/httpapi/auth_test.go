package httpapi

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"

	"github.com/iamartinlong/Moge/server/internal/account"
	"github.com/iamartinlong/Moge/server/internal/auth"
	"github.com/iamartinlong/Moge/server/internal/store"
)

func newTestAPI(t *testing.T) (*httptest.Server, *auth.Service, *store.Store) {
	t.Helper()
	dir := filepath.Join(t.TempDir(), "data")
	accSvc, err := account.Open(dir)
	if err != nil {
		t.Fatalf("account.Open: %v", err)
	}
	t.Cleanup(func() { accSvc.Close() })
	st, err := accSvc.StoreFor("")
	if err != nil {
		t.Fatalf("StoreFor: %v", err)
	}
	as, err := auth.Open(dir)
	if err != nil {
		t.Fatalf("auth.Open: %v", err)
	}
	t.Cleanup(func() { as.Close() })
	srv := httptest.NewServer(New(accSvc, as, "test", Options{}))
	t.Cleanup(srv.Close)
	return srv, as, st
}

func postJSON(t *testing.T, url string, body any, token string) *http.Response {
	t.Helper()
	data, _ := json.Marshal(body)
	req, err := http.NewRequest(http.MethodPost, url, bytes.NewReader(data))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	return resp
}

func TestAuthSetupLoginAndProtectedAPI(t *testing.T) {
	srv, _, _ := newTestAPI(t)

	// 未初始化时受保护接口直接 401
	resp, err := http.Get(srv.URL + "/api/articles")
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("未登录访问文章应 401，实际 %d", resp.StatusCode)
	}
	// status 公开且报告未初始化
	resp, err = http.Get(srv.URL + "/api/auth/status")
	if err != nil {
		t.Fatal(err)
	}
	var status map[string]any
	_ = json.NewDecoder(resp.Body).Decode(&status)
	resp.Body.Close()
	if status["initialized"] != false {
		t.Errorf("初始应 initialized=false: %v", status)
	}

	// 首次设置密码
	resp = postJSON(t, srv.URL+"/api/auth/setup", map[string]string{"username": "admin", "password": "password123"}, "")
	var setupOut struct {
		Token string `json:"token"`
	}
	_ = json.NewDecoder(resp.Body).Decode(&setupOut)
	cookies := resp.Cookies()
	resp.Body.Close()
	if resp.StatusCode != http.StatusCreated || setupOut.Token == "" {
		t.Fatalf("setup 应成功并返回 token，实际 %d token=%q", resp.StatusCode, setupOut.Token)
	}
	var authCookie *http.Cookie
	for _, c := range cookies {
		if c.Name == authCookieName {
			authCookie = c
		}
	}
	if authCookie == nil || !authCookie.HttpOnly {
		t.Errorf("应设置 HttpOnly 登录 Cookie: %+v", cookies)
	}
	// 重复 setup 409
	resp = postJSON(t, srv.URL+"/api/auth/setup", map[string]string{"username": "admin", "password": "password456"}, "")
	resp.Body.Close()
	if resp.StatusCode != http.StatusConflict {
		t.Errorf("重复 setup 应 409，实际 %d", resp.StatusCode)
	}

	// Cookie 访问受保护 API
	req, _ := http.NewRequest(http.MethodGet, srv.URL+"/api/articles", nil)
	req.AddCookie(authCookie)
	resp, err = http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Errorf("带 Cookie 访问文章应 200，实际 %d", resp.StatusCode)
	}

	// Bearer JWT 访问 dashboard
	req, _ = http.NewRequest(http.MethodGet, srv.URL+"/api/dashboard", nil)
	req.Header.Set("Authorization", "Bearer "+setupOut.Token)
	resp, err = http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Errorf("带 Bearer 访问 dashboard 应 200，实际 %d", resp.StatusCode)
	}

	// 错误密码登录 401
	resp = postJSON(t, srv.URL+"/api/auth/login", map[string]string{"username": "admin", "password": "wrong-password"}, "")
	resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized {
		t.Errorf("错误密码应 401，实际 %d", resp.StatusCode)
	}

	// 改密后旧 token 失效
	resp = postJSON(t, srv.URL+"/api/auth/change-password", map[string]string{
		"current_password": "password123", "new_password": "newpassword456",
	}, setupOut.Token)
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("改密应成功，实际 %d", resp.StatusCode)
	}
	resp, _ = http.Get(srv.URL + "/api/auth/me")
	resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized {
		t.Errorf("无凭据 /me 应 401，实际 %d", resp.StatusCode)
	}
	req, _ = http.NewRequest(http.MethodGet, srv.URL+"/api/auth/me", nil)
	req.Header.Set("Authorization", "Bearer "+setupOut.Token)
	resp, _ = http.DefaultClient.Do(req)
	resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized {
		t.Errorf("改密后旧 JWT 应失效（401），实际 %d", resp.StatusCode)
	}
}

func TestMCPTokenCRUDAndDashboard(t *testing.T) {
	srv, as, st := newTestAPI(t)
	token, _, err := as.Setup("admin", "password123")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := st.Create("概览测试", "正文"); err != nil {
		t.Fatal(err)
	}

	// 创建令牌
	resp := postJSON(t, srv.URL+"/api/mcp-tokens", map[string]any{
		"name": "Claude", "scopes": []string{"article:write"}, "expires_in_days": 30,
	}, token)
	var created struct {
		Token string      `json:"token"`
		Item  auth.Token  `json:"item"`
	}
	_ = json.NewDecoder(resp.Body).Decode(&created)
	resp.Body.Close()
	if resp.StatusCode != http.StatusCreated || created.Token == "" {
		t.Fatalf("创建令牌应成功，实际 %d %+v", resp.StatusCode, created)
	}
	if len(created.Item.AccountIDs) != 1 || created.Item.AccountIDs[0] != "default" {
		t.Errorf("未指定公众号时令牌应默认仅授权 default: %+v", created.Item.AccountIDs)
	}
	// 列表
	req, _ := http.NewRequest(http.MethodGet, srv.URL+"/api/mcp-tokens", nil)
	req.Header.Set("Authorization", "Bearer "+token)
	resp, _ = http.DefaultClient.Do(req)
	var listed struct {
		Items  []auth.Token `json:"items"`
		Scopes []string     `json:"scopes"`
	}
	_ = json.NewDecoder(resp.Body).Decode(&listed)
	resp.Body.Close()
	if len(listed.Items) != 1 || listed.Items[0].ID != created.Item.ID {
		t.Errorf("令牌列表不对: %+v", listed)
	}
	wantScopes := map[string]bool{
		auth.ScopeArticleWrite: true,
		auth.ScopeArticleRead:  true,
		auth.ScopeImageRead:    true,
		auth.ScopeImageWrite:   true,
	}
	if len(listed.Scopes) != len(wantScopes) {
		t.Errorf("令牌列表 scopes 应包含 4 个权限范围，实际 %v", listed.Scopes)
	}
	for _, s := range listed.Scopes {
		if !wantScopes[s] {
			t.Errorf("令牌列表返回了未知 scope: %q", s)
		}
	}
	// 删除
	req, _ = http.NewRequest(http.MethodDelete, srv.URL+"/api/mcp-tokens/"+created.Item.ID, nil)
	req.Header.Set("Authorization", "Bearer "+token)
	resp, _ = http.DefaultClient.Do(req)
	resp.Body.Close()
	if resp.StatusCode != http.StatusNoContent {
		t.Errorf("删除令牌应 204，实际 %d", resp.StatusCode)
	}
	// dashboard
	req, _ = http.NewRequest(http.MethodGet, srv.URL+"/api/dashboard", nil)
	req.Header.Set("Authorization", "Bearer "+token)
	resp, err = http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	var dash struct {
		Total  int `json:"total"`
		Drafts int `json:"drafts"`
	}
	_ = json.NewDecoder(resp.Body).Decode(&dash)
	resp.Body.Close()
	if dash.Total != 1 || dash.Drafts != 1 {
		t.Errorf("dashboard 统计不对: %+v", dash)
	}
}

func TestSecurityHeadersAndJSON404(t *testing.T) {
	srv, _, _ := newTestAPI(t)
	resp, err := http.Get(srv.URL + "/api/health")
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.Header.Get("X-Content-Type-Options") != "nosniff" {
		t.Errorf("缺少 nosniff 响应头: %v", resp.Header)
	}
	if resp.Header.Get("Content-Security-Policy") == "" {
		t.Errorf("缺少 CSP 响应头")
	}
	if resp.Header.Get("X-Frame-Options") != "DENY" {
		t.Errorf("缺少 X-Frame-Options: %v", resp.Header)
	}
	notFound, err := http.Get(srv.URL + "/api/does-not-exist")
	if err != nil {
		t.Fatal(err)
	}
	defer notFound.Body.Close()
	if notFound.StatusCode != http.StatusNotFound {
		t.Errorf("未知 API 应 404，实际 %d", notFound.StatusCode)
	}
	if ct := notFound.Header.Get("Content-Type"); !strings.Contains(ct, "application/json") {
		t.Errorf("未知 API 404 应返回 JSON，实际 %q", ct)
	}
}
