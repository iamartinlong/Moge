package httpapi

import (
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"

	"github.com/iamartinlong/Moge/server/internal/store"
)

func guardHandler(t *testing.T, allowPublic bool) (http.Handler, *int) {
	t.Helper()
	st, err := store.Open(filepath.Join(t.TempDir(), "data"))
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	t.Cleanup(func() { st.Close() })
	var hits int
	next := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits++
		w.WriteHeader(http.StatusOK)
	})
	return originGuard(allowPublic)(next), &hits
}

func do(h http.Handler, method, host string, head map[string]string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, "http://"+host+"/api/articles", nil)
	if host != "" {
		req.Host = host
	}
	for k, v := range head {
		req.Header.Set(k, v)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestOriginGuardWriteRequests(t *testing.T) {
	h, hits := guardHandler(t, false)

	// 站内页面：同源 Sec-Fetch-Site 直接放行
	if rec := do(h, http.MethodPut, "127.0.0.1:8199", map[string]string{"Sec-Fetch-Site": "same-origin"}); rec.Code != 200 {
		t.Fatalf("同源写请求应放行，实际 %d %s", rec.Code, rec.Body.String())
	}
	// vite 开发页跨端口，但仍是回环主机
	if rec := do(h, http.MethodPost, "127.0.0.1:8199", map[string]string{"Origin": "http://localhost:5173"}); rec.Code != 200 {
		t.Fatalf("回环 Origin 应放行，实际 %d %s", rec.Code, rec.Body.String())
	}
	// 无浏览器：curl / 本机脚本两个头都不带
	if rec := do(h, http.MethodDelete, "127.0.0.1:8199", nil); rec.Code != 200 {
		t.Fatalf("无 Origin 的本机请求应放行，实际 %d %s", rec.Code, rec.Body.String())
	}
	// 恶意网页：盲发的 multipart 简单请求没有 Sec-Fetch-Site 时靠 Origin 拦
	if rec := do(h, http.MethodPost, "127.0.0.1:8199", map[string]string{"Origin": "http://evil.example"}); rec.Code != 403 {
		t.Errorf("跨源 Origin 应拒绝，实际 %d", rec.Code)
	}
	if rec := do(h, http.MethodPut, "127.0.0.1:8199", map[string]string{"Origin": "null"}); rec.Code != 403 {
		t.Errorf("沙箱 iframe 的 null Origin 应拒绝，实际 %d", rec.Code)
	}
	if rec := do(h, http.MethodPut, "127.0.0.1:8199", map[string]string{"Sec-Fetch-Site": "cross-site"}); rec.Code != 403 {
		t.Errorf("Sec-Fetch-Site: cross-site 应拒绝，实际 %d", rec.Code)
	}
	// DNS rebinding：Origin 看着像回环，Host 已经被指到外域名
	if rec := do(h, http.MethodPut, "evil.example", map[string]string{"Origin": "http://127.0.0.1:8199"}); rec.Code != 403 {
		t.Errorf("非回环 Host 应拒绝，实际 %d", rec.Code)
	}
	if *hits != 3 {
		t.Errorf("放行了 3 次才合理，实际 %d", *hits)
	}
}

func TestOriginGuardReadsAlwaysPassLoopback(t *testing.T) {
	h, hits := guardHandler(t, false)
	for _, m := range []string{http.MethodGet, http.MethodHead} {
		if rec := do(h, m, "127.0.0.1:8199", map[string]string{"Sec-Fetch-Site": "cross-site"}); rec.Code != 200 {
			t.Errorf("%s 只读请求不该被拦，实际 %d", m, rec.Code)
		}
	}
	if *hits != 2 {
		t.Errorf("只读请求应全部到达业务层，实际 %d", *hits)
	}
}

// -allow-public 时不再要求 Host 是回环名，改为严格要求 Origin 与 Host 同源
func TestOriginGuardPublicMode(t *testing.T) {
	h, _ := guardHandler(t, true)
	if rec := do(h, http.MethodPut, "192.168.1.20:8199", map[string]string{"Origin": "http://192.168.1.20:8199"}); rec.Code != 200 {
		t.Errorf("局域网同源应放行，实际 %d", rec.Code)
	}
	if rec := do(h, http.MethodPut, "192.168.1.20:8199", map[string]string{"Origin": "http://127.0.0.1:8199"}); rec.Code != 403 {
		t.Errorf("公开模式下回环 Origin 反而不该放行，实际 %d", rec.Code)
	}
	// 浏览器发写请求时一定会带上 Origin 或 Sec-Fetch-Site，两个头都没有只可能是
	// curl / 本机脚本。绑到非回环地址时仍然放行：用 -allow-public 就是明确表态
	// 「这个网络内的客户端我信任」，这里拦掉的只会是用户自己的工具链。
	if rec := do(h, http.MethodPut, "192.168.1.20:8199", nil); rec.Code != 200 {
		t.Errorf("公开模式下无头脚本应放行，实际 %d %s", rec.Code, rec.Body.String())
	}
	// same-site 兄弟子域必须仍校验 Origin，不能只凭 Sec-Fetch-Site 放行
	if rec := do(h, http.MethodPost, "app.example.com:8199", map[string]string{
		"Sec-Fetch-Site": "same-site",
		"Origin":         "http://evil.example.com",
	}); rec.Code != 403 {
		t.Errorf("公开模式下 same-site 兄弟子域应拒绝，实际 %d", rec.Code)
	}
	if rec := do(h, http.MethodPost, "app.example.com:8199", map[string]string{
		"Sec-Fetch-Site": "same-site",
	}); rec.Code != 403 {
		t.Errorf("无 Origin 的 same-site 写请求应拒绝，实际 %d", rec.Code)
	}
}

func TestRejectOriginMessageIsChinese(t *testing.T) {
	h, _ := guardHandler(t, false)
	rec := do(h, http.MethodPut, "127.0.0.1:8199", map[string]string{"Sec-Fetch-Site": "cross-origin"})
	if body := rec.Body.String(); !strings.Contains(body, "本机页面") {
		t.Errorf("错误信息要能给用户看懂，实际 %s", body)
	}
}
