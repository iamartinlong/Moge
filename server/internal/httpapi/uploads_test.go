package httpapi

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"io"
	"mime/multipart"
	"net/http"
	"testing"
)

// 1x1 透明 PNG
var tinyPNG, _ = base64.StdEncoding.DecodeString("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=")

func uploadForm(t *testing.T, filename string, data []byte) (*bytes.Buffer, string) {
	t.Helper()
	var buf bytes.Buffer
	w := multipart.NewWriter(&buf)
	part, err := w.CreateFormFile("file", filename)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := part.Write(data); err != nil {
		t.Fatal(err)
	}
	if err := w.Close(); err != nil {
		t.Fatal(err)
	}
	return &buf, w.FormDataContentType()
}

func TestUploadListServeDelete(t *testing.T) {
	srv, as, _ := newTestAPI(t)
	token, _, err := as.Setup("admin", "password123")
	if err != nil {
		t.Fatal(err)
	}
	// 未登录不能上传
	body, ct := uploadForm(t, "a.png", tinyPNG)
	resp := authPost(t, srv.URL+"/api/uploads", "", ct, body.Bytes())
	resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized {
		t.Errorf("未登录上传应 401，实际 %d", resp.StatusCode)
	}
	// 正常上传
	body, ct = uploadForm(t, "a.png", tinyPNG)
	resp = authPost(t, srv.URL+"/api/uploads", token, ct, body.Bytes())
	var item UploadItem
	_ = json.NewDecoder(resp.Body).Decode(&item)
	resp.Body.Close()
	if resp.StatusCode != http.StatusCreated || item.URL == "" {
		t.Fatalf("上传应成功，实际 %d %+v", resp.StatusCode, item)
	}
	if item.Size != int64(len(tinyPNG)) {
		t.Errorf("文件大小不对: %d", item.Size)
	}
	// 列表
	listResp := authGet(t, srv.URL+"/api/uploads", token)
	var list struct {
		Items []UploadItem `json:"items"`
	}
	_ = json.NewDecoder(listResp.Body).Decode(&list)
	listResp.Body.Close()
	if len(list.Items) != 1 || list.Items[0].Name != item.Name {
		t.Errorf("上传列表不对: %+v", list)
	}
	// 静态访问（无需登录）
	imgResp, err := http.Get(srv.URL + item.URL)
	if err != nil {
		t.Fatal(err)
	}
	imgResp.Body.Close()
	if imgResp.StatusCode != http.StatusOK {
		t.Errorf("图片静态访问应 200，实际 %d", imgResp.StatusCode)
	}
	// 非图片拒绝
	body, ct = uploadForm(t, "x.txt", []byte("这不是图片"))
	badResp := authPost(t, srv.URL+"/api/uploads", token, ct, body.Bytes())
	badResp.Body.Close()
	if badResp.StatusCode != http.StatusBadRequest {
		t.Errorf("非图片上传应 400，实际 %d", badResp.StatusCode)
	}
	// 删除
	req, _ := http.NewRequest(http.MethodDelete, srv.URL+"/api/uploads/"+item.Name, nil)
	req.Header.Set("Authorization", "Bearer "+token)
	delResp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	delResp.Body.Close()
	if delResp.StatusCode != http.StatusNoContent {
		t.Errorf("删除图片应 204，实际 %d", delResp.StatusCode)
	}
	gone, _ := http.Get(srv.URL + item.URL)
	gone.Body.Close()
	if gone.StatusCode != http.StatusNotFound {
		t.Errorf("删除后静态访问应 404，实际 %d", gone.StatusCode)
	}
}

func TestUploadGroupsRenameMoveBatchDelete(t *testing.T) {
	srv, as, _ := newTestAPI(t)
	token, _, err := as.Setup("admin", "password123")
	if err != nil {
		t.Fatal(err)
	}

	upload := func(filename string) UploadItem {
		t.Helper()
		body, ct := uploadForm(t, filename, tinyPNG)
		resp := authPost(t, srv.URL+"/api/uploads", token, ct, body.Bytes())
		defer resp.Body.Close()
		if resp.StatusCode != http.StatusCreated {
			t.Fatalf("上传失败: %d", resp.StatusCode)
		}
		var item UploadItem
		_ = json.NewDecoder(resp.Body).Decode(&item)
		return item
	}
	first := upload("原始图片.png")
	if first.DisplayName != "原始图片.png" || first.GroupID != "" {
		t.Fatalf("上传应保留原始文件名且默认未分组: %+v", first)
	}
	second := upload("第二张.png")

	// 新建分组 + 重名校验
	createResp := authJSON(t, http.MethodPost, srv.URL+"/api/upload-groups", token, map[string]string{"name": "封面"}, "")
	if createResp.StatusCode != http.StatusCreated {
		t.Fatalf("新建分组应 201，实际 %d", createResp.StatusCode)
	}
	group := decodeJSON[struct {
		ID   string `json:"id"`
		Name string `json:"name"`
	}](t, createResp)
	dup := authJSON(t, http.MethodPost, srv.URL+"/api/upload-groups", token, map[string]string{"name": "封面"}, "")
	dup.Body.Close()
	if dup.StatusCode != http.StatusConflict {
		t.Errorf("重名分组应 409，实际 %d", dup.StatusCode)
	}

	// 重命名图片并指定分组；物理文件名与 URL 不变
	upd := authJSON(t, http.MethodPut, srv.URL+"/api/uploads/"+first.Name, token, map[string]string{
		"display_name": "文章头图", "group_id": group.ID, "keywords": "春季, 封面",
	}, "")
	if upd.StatusCode != http.StatusOK {
		msg, _ := io.ReadAll(upd.Body)
		t.Fatalf("修改图片应 200，实际 %d %s", upd.StatusCode, msg)
	}
	updated := decodeJSON[UploadItem](t, upd)
	if updated.DisplayName != "文章头图" || updated.GroupID != group.ID || updated.URL != first.URL || updated.Keywords != "春季, 封面" {
		t.Errorf("修改结果不对: %+v", updated)
	}

	// 列表与分组计数
	list := decodeJSON[struct{ Items []UploadItem }](t, authJSON(t, http.MethodGet, srv.URL+"/api/uploads", token, nil, ""))
	if len(list.Items) != 2 {
		t.Fatalf("应列出 2 张图片，实际 %d", len(list.Items))
	}
	groups := decodeJSON[struct {
		Items []struct {
			ID    string `json:"id"`
			Name  string `json:"name"`
			Count int    `json:"count"`
		} `json:"items"`
	}](t, authJSON(t, http.MethodGet, srv.URL+"/api/upload-groups", token, nil, ""))
	if len(groups.Items) != 1 || groups.Items[0].Count != 1 {
		t.Errorf("分组计数应为 1: %+v", groups.Items)
	}

	// 重命名分组
	ren := authJSON(t, http.MethodPut, srv.URL+"/api/upload-groups/"+group.ID, token, map[string]string{"name": "头图"}, "")
	if ren.StatusCode != http.StatusOK {
		t.Fatalf("重命名分组应 200，实际 %d", ren.StatusCode)
	}
	ren.Body.Close()

	// 批量移动第二张到同一分组
	move := authJSON(t, http.MethodPost, srv.URL+"/api/uploads/move", token, map[string]any{
		"names": []string{second.Name}, "group_id": group.ID,
	}, "")
	if move.StatusCode != http.StatusOK {
		msg, _ := io.ReadAll(move.Body)
		t.Fatalf("批量移动应 200，实际 %d %s", move.StatusCode, msg)
	}
	move.Body.Close()

	// 删除分组：图片回到未分组但不删除文件
	delGroup := authJSON(t, http.MethodDelete, srv.URL+"/api/upload-groups/"+group.ID, token, nil, "")
	delGroup.Body.Close()
	if delGroup.StatusCode != http.StatusNoContent {
		t.Errorf("删除分组应 204，实际 %d", delGroup.StatusCode)
	}
	list2 := decodeJSON[struct{ Items []UploadItem }](t, authJSON(t, http.MethodGet, srv.URL+"/api/uploads", token, nil, ""))
	foundKeywords := false
	for _, item := range list2.Items {
		if item.GroupID != "" {
			t.Errorf("删除分组后图片应未分组: %+v", item)
		}
		if item.Name == first.Name && item.Keywords == "春季, 封面" {
			foundKeywords = true
		}
	}
	if !foundKeywords {
		t.Errorf("移动/删除分组后关键字应保留: %+v", list2.Items)
	}

	// 批量删除
	batch := authJSON(t, http.MethodPost, srv.URL+"/api/uploads/batch-delete", token, map[string]any{
		"names": []string{first.Name, second.Name},
	}, "")
	if batch.StatusCode != http.StatusOK {
		msg, _ := io.ReadAll(batch.Body)
		t.Fatalf("批量删除应 200，实际 %d %s", batch.StatusCode, msg)
	}
	result := decodeJSON[struct {
		Deleted int `json:"deleted"`
	}](t, batch)
	if result.Deleted != 2 {
		t.Errorf("应删除 2 张，实际 %d", result.Deleted)
	}
	gone, _ := http.Get(srv.URL + first.URL)
	gone.Body.Close()
	if gone.StatusCode != http.StatusNotFound {
		t.Errorf("批量删除后静态访问应 404，实际 %d", gone.StatusCode)
	}
	list3 := decodeJSON[struct{ Items []UploadItem }](t, authJSON(t, http.MethodGet, srv.URL+"/api/uploads", token, nil, ""))
	if len(list3.Items) != 0 {
		t.Errorf("批量删除后列表应为空，实际 %+v", list3.Items)
	}
}
