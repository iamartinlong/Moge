package mcpapi

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/modelcontextprotocol/go-sdk/mcp"

	"github.com/iamartinlong/Moge/server/internal/account"
	"github.com/iamartinlong/Moge/server/internal/auth"
	"github.com/iamartinlong/Moge/server/internal/store"
)

type authRoundTripper struct {
	token string
	base  http.RoundTripper
}

func (rt authRoundTripper) RoundTrip(req *http.Request) (*http.Response, error) {
	clone := req.Clone(req.Context())
	clone.Header.Set("Authorization", "Bearer "+rt.token)
	base := rt.base
	if base == nil {
		base = http.DefaultTransport
	}
	return base.RoundTrip(clone)
}

func setupMCP(t *testing.T) (*httptest.Server, *store.Store, *auth.Service, *account.Service) {
	t.Helper()
	dir := filepath.Join(t.TempDir(), "data")
	accSvc, err := account.Open(dir)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { accSvc.Close() })
	st, err := accSvc.StoreFor("")
	if err != nil {
		t.Fatal(err)
	}
	as, err := auth.Open(dir)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { as.Close() })
	srv := httptest.NewServer(New(accSvc, as, "test"))
	t.Cleanup(srv.Close)
	return srv, st, as, accSvc
}

func connectMCP(t *testing.T, srv *httptest.Server, token string) *mcp.ClientSession {
	t.Helper()
	client := mcp.NewClient(&mcp.Implementation{Name: "test-client", Version: "1.0.0"}, nil)
	transport := &mcp.StreamableClientTransport{
		Endpoint:             srv.URL,
		HTTPClient:           &http.Client{Transport: authRoundTripper{token: token}},
		DisableStandaloneSSE: true,
	}
	session, err := client.Connect(context.Background(), transport, nil)
	if err != nil {
		t.Fatalf("Connect: %v", err)
	}
	t.Cleanup(func() { session.Close() })
	return session
}

func TestMCPCreateArticle(t *testing.T) {
	srv, st, as, _ := setupMCP(t)
	raw, _, err := as.CreateAccessToken("test", []string{auth.ScopeArticleWrite, auth.ScopeArticleRead}, nil, 0)
	if err != nil {
		t.Fatal(err)
	}
	session := connectMCP(t, srv, raw)

	tools, err := session.ListTools(context.Background(), nil)
	if err != nil {
		t.Fatalf("ListTools: %v", err)
	}
	names := map[string]bool{}
	for _, tool := range tools.Tools {
		names[tool.Name] = true
	}
	for _, want := range []string{"create_article", "list_articles", "get_article", "list_presets", "list_accounts", "list_images", "list_image_groups", "upload_image", "create_image_group"} {
		if !names[want] {
			t.Errorf("tools/list 应包含 %s: %+v", want, names)
		}
	}

	res, err := session.CallTool(context.Background(), &mcp.CallToolParams{
		Name: "create_article",
		Arguments: map[string]any{
			"title":  "MCP 创建的标题",
			"body":   "# 你好\n\n来自 MCP 的正文。",
			"author": "AI",
		},
	})
	if err != nil {
		t.Fatalf("CallTool: %v", err)
	}
	if res.IsError {
		t.Fatalf("tool 返回错误: %+v", res.Content)
	}
	items, total, err := st.List("", 10, 0)
	if err != nil || total != 1 {
		t.Fatalf("应创建 1 篇文章: total=%d err=%v", total, err)
	}
	if items[0].Title != "MCP 创建的标题" || items[0].Author != "AI" {
		t.Errorf("文章元信息不对: %+v", items[0])
	}
	d, err := st.Get(items[0].ID)
	if err != nil {
		t.Fatal(err)
	}
	if d.Body != "# 你好\n\n来自 MCP 的正文。" {
		t.Errorf("正文不一致: %q", d.Body)
	}
}

func TestMCPReadTools(t *testing.T) {
	srv, st, as, accSvc := setupMCP(t)
	if _, err := accSvc.SavePreset(store.Preset{Name: "商务蓝", CSS: "p{color:#123}", Style: map[string]any{"theme": "classify"}}); err != nil {
		t.Fatal(err)
	}
	article, err := st.Create("既有文章", "正文关键词芒果")
	if err != nil {
		t.Fatal(err)
	}
	raw, _, err := as.CreateAccessToken("reader", []string{auth.ScopeArticleRead}, nil, 0)
	if err != nil {
		t.Fatal(err)
	}
	session := connectMCP(t, srv, raw)

	listRes, err := session.CallTool(context.Background(), &mcp.CallToolParams{
		Name:      "list_articles",
		Arguments: map[string]any{"query": "", "limit": 10},
	})
	if err != nil || listRes.IsError {
		t.Fatalf("list_articles 应成功: err=%v res=%+v", err, listRes)
	}
	if listRes.StructuredContent == nil {
		t.Errorf("list_articles 应返回 structuredContent")
	}
	getRes, err := session.CallTool(context.Background(), &mcp.CallToolParams{
		Name:      "get_article",
		Arguments: map[string]any{"id": article.ID},
	})
	if err != nil || getRes.IsError {
		t.Fatalf("get_article 应成功: err=%v res=%+v", err, getRes)
	}
	presetsRes, err := session.CallTool(context.Background(), &mcp.CallToolParams{
		Name:      "list_presets",
		Arguments: map[string]any{},
	})
	if err != nil || presetsRes.IsError {
		t.Fatalf("list_presets 应成功: err=%v res=%+v", err, presetsRes)
	}
	if presetsRes.StructuredContent == nil {
		t.Errorf("list_presets 应返回 structuredContent")
	}

	// 只有 article:read 的令牌不能创建文章：作为工具错误返回，模型能看懂并纠正
	createRes, err := session.CallTool(context.Background(), &mcp.CallToolParams{
		Name:      "create_article",
		Arguments: map[string]any{"body": "无权限创建"},
	})
	if err != nil {
		t.Fatalf("缺少权限应作为工具错误返回而不是协议错误: %v", err)
	}
	if !createRes.IsError {
		t.Errorf("只读令牌调用 create_article 应返回 isError")
	}
	if total := st.Count(); total != 1 {
		t.Errorf("无权限调用不应写入文章，实际 %d 篇", total)
	}
}

// 多公众号令牌：只授权某个公众号时，不带 account_id 默认落到该公众号；越权访问返回工具错误
func TestMCPMultiAccountScope(t *testing.T) {
	srv, st, as, accSvc := setupMCP(t)
	other, err := accSvc.CreateAccount(account.AccountInput{Name: "第二个公众号"})
	if err != nil {
		t.Fatal(err)
	}
	otherStore, err := accSvc.StoreFor(other.ID)
	if err != nil {
		t.Fatal(err)
	}
	raw, _, err := as.CreateAccessToken("scoped", []string{auth.ScopeArticleWrite, auth.ScopeArticleRead}, []string{other.ID}, 0)
	if err != nil {
		t.Fatal(err)
	}
	session := connectMCP(t, srv, raw)

	accRes, err := session.CallTool(context.Background(), &mcp.CallToolParams{
		Name:      "list_accounts",
		Arguments: map[string]any{},
	})
	if err != nil || accRes.IsError {
		t.Fatalf("list_accounts 应成功: err=%v res=%+v", err, accRes)
	}
	var accountsOut struct {
		Items []accountSummary `json:"items"`
	}
	if data, _ := json.Marshal(accRes.StructuredContent); len(data) > 0 {
		_ = json.Unmarshal(data, &accountsOut)
	}
	if len(accountsOut.Items) != 1 || accountsOut.Items[0].ID != other.ID {
		t.Errorf("list_accounts 只应返回授权的公众号: %+v", accountsOut.Items)
	}

	createRes, err := session.CallTool(context.Background(), &mcp.CallToolParams{
		Name:      "create_article",
		Arguments: map[string]any{"title": "多账号文章", "body": "正文"},
	})
	if err != nil || createRes.IsError {
		t.Fatalf("在授权公众号建文应成功: err=%v res=%+v", err, createRes)
	}
	if otherStore.Count() != 1 || st.Count() != 0 {
		t.Errorf("文章应只写入被授权公众号: other=%d default=%d", otherStore.Count(), st.Count())
	}

	denied, err := session.CallTool(context.Background(), &mcp.CallToolParams{
		Name:      "create_article",
		Arguments: map[string]any{"account_id": "default", "title": "越权", "body": "正文"},
	})
	if err != nil {
		t.Fatalf("越权应作为工具错误返回: %v", err)
	}
	if !denied.IsError || st.Count() != 0 {
		t.Errorf("令牌不应能写入未授权公众号: isError=%v default=%d", denied.IsError, st.Count())
	}
}

func TestMCPRejectsBadTokenAndScope(t *testing.T) {
	srv, _, as, _ := setupMCP(t)

	// 无令牌直接请求 401
	resp, err := http.Post(srv.URL, "application/json", nil)
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized {
		t.Errorf("无令牌访问 /mcp 应 401，实际 %d", resp.StatusCode)
	}
	// 错误令牌
	req, _ := http.NewRequest(http.MethodPost, srv.URL, nil)
	req.Header.Set("Authorization", "Bearer mg_pat_invalid")
	resp, err = http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized {
		t.Errorf("错误令牌应 401，实际 %d", resp.StatusCode)
	}
	// 只有写权限的令牌可以建文，但不能调用只读工具
	writeOnly, _, err := as.CreateAccessToken("writeonly", []string{auth.ScopeArticleWrite}, nil, 0)
	if err != nil {
		t.Fatal(err)
	}
	session := connectMCP(t, srv, writeOnly)
	res, err := session.CallTool(context.Background(), &mcp.CallToolParams{
		Name:      "list_articles",
		Arguments: map[string]any{},
	})
	if err != nil {
		t.Fatalf("缺少读权限应作为工具错误返回: %v", err)
	}
	if !res.IsError {
		t.Errorf("只有 article:write 的令牌调用 list_articles 应返回 isError")
	}
}

const mcpTinyPNGBase64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="

func decodeStructured[T any](t *testing.T, res *mcp.CallToolResult) T {
	t.Helper()
	var out T
	raw, err := json.Marshal(res.StructuredContent)
	if err != nil {
		t.Fatalf("marshal structured content: %v", err)
	}
	if err := json.Unmarshal(raw, &out); err != nil {
		t.Fatalf("unmarshal structured content: %v", err)
	}
	return out
}

func TestMCPImageTools(t *testing.T) {
	srv, st, as, accSvc := setupMCP(t)
	group, err := st.CreateUploadGroup("封面")
	if err != nil {
		t.Fatal(err)
	}
	raw, _, err := as.CreateAccessToken("image-agent", []string{
		auth.ScopeArticleWrite, auth.ScopeArticleRead, auth.ScopeImageRead, auth.ScopeImageWrite,
	}, nil, 0)
	if err != nil {
		t.Fatal(err)
	}
	session := connectMCP(t, srv, raw)

	groupRes, err := session.CallTool(context.Background(), &mcp.CallToolParams{Name: "list_image_groups", Arguments: map[string]any{}})
	if err != nil || groupRes.IsError {
		t.Fatalf("list_image_groups 应成功: err=%v res=%+v", err, groupRes)
	}
	groups := decodeStructured[listImageGroupsOutput](t, groupRes)
	if len(groups.Items) != 1 || groups.Items[0].ID != group.ID || groups.Items[0].Count != 0 {
		t.Errorf("分组结果不对: %+v", groups.Items)
	}

	uploadRes, err := session.CallTool(context.Background(), &mcp.CallToolParams{
		Name: "upload_image",
		Arguments: map[string]any{
			"image_base64": "data:image/png;base64," + mcpTinyPNGBase64,
			"filename":     "文章配图.png",
			"group_id":     group.ID,
			"keywords":     "春日, 配图",
		},
	})
	if err != nil || uploadRes.IsError {
		t.Fatalf("upload_image 应成功: err=%v res=%+v", err, uploadRes)
	}
	uploaded := decodeStructured[imageItem](t, uploadRes)
	if uploaded.URL == "" || uploaded.Name == "" || uploaded.DisplayName != "文章配图.png" {
		t.Errorf("上传结果不对: %+v", uploaded)
	}
	if uploaded.Markdown != "![文章配图.png]("+uploaded.URL+")" {
		t.Errorf("Markdown 链接不对: %q", uploaded.Markdown)
	}
	if _, err := os.Stat(filepath.Join(st.UploadDir(), uploaded.Name)); err != nil {
		t.Errorf("上传文件应落到图片库: %v", err)
	}

	listRes, err := session.CallTool(context.Background(), &mcp.CallToolParams{
		Name:      "list_images",
		Arguments: map[string]any{"query": "春日", "group_id": group.ID, "limit": 10, "offset": 0},
	})
	if err != nil || listRes.IsError {
		t.Fatalf("list_images 应成功: err=%v res=%+v", err, listRes)
	}
	list := decodeStructured[listImagesOutput](t, listRes)
	if list.Total != 1 || len(list.Items) != 1 || list.Items[0].Name != uploaded.Name || list.Items[0].GroupName != "封面" {
		t.Errorf("图片查询结果不对: %+v", list)
	}
	ungroupedRes, err := session.CallTool(context.Background(), &mcp.CallToolParams{
		Name:      "list_images",
		Arguments: map[string]any{"group_id": "ungrouped"},
	})
	if err != nil || ungroupedRes.IsError {
		t.Fatalf("未分组查询应成功: err=%v res=%+v", err, ungroupedRes)
	}
	if ungrouped := decodeStructured[listImagesOutput](t, ungroupedRes); ungrouped.Total != 0 {
		t.Errorf("未分组应为空: %+v", ungrouped)
	}

	articleRes, err := session.CallTool(context.Background(), &mcp.CallToolParams{
		Name: "create_article",
		Arguments: map[string]any{
			"title": "带配图的文章",
			"body":  "# 带配图\n\n" + uploaded.Markdown + "\n\n正文",
		},
	})
	if err != nil || articleRes.IsError {
		t.Fatalf("用上传图片创建文章应成功: err=%v res=%+v", err, articleRes)
	}

	for _, bad := range []map[string]any{
		{"image_base64": "not-base64!!"},
		{"image_base64": base64.StdEncoding.EncodeToString([]byte("hello"))},
		{"image_base64": base64.StdEncoding.EncodeToString([]byte("<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>"))},
		{"image_base64": mcpTinyPNGBase64, "group_id": "missing-group"},
		{"image_base64": mcpTinyPNGBase64, "display_name": strings.Repeat("长", 101)},
	} {
		res, err := session.CallTool(context.Background(), &mcp.CallToolParams{Name: "upload_image", Arguments: bad})
		if err != nil {
			t.Fatalf("非法上传应返回工具错误而不是协议错误: %v", err)
		}
		if !res.IsError {
			t.Errorf("非法上传应被拒绝: %+v", bad)
		}
	}

	// 只有 article 权限的令牌不能访问图片工具
	articleOnly, _, err := as.CreateAccessToken("article-only", []string{auth.ScopeArticleWrite, auth.ScopeArticleRead}, nil, 0)
	if err != nil {
		t.Fatal(err)
	}
	session2 := connectMCP(t, srv, articleOnly)
	denied, err := session2.CallTool(context.Background(), &mcp.CallToolParams{Name: "list_images", Arguments: map[string]any{}})
	if err != nil || !denied.IsError {
		t.Errorf("缺少 image:read 应返回 isError: err=%v res=%+v", err, denied)
	}
	deniedUpload, err := session2.CallTool(context.Background(), &mcp.CallToolParams{
		Name: "upload_image", Arguments: map[string]any{"image_base64": mcpTinyPNGBase64},
	})
	if err != nil || !deniedUpload.IsError {
		t.Errorf("缺少 image:write 应返回 isError: err=%v res=%+v", err, deniedUpload)
	}

	// 公众号隔离：只授权其他公众号的令牌不能访问默认公众号图片库
	other, err := accSvc.CreateAccount(account.AccountInput{Name: "另一个公众号"})
	if err != nil {
		t.Fatal(err)
	}
	otherToken, _, err := as.CreateAccessToken("other-image", []string{auth.ScopeImageRead, auth.ScopeImageWrite}, []string{other.ID}, 0)
	if err != nil {
		t.Fatal(err)
	}
	session3 := connectMCP(t, srv, otherToken)
	crossList, err := session3.CallTool(context.Background(), &mcp.CallToolParams{
		Name: "list_images", Arguments: map[string]any{"account_id": "default"},
	})
	if err != nil || !crossList.IsError {
		t.Errorf("跨公众号查询应返回 isError: err=%v res=%+v", err, crossList)
	}
	crossUpload, err := session3.CallTool(context.Background(), &mcp.CallToolParams{
		Name: "upload_image", Arguments: map[string]any{"account_id": "default", "image_base64": mcpTinyPNGBase64},
	})
	if err != nil || !crossUpload.IsError {
		t.Errorf("跨公众号上传应返回 isError: err=%v res=%+v", err, crossUpload)
	}
}

func TestMCPCreateImageGroup(t *testing.T) {
	srv, _, as, accSvc := setupMCP(t)
	// 只有图片上传权限的令牌即可创建分组，无需额外 scope
	writeToken, _, err := as.CreateAccessToken("image-writer", []string{auth.ScopeImageWrite}, nil, 0)
	if err != nil {
		t.Fatal(err)
	}
	session := connectMCP(t, srv, writeToken)

	res, err := session.CallTool(context.Background(), &mcp.CallToolParams{
		Name:      "create_image_group",
		Arguments: map[string]any{"account_id": "default", "name": "MCP 新分组"},
	})
	if err != nil || res.IsError {
		t.Fatalf("create_image_group 应成功: err=%v res=%+v", err, res)
	}
	group := decodeStructured[imageGroupSummary](t, res)
	if group.ID == "" || group.Name != "MCP 新分组" || group.Count != 0 {
		t.Errorf("创建分组结果不对: %+v", group)
	}

	// 拥有 image:write 时也可以直接上传到新建分组
	uploadRes, err := session.CallTool(context.Background(), &mcp.CallToolParams{
		Name: "upload_image",
		Arguments: map[string]any{
			"account_id": "default", "image_base64": mcpTinyPNGBase64,
			"display_name": "分组测试图", "group_id": group.ID,
		},
	})
	if err != nil || uploadRes.IsError {
		t.Fatalf("上传到新分组应成功: err=%v res=%+v", err, uploadRes)
	}
	if uploaded := decodeStructured[imageItem](t, uploadRes); uploaded.GroupName != "MCP 新分组" {
		t.Errorf("上传结果应包含分组名: %+v", uploaded)
	}

	dup, err := session.CallTool(context.Background(), &mcp.CallToolParams{
		Name: "create_image_group", Arguments: map[string]any{"account_id": "default", "name": "MCP 新分组"},
	})
	if err != nil || !dup.IsError {
		t.Errorf("重名分组应返回错误: err=%v res=%+v", err, dup)
	}
	bad, err := session.CallTool(context.Background(), &mcp.CallToolParams{
		Name: "create_image_group", Arguments: map[string]any{"account_id": "default", "name": strings.Repeat("长", 25)},
	})
	if err != nil || !bad.IsError {
		t.Errorf("超长分组名应返回错误: err=%v res=%+v", err, bad)
	}

	readToken, _, err := as.CreateAccessToken("image-reader", []string{auth.ScopeImageRead}, nil, 0)
	if err != nil {
		t.Fatal(err)
	}
	session2 := connectMCP(t, srv, readToken)
	denied, err := session2.CallTool(context.Background(), &mcp.CallToolParams{
		Name: "create_image_group", Arguments: map[string]any{"name": "无权限分组"},
	})
	if err != nil || !denied.IsError {
		t.Errorf("只有 image:read 不能创建分组: err=%v res=%+v", err, denied)
	}

	other, err := accSvc.CreateAccount(account.AccountInput{Name: "其他账号"})
	if err != nil {
		t.Fatal(err)
	}
	otherToken, _, err := as.CreateAccessToken("other-writer", []string{auth.ScopeImageWrite}, []string{other.ID}, 0)
	if err != nil {
		t.Fatal(err)
	}
	session3 := connectMCP(t, srv, otherToken)
	cross, err := session3.CallTool(context.Background(), &mcp.CallToolParams{
		Name: "create_image_group", Arguments: map[string]any{"account_id": "default", "name": "越权分组"},
	})
	if err != nil || !cross.IsError {
		t.Errorf("跨公众号创建分组应返回错误: err=%v res=%+v", err, cross)
	}
}
