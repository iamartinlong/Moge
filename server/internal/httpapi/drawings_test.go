package httpapi

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/iamartinlong/Moge/server/internal/account"
	"github.com/iamartinlong/Moge/server/internal/store"
)

type drawingResp struct {
	ID           string          `json:"id"`
	Title        string          `json:"title"`
	Version      int             `json:"version"`
	HasThumbnail bool            `json:"has_thumbnail"`
	Scene        json.RawMessage `json:"scene"`
	Error        string          `json:"error"`
}

const testDrawingScene = `{"type":"excalidraw","version":2,"source":"moge","elements":[{"id":"a"}],"appState":{},"files":{}}`

func TestDrawingAPIAndAccountIsolation(t *testing.T) {
	srv, as, _ := newTestAPI(t)
	token, _, err := as.Setup("admin", "password123")
	if err != nil {
		t.Fatal(err)
	}

	// 未登录不可访问
	resp := authJSON(t, http.MethodGet, srv.URL+"/api/drawings", "", nil, "")
	resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("未登录应 401，实际 %d", resp.StatusCode)
	}

	// 新建空白绘图
	resp = authJSON(t, http.MethodPost, srv.URL+"/api/drawings", token, map[string]any{"title": "系统架构"}, "")
	created := decodeJSON[drawingResp](t, resp)
	if resp.StatusCode != http.StatusCreated || created.ID == "" || created.Version != 1 {
		t.Fatalf("创建失败: status=%d %+v", resp.StatusCode, created)
	}

	// 保存与旧版本冲突
	resp = authJSON(t, http.MethodPut, srv.URL+"/api/drawings/"+created.ID, token, map[string]any{
		"title": "系统架构 v2", "scene": json.RawMessage(testDrawingScene), "base_version": 1,
	}, "")
	saved := decodeJSON[drawingResp](t, resp)
	if resp.StatusCode != http.StatusOK || saved.Version != 2 || saved.Title != "系统架构 v2" {
		t.Fatalf("保存失败: status=%d %+v", resp.StatusCode, saved)
	}
	resp = authJSON(t, http.MethodPut, srv.URL+"/api/drawings/"+created.ID, token, map[string]any{
		"title": "覆盖", "scene": json.RawMessage(testDrawingScene), "base_version": 1,
	}, "")
	stale := decodeJSON[drawingResp](t, resp)
	if resp.StatusCode != http.StatusConflict || !strings.Contains(stale.Error, "更新") {
		t.Fatalf("旧版本保存应 409，实际 %d %+v", resp.StatusCode, stale)
	}

	// 列表与搜索
	resp = authJSON(t, http.MethodGet, srv.URL+"/api/drawings?q="+"架构", token, nil, "")
	list := decodeJSON[struct {
		Items []store.DrawingMeta `json:"items"`
		Total int                 `json:"total"`
	}](t, resp)
	if resp.StatusCode != http.StatusOK || list.Total != 1 || len(list.Items) != 1 || list.Items[0].Title != "系统架构 v2" {
		t.Fatalf("列表结果不符: %+v", list)
	}

	// 重命名只改标题并递增版本
	resp = authJSON(t, http.MethodPatch, srv.URL+"/api/drawings/"+created.ID, token, map[string]any{"title": "系统架构 重命名"}, "")
	renamed := decodeJSON[drawingResp](t, resp)
	if resp.StatusCode != http.StatusOK || renamed.Title != "系统架构 重命名" || renamed.Version != 3 {
		t.Fatalf("重命名失败: status=%d %+v", resp.StatusCode, renamed)
	}

	// 缩略图上传/读取需登录
	resp = authDo(t, http.MethodPut, srv.URL+"/api/drawings/"+created.ID+"/thumbnail", token, bytes.NewReader(tinyPNG), "image/png")
	resp.Body.Close()
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("上传缩略图应 204，实际 %d", resp.StatusCode)
	}
	resp = authGet(t, srv.URL+"/api/drawings/"+created.ID+"/thumbnail", "")
	resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("未登录读取缩略图应 401，实际 %d", resp.StatusCode)
	}
	resp = authGet(t, srv.URL+"/api/drawings/"+created.ID+"/thumbnail", token)
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK || resp.Header.Get("Content-Type") != "image/png" {
		t.Fatalf("读取缩略图失败: status=%d ct=%s", resp.StatusCode, resp.Header.Get("Content-Type"))
	}

	// 复制
	resp = authJSON(t, http.MethodPost, srv.URL+"/api/drawings/"+created.ID+"/duplicate", token, nil, "")
	dup := decodeJSON[drawingResp](t, resp)
	if resp.StatusCode != http.StatusCreated || dup.ID == created.ID || !dup.HasThumbnail {
		t.Fatalf("复制失败: status=%d %+v", resp.StatusCode, dup)
	}

	// 非法场景与标题
	resp = authJSON(t, http.MethodPost, srv.URL+"/api/drawings", token, map[string]any{"title": "坏数据", "scene": json.RawMessage(`{"type":"x"}`)}, "")
	bad := decodeJSON[drawingResp](t, resp)
	if resp.StatusCode != http.StatusBadRequest || bad.Error == "" {
		t.Fatalf("非法场景应 400，实际 %d %+v", resp.StatusCode, bad)
	}
	resp = authJSON(t, http.MethodPost, srv.URL+"/api/drawings", token, map[string]any{"title": strings.Repeat("长", 101)}, "")
	resp.Body.Close()
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("超长标题应 400，实际 %d", resp.StatusCode)
	}

	// 超过请求体上限必须明确返回 413，而不是模糊的 JSON 解析错误
	oversize := append([]byte(`{"title":"x","scene":`), bytes.Repeat([]byte(" "), maxDrawingRequestBytes+1)...)
	resp = authPost(t, srv.URL+"/api/drawings", token, "application/json", oversize)
	body, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	if resp.StatusCode != http.StatusRequestEntityTooLarge || !strings.Contains(string(body), "上限") {
		t.Fatalf("超限请求应 413，实际 %d %s", resp.StatusCode, body)
	}
}

func TestDrawingAPICrossAccountDeniedAndDelete(t *testing.T) {
	srv, st, accSvc, token := newServer(t)
	acc, err := accSvc.CreateAccount(account.AccountInput{Name: "第二公众号", Color: "#0369a1"})
	if err != nil {
		t.Fatal(err)
	}
	drawing, err := st.CreateDrawing("默认账号绘图", nil)
	if err != nil {
		t.Fatal(err)
	}

	// 不带账号头（默认账号）可读取
	resp := authJSON(t, http.MethodGet, srv.URL+"/api/drawings/"+drawing.ID, token, nil, "")
	got := decodeJSON[drawingResp](t, resp)
	if resp.StatusCode != http.StatusOK || got.Title != "默认账号绘图" {
		t.Fatalf("默认账号应可读取: %d %+v", resp.StatusCode, got)
	}
	// B 账号请求同一 ID 应 404
	resp = authJSON(t, http.MethodGet, srv.URL+"/api/drawings/"+drawing.ID, token, nil, acc.ID)
	resp.Body.Close()
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("跨账号读取应 404，实际 %d", resp.StatusCode)
	}
	resp = authJSON(t, http.MethodDelete, srv.URL+"/api/drawings/"+drawing.ID, token, nil, acc.ID)
	resp.Body.Close()
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("跨账号删除应 404，实际 %d", resp.StatusCode)
	}
	// 原账号仍存在
	if _, err := st.GetDrawing(drawing.ID); err != nil {
		t.Fatalf("跨账号删除不应影响原绘图: %v", err)
	}

	// 删除（移入回收站）
	resp = authJSON(t, http.MethodDelete, srv.URL+"/api/drawings/"+drawing.ID, token, nil, "")
	resp.Body.Close()
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("删除应 204，实际 %d", resp.StatusCode)
	}
	resp = authJSON(t, http.MethodGet, srv.URL+"/api/drawings/"+drawing.ID, token, nil, "")
	resp.Body.Close()
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("删除后应 404，实际 %d", resp.StatusCode)
	}
}

func TestDrawingVersionsAPIAndIsolation(t *testing.T) {
	srv, _, accSvc, token := newServer(t)
	acc, err := accSvc.CreateAccount(account.AccountInput{Name: "第二公众号", Color: "#0369a1"})
	if err != nil {
		t.Fatal(err)
	}
	resp := authJSON(t, http.MethodGet, srv.URL+"/api/drawings/missing-id/versions", "", nil, "")
	resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("未登录访问历史版本应 401，实际 %d", resp.StatusCode)
	}

	resp = authJSON(t, http.MethodPost, srv.URL+"/api/drawings", token, map[string]any{"title": "版本接口绘图"}, "")
	created := decodeJSON[drawingResp](t, resp)
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("创建失败: %d %+v", resp.StatusCode, created)
	}
	resp = authJSON(t, http.MethodPut, srv.URL+"/api/drawings/"+created.ID, token, map[string]any{
		"title": "版本接口绘图 v2", "scene": json.RawMessage(testDrawingScene), "base_version": 1,
	}, "")
	saved := decodeJSON[drawingResp](t, resp)
	if resp.StatusCode != http.StatusOK || saved.Version != 2 {
		t.Fatalf("保存 v2 失败: %d %+v", resp.StatusCode, saved)
	}

	type versionsResp struct {
		Items []store.DrawingVersionMeta `json:"items"`
		Total int                        `json:"total"`
	}
	resp = authJSON(t, http.MethodGet, srv.URL+"/api/drawings/"+created.ID+"/versions", token, nil, "")
	list := decodeJSON[versionsResp](t, resp)
	if resp.StatusCode != http.StatusOK || list.Total != 1 || len(list.Items) != 1 || list.Items[0].Version != 1 {
		t.Fatalf("版本列表不符: %d %+v", resp.StatusCode, list)
	}
	resp = authJSON(t, http.MethodGet, srv.URL+"/api/drawings/"+created.ID+"/versions/1", token, nil, "")
	versionDetail := decodeJSON[struct {
		Version int             `json:"version"`
		Title   string          `json:"title"`
		Scene   json.RawMessage `json:"scene"`
		Error   string          `json:"error"`
	}](t, resp)
	if resp.StatusCode != http.StatusOK || versionDetail.Version != 1 || versionDetail.Title != "版本接口绘图" || len(versionDetail.Scene) == 0 {
		t.Fatalf("版本详情不符: %d %+v", resp.StatusCode, versionDetail)
	}
	resp = authJSON(t, http.MethodGet, srv.URL+"/api/drawings/"+created.ID+"/versions/99", token, nil, "")
	resp.Body.Close()
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("不存在版本应 404，实际 %d", resp.StatusCode)
	}
	resp = authJSON(t, http.MethodGet, srv.URL+"/api/drawings/"+created.ID+"/versions/abc", token, nil, "")
	resp.Body.Close()
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("非法版本号应 400，实际 %d", resp.StatusCode)
	}

	// 跨账号隔离
	resp = authJSON(t, http.MethodGet, srv.URL+"/api/drawings/"+created.ID+"/versions", token, nil, acc.ID)
	resp.Body.Close()
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("跨账号读取历史版本应 404，实际 %d", resp.StatusCode)
	}
	resp = authJSON(t, http.MethodPost, srv.URL+"/api/drawings/"+created.ID+"/versions/1/restore", token, map[string]any{"base_version": 2}, acc.ID)
	resp.Body.Close()
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("跨账号恢复历史版本应 404，实际 %d", resp.StatusCode)
	}

	// 冲突 409 与恢复成功
	resp = authJSON(t, http.MethodPost, srv.URL+"/api/drawings/"+created.ID+"/versions/1/restore", token, map[string]any{"base_version": 1}, "")
	conflict := decodeJSON[drawingResp](t, resp)
	if resp.StatusCode != http.StatusConflict || conflict.Error == "" {
		t.Fatalf("恢复版本 base_version 冲突应 409，实际 %d %+v", resp.StatusCode, conflict)
	}
	resp = authJSON(t, http.MethodPost, srv.URL+"/api/drawings/"+created.ID+"/versions/1/restore", token, map[string]any{"base_version": 2}, "")
	restored := decodeJSON[drawingResp](t, resp)
	if resp.StatusCode != http.StatusOK || restored.Version != 3 || restored.Title != "版本接口绘图" {
		t.Fatalf("恢复历史版本失败: %d %+v", resp.StatusCode, restored)
	}
	resp = authJSON(t, http.MethodGet, srv.URL+"/api/drawings/"+created.ID+"/versions", token, nil, "")
	list = decodeJSON[versionsResp](t, resp)
	if list.Total != 2 || len(list.Items) != 2 || list.Items[0].Version != 2 {
		t.Fatalf("恢复后版本列表不符: %+v", list)
	}
}

func TestDrawingTrashAPIAndAccountIsolation(t *testing.T) {
	srv, st, accSvc, token := newServer(t)
	acc, err := accSvc.CreateAccount(account.AccountInput{Name: "第二公众号", Color: "#0369a1"})
	if err != nil {
		t.Fatal(err)
	}

	// 未登录不可访问回收站
	resp := authJSON(t, http.MethodGet, srv.URL+"/api/drawings/trash", "", nil, "")
	resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("未登录访问回收站应 401，实际 %d", resp.StatusCode)
	}

	// 创建绘图、上传缩略图并移入回收站
	resp = authJSON(t, http.MethodPost, srv.URL+"/api/drawings", token, map[string]any{
		"title": "回收站接口绘图", "scene": json.RawMessage(testDrawingScene),
	}, "")
	created := decodeJSON[drawingResp](t, resp)
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("创建失败: %d %+v", resp.StatusCode, created)
	}
	resp = authDo(t, http.MethodPut, srv.URL+"/api/drawings/"+created.ID+"/thumbnail", token, bytes.NewReader(tinyPNG), "image/png")
	resp.Body.Close()
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("上传缩略图应 204，实际 %d", resp.StatusCode)
	}
	resp = authJSON(t, http.MethodDelete, srv.URL+"/api/drawings/"+created.ID, token, nil, "")
	resp.Body.Close()
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("移入回收站应 204，实际 %d", resp.StatusCode)
	}

	type trashList struct {
		Items []store.DrawingTrashItem `json:"items"`
		Total int                      `json:"total"`
	}
	getTrash := func(accountID string) trashList {
		t.Helper()
		r := authJSON(t, http.MethodGet, srv.URL+"/api/drawings/trash?q="+"回收站", token, nil, accountID)
		if r.StatusCode != http.StatusOK {
			t.Fatalf("回收站列表应 200，实际 %d", r.StatusCode)
		}
		return decodeJSON[trashList](t, r)
	}
	list := getTrash("")
	if list.Total != 1 || len(list.Items) != 1 {
		t.Fatalf("回收站列表应有 1 条: %+v", list)
	}
	item := list.Items[0]
	if item.ID != created.ID || item.Title != "回收站接口绘图" || !item.HasThumbnail || item.DeletedAt == "" {
		t.Fatalf("回收站条目不符: %+v", item)
	}
	// 另一账号回收站隔离，且不能恢复/彻底删除本账号回收站条目
	if other := getTrash(acc.ID); other.Total != 0 || len(other.Items) != 0 {
		t.Fatalf("跨账号回收站应隔离: %+v", other)
	}
	for _, tc := range []struct {
		method string
		path   string
	}{
		{http.MethodPost, "/api/drawings/" + created.ID + "/restore"},
		{http.MethodDelete, "/api/drawings/" + created.ID + "/purge"},
	} {
		r := authJSON(t, tc.method, srv.URL+tc.path, token, nil, acc.ID)
		r.Body.Close()
		if r.StatusCode != http.StatusNotFound {
			t.Fatalf("跨账号 %s 应 404，实际 %d", tc.path, r.StatusCode)
		}
	}
	if again := getTrash(""); again.Total != 1 {
		t.Fatalf("跨账号操作不应影响原账号回收站: %+v", again)
	}

	// 恢复：保留版本与缩略图
	resp = authJSON(t, http.MethodPost, srv.URL+"/api/drawings/"+created.ID+"/restore", token, nil, "")
	restored := decodeJSON[drawingResp](t, resp)
	if resp.StatusCode != http.StatusOK || restored.ID != created.ID || !restored.HasThumbnail {
		t.Fatalf("恢复失败: %d %+v", resp.StatusCode, restored)
	}
	resp = authGet(t, srv.URL+"/api/drawings/"+created.ID+"/thumbnail", token)
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("恢复后缩略图应可读取，实际 %d", resp.StatusCode)
	}
	if empty := getTrash(""); empty.Total != 0 {
		t.Fatalf("恢复后回收站应为空: %+v", empty)
	}

	// 恢复冲突 409
	resp = authJSON(t, http.MethodDelete, srv.URL+"/api/drawings/"+created.ID, token, nil, "")
	resp.Body.Close()
	if _, err := st.ImportDrawing(store.DrawingMeta{ID: created.ID, Title: "冲突", Version: 3}, json.RawMessage(testDrawingScene)); err != nil {
		t.Fatalf("准备冲突数据失败: %v", err)
	}
	resp = authJSON(t, http.MethodPost, srv.URL+"/api/drawings/"+created.ID+"/restore", token, nil, "")
	conflict := decodeJSON[drawingResp](t, resp)
	if resp.StatusCode != http.StatusConflict || !strings.Contains(conflict.Error, "已存在") {
		t.Fatalf("恢复冲突应 409，实际 %d %+v", resp.StatusCode, conflict)
	}

	// 彻底删除
	resp = authJSON(t, http.MethodDelete, srv.URL+"/api/drawings/"+created.ID+"/purge", token, nil, "")
	resp.Body.Close()
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("彻底删除应 204，实际 %d", resp.StatusCode)
	}
	resp = authJSON(t, http.MethodDelete, srv.URL+"/api/drawings/"+created.ID+"/purge", token, nil, "")
	resp.Body.Close()
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("重复彻底删除应 404，实际 %d", resp.StatusCode)
	}

	// 清空回收站
	for _, title := range []string{"清空一", "清空二"} {
		r := authJSON(t, http.MethodPost, srv.URL+"/api/drawings", token, map[string]any{"title": title}, "")
		d := decodeJSON[drawingResp](t, r)
		if r.StatusCode != http.StatusCreated {
			t.Fatalf("创建清空测试数据失败: %d", r.StatusCode)
		}
		r = authJSON(t, http.MethodDelete, srv.URL+"/api/drawings/"+d.ID, token, nil, "")
		r.Body.Close()
		if r.StatusCode != http.StatusNoContent {
			t.Fatalf("移入回收站失败: %d", r.StatusCode)
		}
	}
	resp = authJSON(t, http.MethodPost, srv.URL+"/api/drawings/trash/clear", token, nil, "")
	cleared := decodeJSON[struct {
		Deleted int `json:"deleted"`
	}](t, resp)
	if resp.StatusCode != http.StatusOK || cleared.Deleted != 2 {
		t.Fatalf("清空回收站失败: %d %+v", resp.StatusCode, cleared)
	}
	if empty := getTrash(""); empty.Total != 0 {
		t.Fatalf("清空后回收站应为空: %+v", empty)
	}
}
