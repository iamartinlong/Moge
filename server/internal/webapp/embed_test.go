package webapp

import (
	"io/fs"
	"net/http"
	"net/http/httptest"
	"testing"
)

// 换版本后浏览器必须重新问一次 index.html，否则用户看到的是旧界面却以为是功能坏了。
// 全新克隆时 dist 目录只有占位文件，此时 Handler 会报错，属于正常状态，跳过即可。
func newHandler(t *testing.T) http.Handler {
	t.Helper()
	h, err := Handler()
	if err != nil {
		t.Skip("尚未构建前端产物（dist/index.html 不存在）")
	}
	return h
}

func TestCacheHeaders(t *testing.T) {
	h := newHandler(t)

	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/", nil))
	if got := rec.Header().Get("Cache-Control"); got != "no-cache" {
		t.Errorf("index.html 的 Cache-Control = %q，期望 no-cache", got)
	}

	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/some/unknown/path", nil))
	if got := rec.Header().Get("Cache-Control"); got != "no-cache" {
		t.Errorf("SPA 回落页的 Cache-Control = %q，期望 no-cache", got)
	}

	// 带 hash 的产物可以永久缓存：文件名一变就是另一份内容
	asset := firstAssetName(t)
	if asset == "" {
		t.Skip("dist/assets 下没有产物文件")
	}
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/assets/"+asset, nil))
	if got := rec.Header().Get("Cache-Control"); got != "public, max-age=31536000, immutable" {
		t.Errorf("产物 /assets/%s 的 Cache-Control = %q", asset, got)
	}
}

func firstAssetName(t *testing.T) string {
	t.Helper()
	sub, err := fs.Sub(dist, "dist/assets")
	if err != nil {
		return ""
	}
	entries, err := fs.ReadDir(sub, ".")
	if err != nil {
		return ""
	}
	for _, e := range entries {
		if !e.IsDir() {
			return e.Name()
		}
	}
	return ""
}
