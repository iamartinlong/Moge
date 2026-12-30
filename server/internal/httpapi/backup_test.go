package httpapi

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"

	"github.com/iamartinlong/Moge/server/internal/account"
	"github.com/iamartinlong/Moge/server/internal/auth"
	"github.com/iamartinlong/Moge/server/internal/store"
)

func newServer(t *testing.T) (*httptest.Server, *store.Store, *account.Service, string) {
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
	authSvc, err := auth.Open(dir)
	if err != nil {
		t.Fatalf("auth.Open: %v", err)
	}
	t.Cleanup(func() { authSvc.Close() })
	token, _, err := authSvc.Setup("admin", "password123")
	if err != nil {
		t.Fatalf("auth.Setup: %v", err)
	}
	srv := httptest.NewServer(New(accSvc, authSvc, "test", Options{}))
	t.Cleanup(srv.Close)
	return srv, st, accSvc, token
}

func authDo(t *testing.T, method, url, token string, body io.Reader, contentType string) *http.Response {
	t.Helper()
	req, err := http.NewRequest(method, url, body)
	if err != nil {
		t.Fatal(err)
	}
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	return resp
}

func authGet(t *testing.T, url, token string) *http.Response {
	return authDo(t, http.MethodGet, url, token, nil, "")
}

func authPost(t *testing.T, url, token, contentType string, body []byte) *http.Response {
	return authDo(t, http.MethodPost, url, token, bytes.NewReader(body), contentType)
}

// 备份必须是「能打开的 zip」：以前打包失败时头已经发出去，客户端拿到 200 的残缺包
func TestBackupProducesReadableZip(t *testing.T) {
	srv, st, accSvc, token := newServer(t)
	d, err := st.Create("备份标题", "备份正文，检索词蓝莓。")
	if err != nil {
		t.Fatal(err)
	}
	d.Author = "排版员"
	if _, err := st.Save(d); err != nil {
		t.Fatal(err)
	}
	if _, err := accSvc.SavePreset(store.Preset{Name: "方案A", CSS: "p{color:red}", Style: map[string]any{"theme": "default"}}); err != nil {
		t.Fatal(err)
	}

	resp := authGet(t, srv.URL+"/api/backup", token)
	defer resp.Body.Close()
	if ct := resp.Header.Get("Content-Type"); ct != "application/zip" {
		t.Errorf("Content-Type 应为 zip，实际 %q", ct)
	}
	if resp.Header.Get("Content-Length") == "" {
		t.Errorf("应带 Content-Length，客户端才判断得出是否下载完整")
	}
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatal(err)
	}
	// 声明的字节数必须真的等于包体，否则半截包也会被当成成功备份
	if cl := resp.Header.Get("Content-Length"); cl != strconv.Itoa(len(body)) {
		t.Errorf("Content-Length=%s 实际=%d", cl, len(body))
	}
	zr, err := zip.NewReader(bytes.NewReader(body), int64(len(body)))
	if err != nil {
		t.Fatalf("备份包打不开: %v", err)
	}
	var haveArticle, haveSnapshot bool
	for _, f := range zr.File {
		switch f.Name {
		case "articles/" + d.ID + ".md", "snapshot.json":
			if f.Name == "snapshot.json" {
				haveSnapshot = true
			} else {
				haveArticle = true
			}
		}
	}
	if !haveArticle || !haveSnapshot {
		t.Errorf("包里应同时有文章与 snapshot.json，实际 article=%v snapshot=%v", haveArticle, haveSnapshot)
	}
}

// 备份→清空→导入 要能原样回来，包括列表里的作者（Reindex 漏回写 author 就是这个场景）
func TestBackupImportRoundTrip(t *testing.T) {
	srv, st, accSvc, token := newServer(t)
	d, err := st.Create("回环标题", "回环正文 关键词芒果干")
	if err != nil {
		t.Fatal(err)
	}
	d.Summary = "回环摘要"
	d.Author = "回环作者"
	saved, err := st.Save(d)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := accSvc.SavePreset(store.Preset{Name: "方案B", CSS: "h1{color:blue}", Style: map[string]any{"theme": "a"}}); err != nil {
		t.Fatal(err)
	}

	resp := authGet(t, srv.URL+"/api/backup", token)
	defer resp.Body.Close()
	pkg, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatal(err)
	}

	if err := st.Delete(saved.ID); err != nil {
		t.Fatalf("删除失败: %v", err)
	}

	imp := authPost(t, srv.URL+"/api/import?restore_config=1", token, "application/zip", pkg)
	defer imp.Body.Close()
	msg, err := io.ReadAll(imp.Body)
	if err != nil {
		t.Fatal(err)
	}
	if imp.StatusCode != http.StatusOK {
		t.Fatalf("导入失败: %d %s", imp.StatusCode, msg)
	}
	var out map[string]any
	if err := json.Unmarshal(msg, &out); err != nil {
		t.Fatal(err)
	}
	if out["imported_articles"] != float64(1) {
		t.Errorf("应导入 1 篇，实际 %v", out["imported_articles"])
	}

	got, err := st.Get(saved.ID)
	if err != nil {
		t.Fatalf("导入后读不回文章: %v", err)
	}
	if got.Author != "回环作者" || got.Summary != "回环摘要" {
		t.Errorf("元信息应随备份还原，实际 author=%q summary=%q", got.Author, got.Summary)
	}
	if got.CreatedAt == "" || got.UpdatedAt == "" {
		t.Errorf("重建索引后要补上时间戳，实际 %q/%q", got.CreatedAt, got.UpdatedAt)
	}
	list, total, err := st.List("芒果干", 10, 0)
	if err != nil || total != 1 || list[0].Author != "回环作者" {
		t.Errorf("列表索引里的作者应重建为新值，实际 %+v total=%d err=%v", list, total, err)
	}
	presets, err := accSvc.ListPresets()
	if err != nil {
		t.Fatal(err)
	}
	var found bool
	for _, p := range presets {
		if p.Name == "方案B" {
			found = true
		}
	}
	if !found {
		t.Errorf("方案应随 snapshot.json 还原，实际 %+v", presets)
	}
}

func TestImportConfigIsOptIn(t *testing.T) {
	srv, _, accSvc, token := newServer(t)
	if _, err := accSvc.SavePreset(store.Preset{Name: "保留方案", CSS: "p{color:red}"}); err != nil {
		t.Fatal(err)
	}
	snapshot := `{"format":"moge/1","version":"test","presets":[{"id":"p-cover","name":"覆盖方案","css":"p{}"}],"settings":{}}`
	pkg := zipOf(t, map[string]string{"snapshot.json": snapshot})

	// 默认导入不覆盖全局配置
	resp := authPost(t, srv.URL+"/api/import", token, "application/zip", pkg)
	msg, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("导入失败: %d %s", resp.StatusCode, msg)
	}
	presets, err := accSvc.ListPresets()
	if err != nil {
		t.Fatal(err)
	}
	if len(presets) != 1 || presets[0].Name != "保留方案" {
		t.Errorf("默认导入不应覆盖全局样式方案: %+v", presets)
	}

	// 显式要求时才替换配置
	resp = authPost(t, srv.URL+"/api/import?restore_config=1", token, "application/zip", pkg)
	resp.Body.Close()
	presets, err = accSvc.ListPresets()
	if err != nil {
		t.Fatal(err)
	}
	if len(presets) != 1 || presets[0].Name != "覆盖方案" {
		t.Errorf("显式恢复配置应替换样式方案: %+v", presets)
	}
}

func TestImportRejectsGarbage(t *testing.T) {
	srv, _, _, token := newServer(t)
	cases := []struct {
		name string
		body []byte
	}{
		{"空请求体", nil},
		{"不是 zip", []byte("这不是压缩包，只是随手发的文本")},
		{"合法 zip 但与本工具无关", zipOf(t, map[string]string{"readme.txt": "hello"})},
	}
	for _, c := range cases {
		resp := authPost(t, srv.URL+"/api/import", token, "application/zip", c.body)
		msg, _ := io.ReadAll(resp.Body)
		resp.Body.Close()
		if resp.StatusCode != http.StatusBadRequest {
			t.Errorf("%s 应返回 400，实际 %d %s", c.name, resp.StatusCode, msg)
		}
	}
}

// 包里的条目名只有以 articles/ 结尾于 .md 的才收，且一律先削成 basename 再过 ValidID：
// 子目录写法会被压平进文章目录，articles/ 之外的条目则整条跳过，不会被解压到任何地方。
func TestImportOnlyAcceptsArticleFilenames(t *testing.T) {
	srv, st, _, token := newServer(t)
	pkg := zipOf(t, map[string]string{
		"articles/ok-article.md":        "---\ntitle: 正常一篇\n---\n\n正文\n",
		"articles/nested/deep-piece.md": "---\ntitle: 套了一层\n---\n\n正文\n",
		"../outside-piece.md":           "---\ntitle: 目录外\n---\n\n正文\n",
		"notes.txt":                     "包里的杂物",
	})
	resp := authPost(t, srv.URL+"/api/import", token, "application/zip", pkg)
	defer resp.Body.Close()
	msg, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatal(err)
	}
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("导入应成功: %d %s", resp.StatusCode, msg)
	}
	if st.Count() != 2 {
		t.Errorf("只该收下 2 篇（正常名 + 压平的嵌套名），实际 %d", st.Count())
	}
	if _, err := os.Stat(filepath.Join(st.ArticlesDir(), "deep-piece.md")); err != nil {
		t.Errorf("嵌套条目应被压平进文章目录: %v", err)
	}
	for _, name := range []string{"outside-piece.md", "notes.txt", "nested"} {
		if _, err := os.Stat(filepath.Join(st.DataDir(), name)); err == nil {
			t.Errorf("%s 被写到了数据目录根下", name)
		}
	}
	entries, err := os.ReadDir(st.ArticlesDir())
	if err != nil {
		t.Fatal(err)
	}
	for _, e := range entries {
		if e.IsDir() {
			t.Errorf("文章目录里不该出现子目录：%s", e.Name())
		}
	}
}

func TestBackupImportRestoresDrawingsAndSafetySnapshot(t *testing.T) {
	srv, st, accSvc, token := newServer(t)
	scene := `{"type":"excalidraw","version":2,"source":"moge","elements":[{"id":"x1","type":"rectangle"}],"appState":{},"files":{}}`
	d, err := st.CreateDrawing("备份绘图", json.RawMessage(scene))
	if err != nil {
		t.Fatal(err)
	}
	if err := st.SaveDrawingThumbnail(d.ID, tinyPNG); err != nil {
		t.Fatal(err)
	}

	resp := authGet(t, srv.URL+"/api/backup", token)
	pkg, err := io.ReadAll(resp.Body)
	resp.Body.Close()
	if err != nil {
		t.Fatal(err)
	}
	zr, err := zip.NewReader(bytes.NewReader(pkg), int64(len(pkg)))
	if err != nil {
		t.Fatal(err)
	}
	var haveScene, haveManifest bool
	for _, f := range zr.File {
		if f.Name == "drawings/"+d.ID+".excalidraw" {
			haveScene = true
		}
		if f.Name == "drawings/index.json" {
			data, _ := readEntry(f)
			var manifest []store.DrawingMeta
			if err := json.Unmarshal(data, &manifest); err != nil || len(manifest) != 1 || manifest[0].Title != "备份绘图" {
				t.Errorf("绘图清单不符: %s err=%v", data, err)
			}
			haveManifest = true
		}
	}
	if !haveScene || !haveManifest {
		t.Fatalf("备份应包含绘图场景与清单，实际 scene=%v manifest=%v", haveScene, haveManifest)
	}

	// 导入前把本地版本改掉，验证备份覆盖恢复，同时安全快照应保存导入前的绘图
	if _, err := st.SaveDrawing(d.ID, "导入前本地版本", json.RawMessage(scene), 1); err != nil {
		t.Fatal(err)
	}
	imp := authPost(t, srv.URL+"/api/import", token, "application/zip", pkg)
	body, _ := io.ReadAll(imp.Body)
	imp.Body.Close()
	if imp.StatusCode != http.StatusOK {
		t.Fatalf("导入失败: %d %s", imp.StatusCode, body)
	}
	var out map[string]any
	if err := json.Unmarshal(body, &out); err != nil {
		t.Fatal(err)
	}
	if out["imported_drawings"] != float64(1) || out["drawing_total"] != float64(1) {
		t.Errorf("导入统计不符: %s", body)
	}
	ids, _ := out["imported_drawing_ids"].([]any)
	if len(ids) != 1 || ids[0] != d.ID {
		t.Errorf("应返回导入绘图 ID 供前端重建缩略图: %s", body)
	}
	got, err := st.GetDrawing(d.ID)
	if err != nil {
		t.Fatalf("导入后读不回绘图: %v", err)
	}
	if string(got.Scene) != scene || got.Title != "备份绘图" || got.Version != 1 || got.HasThumbnail {
		t.Errorf("导入后绘图不符: %+v", got)
	}

	// 导入前的安全快照也必须包含绘图
	safety, err := filepath.Glob(filepath.Join(accSvc.DataDir(), ".safety-*.zip"))
	if err != nil || len(safety) == 0 {
		t.Fatalf("未找到导入前安全快照: %v", err)
	}
	sr, err := zip.OpenReader(safety[len(safety)-1])
	if err != nil {
		t.Fatal(err)
	}
	defer sr.Close()
	found := false
	for _, f := range sr.File {
		if f.Name == "drawings/"+d.ID+".excalidraw" {
			found = true
		}
	}
	if !found {
		t.Errorf("安全快照未包含绘图")
	}
}

func TestImportDrawingWithoutManifestAndOldBackup(t *testing.T) {
	srv, st, _, token := newServer(t)
	// 没有 drawings/index.json 时按文件恢复，标题使用默认值
	pkg := zipOf(t, map[string]string{
		"drawings/20260101000000-abcd1234.excalidraw": testDrawingScene,
	})
	resp := authPost(t, srv.URL+"/api/import", token, "application/zip", pkg)
	body, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("无清单绘图导入失败: %d %s", resp.StatusCode, body)
	}
	if _, err := st.GetDrawing("20260101000000-abcd1234"); err != nil {
		t.Fatalf("无清单绘图未恢复: %v", err)
	}
}

func TestImportRejectsCorruptAndOversizedEntries(t *testing.T) {
	srv, _, _, token := newServer(t)

	// 清单损坏
	pkg := zipOf(t, map[string]string{
		"drawings/index.json": "{broken",
		"snapshot.json":       `{"format":"moge/2"}`,
	})
	resp := authPost(t, srv.URL+"/api/import", token, "application/zip", pkg)
	body, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	if resp.StatusCode != http.StatusBadRequest || !strings.Contains(string(body), "清单") {
		t.Fatalf("损坏绘图清单应 400，实际 %d %s", resp.StatusCode, body)
	}

	// 场景 JSON 结构非法
	pkg = zipOf(t, map[string]string{
		"drawings/20260101000000-badscene.excalidraw": `{"type":"other","elements":[]}`,
		"snapshot.json": `{"format":"moge/2"}`,
	})
	resp = authPost(t, srv.URL+"/api/import", token, "application/zip", pkg)
	body, _ = io.ReadAll(resp.Body)
	resp.Body.Close()
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("非法绘图场景应 400，实际 %d %s", resp.StatusCode, body)
	}

	// 单个条目超过 64 MiB 上限（压缩后很小，解压后超限）
	pkg = zipOf(t, map[string]string{
		"articles/20260101000000-huge.md": strings.Repeat("a", maxEntryBytes+1),
	})
	resp = authPost(t, srv.URL+"/api/import", token, "application/zip", pkg)
	body, _ = io.ReadAll(resp.Body)
	resp.Body.Close()
	if resp.StatusCode != http.StatusBadRequest || !strings.Contains(string(body), "上限") {
		t.Fatalf("超限条目应 400，实际 %d %s", resp.StatusCode, body)
	}
}

func zipOf(t *testing.T, files map[string]string) []byte {
	t.Helper()
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	for name, content := range files {
		fw, err := zw.Create(name)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := fw.Write([]byte(content)); err != nil {
			t.Fatal(err)
		}
	}
	if err := zw.Close(); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}
