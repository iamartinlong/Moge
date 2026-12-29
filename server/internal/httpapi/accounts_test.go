package httpapi

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/iamartinlong/Moge/server/internal/account"
	"github.com/iamartinlong/Moge/server/internal/auth"
)

func authJSON(t *testing.T, method, url, token string, body any, accountID string) *http.Response {
	t.Helper()
	var reader io.Reader
	if body != nil {
		data, _ := json.Marshal(body)
		reader = bytes.NewReader(data)
	}
	req, err := http.NewRequest(method, url, reader)
	if err != nil {
		t.Fatal(err)
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	if accountID != "" {
		req.Header.Set("X-Account-Id", accountID)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	return resp
}

func decodeJSON[T any](t *testing.T, resp *http.Response) T {
	t.Helper()
	defer resp.Body.Close()
	var out T
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
		t.Fatalf("解析响应失败: %v", err)
	}
	return out
}

func TestAccountCRUDIsolationAndTokens(t *testing.T) {
	srv, as, _ := newTestAPI(t)
	token, _, err := as.Setup("admin", "password123")
	if err != nil {
		t.Fatal(err)
	}

	// 首次启动默认公众号
	list := decodeJSON[struct{ Items []account.Account }](t,
		authJSON(t, http.MethodGet, srv.URL+"/api/accounts", token, nil, ""))
	if len(list.Items) != 1 || list.Items[0].ID != "default" {
		t.Fatalf("应有默认公众号: %+v", list.Items)
	}
	defaultID := list.Items[0].ID

	// 新建公众号
	createResp := authJSON(t, http.MethodPost, srv.URL+"/api/accounts", token, map[string]string{
		"name": "有颜设计", "description": "设计类内容", "color": "#0369a1", "avatar": "",
	}, "")
	if createResp.StatusCode != http.StatusCreated {
		msg, _ := io.ReadAll(createResp.Body)
		t.Fatalf("新建公众号应 201，实际 %d %s", createResp.StatusCode, msg)
	}
	created := decodeJSON[account.Account](t, createResp)

	// 重名 409
	dupResp := authJSON(t, http.MethodPost, srv.URL+"/api/accounts", token, map[string]string{"name": "有颜设计"}, "")
	dupResp.Body.Close()
	if dupResp.StatusCode != http.StatusConflict {
		t.Errorf("重名应 409，实际 %d", dupResp.StatusCode)
	}

	// 文章按请求头隔离
	aResp := authJSON(t, http.MethodPost, srv.URL+"/api/articles", token, map[string]string{"title": "A 文章", "body": "A 正文"}, created.ID)
	if aResp.StatusCode != http.StatusCreated {
		msg, _ := io.ReadAll(aResp.Body)
		t.Fatalf("在指定公众号建文应 201，实际 %d %s", aResp.StatusCode, msg)
	}
	aResp.Body.Close()

	type listOut struct {
		Items []any `json:"items"`
		Total int   `json:"total"`
	}
	if got := decodeJSON[listOut](t, authJSON(t, http.MethodGet, srv.URL+"/api/articles", token, nil, created.ID)); got.Total != 1 {
		t.Errorf("新公众号应有 1 篇文章，实际 %d", got.Total)
	}
	if got := decodeJSON[listOut](t, authJSON(t, http.MethodGet, srv.URL+"/api/articles", token, nil, defaultID)); got.Total != 0 {
		t.Errorf("默认公众号不应看到新公众号文章，实际 %d", got.Total)
	}
	if got := decodeJSON[listOut](t, authJSON(t, http.MethodGet, srv.URL+"/api/articles", token, nil, "")); got.Total != 0 {
		t.Errorf("不传 X-Account-Id 应回落默认公众号，实际 total=%d", got.Total)
	}
	badResp := authJSON(t, http.MethodGet, srv.URL+"/api/articles", token, nil, "no-such-account")
	badResp.Body.Close()
	if badResp.StatusCode != http.StatusNotFound {
		t.Errorf("不存在的公众号应 404，实际 %d", badResp.StatusCode)
	}
	dash := decodeJSON[struct {
		Total int `json:"total"`
	}](t, authJSON(t, http.MethodGet, srv.URL+"/api/dashboard", token, nil, created.ID))
	if dash.Total != 1 {
		t.Errorf("新公众号概览应有 1 篇文章，实际 %d", dash.Total)
	}

	// 图片上传按公众号隔离
	form, ct := uploadForm(t, "a.png", tinyPNG)
	req, _ := http.NewRequest(http.MethodPost, srv.URL+"/api/uploads", bytes.NewReader(form.Bytes()))
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("X-Account-Id", created.ID)
	req.Header.Set("Content-Type", ct)
	uploadResp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	uploaded := decodeJSON[UploadItem](t, uploadResp)
	if !strings.HasPrefix(uploaded.URL, "/uploads/"+created.ID+"/") {
		t.Errorf("图片 URL 应按公众号隔离，实际 %q", uploaded.URL)
	}
	defUploads := decodeJSON[struct{ Items []UploadItem }](t,
		authJSON(t, http.MethodGet, srv.URL+"/api/uploads", token, nil, defaultID))
	if len(defUploads.Items) != 0 {
		t.Errorf("默认公众号图片库不应看到其他公众号上传，实际 %+v", defUploads.Items)
	}
	imgResp, err := http.Get(srv.URL + uploaded.URL)
	if err != nil {
		t.Fatal(err)
	}
	imgResp.Body.Close()
	if imgResp.StatusCode != http.StatusOK {
		t.Errorf("隔离后的图片静态访问应 200，实际 %d", imgResp.StatusCode)
	}

	// 头像上传与静态访问
	avatarBody, avatarCT := uploadForm(t, "avatar.png", tinyPNG)
	avatarReq, _ := http.NewRequest(http.MethodPost, srv.URL+"/api/accounts/"+created.ID+"/avatar", avatarBody)
	avatarReq.Header.Set("Authorization", "Bearer "+token)
	avatarReq.Header.Set("Content-Type", avatarCT)
	avatarResp, err := http.DefaultClient.Do(avatarReq)
	if err != nil {
		t.Fatal(err)
	}
	if avatarResp.StatusCode != http.StatusOK {
		msg, _ := io.ReadAll(avatarResp.Body)
		t.Fatalf("头像上传应 200，实际 %d %s", avatarResp.StatusCode, msg)
	}
	updated := decodeJSON[account.Account](t, avatarResp)
	if !strings.HasPrefix(updated.Avatar, "/avatars/") {
		t.Errorf("头像地址不对: %q", updated.Avatar)
	}
	avImg, err := http.Get(srv.URL + updated.Avatar)
	if err != nil {
		t.Fatal(err)
	}
	avImg.Body.Close()
	if avImg.StatusCode != http.StatusOK {
		t.Errorf("头像静态访问应 200，实际 %d", avImg.StatusCode)
	}

	// 创建仅授权该公众号的 MCP 令牌
	tokResp := authJSON(t, http.MethodPost, srv.URL+"/api/mcp-tokens", token, map[string]any{
		"name": "AI", "scopes": []string{"article:write", "article:read"},
		"account_ids": []string{created.ID}, "expires_in_days": 30,
	}, "")
	if tokResp.StatusCode != http.StatusCreated {
		msg, _ := io.ReadAll(tokResp.Body)
		t.Fatalf("创建令牌应 201，实际 %d %s", tokResp.StatusCode, msg)
	}
	createdTok := decodeJSON[struct {
		Token string     `json:"token"`
		Item  auth.Token `json:"item"`
	}](t, tokResp)
	if len(createdTok.Item.AccountIDs) != 1 || createdTok.Item.AccountIDs[0] != created.ID {
		t.Errorf("令牌应记录公众号授权: %+v", createdTok.Item.AccountIDs)
	}

	// 删除公众号：列表移除，仅授权它的令牌被吊销
	delReq, _ := http.NewRequest(http.MethodDelete, srv.URL+"/api/accounts/"+created.ID, nil)
	delReq.Header.Set("Authorization", "Bearer "+token)
	delResp, err := http.DefaultClient.Do(delReq)
	if err != nil {
		t.Fatal(err)
	}
	delResp.Body.Close()
	if delResp.StatusCode != http.StatusNoContent {
		t.Fatalf("删除公众号应 204，实际 %d", delResp.StatusCode)
	}
	if _, err := as.VerifyAccessToken(createdTok.Token); err == nil {
		t.Errorf("仅授权已删除公众号的令牌应被吊销")
	}
	after := decodeJSON[struct{ Items []account.Account }](t,
		authJSON(t, http.MethodGet, srv.URL+"/api/accounts", token, nil, ""))
	if len(after.Items) != 1 || after.Items[0].ID != defaultID {
		t.Errorf("删除后应只剩默认公众号，实际 %+v", after.Items)
	}
}
