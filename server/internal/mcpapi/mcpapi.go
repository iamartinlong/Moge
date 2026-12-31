// Package mcpapi 在同一个 Go 进程里提供 HTTP MCP 服务（Streamable HTTP）。
//
// Web 界面用 JWT 登录，MCP 客户端用独立的访问令牌（Authorization: Bearer mg_pat_...）。
// 两种凭据来源和权限边界分开，避免把登录态长期交给 AI 客户端。
package mcpapi

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"unicode"

	"github.com/modelcontextprotocol/go-sdk/mcp"

	"github.com/iamartinlong/Moge/server/internal/account"
	"github.com/iamartinlong/Moge/server/internal/auth"
	"github.com/iamartinlong/Moge/server/internal/media"
	"github.com/iamartinlong/Moge/server/internal/store"
)

type tokenCtxKey struct{}

type createArticleInput struct {
	AccountID string `json:"account_id,omitempty" jsonschema:"目标公众号 ID；留空使用默认公众号，可用 list_accounts 查看"`
	Title     string `json:"title,omitempty" jsonschema:"文章标题，最多 64 字，留空则为未命名文章"`
	Body      string `json:"body" jsonschema:"Markdown 正文，必填"`
	Summary   string `json:"summary,omitempty" jsonschema:"文章摘要，最多 120 字"`
	Author    string `json:"author,omitempty" jsonschema:"作者名，最多 8 字"`
	Status    string `json:"status,omitempty" jsonschema:"文章状态：draft（草稿）或 published（已发布），默认 draft"`
	PresetID  string `json:"preset_id,omitempty" jsonschema:"可选，已存在的样式方案 ID"`
}

type createArticleOutput struct {
	ID         string `json:"id"`
	Title      string `json:"title"`
	Status     string `json:"status"`
	WordCount  int    `json:"word_count"`
	EditorPath string `json:"editor_path"`
	CreatedAt  string `json:"created_at"`
}

type listArticlesInput struct {
	AccountID string `json:"account_id,omitempty" jsonschema:"目标公众号 ID；留空使用默认公众号"`
	Query     string `json:"query,omitempty" jsonschema:"可选，搜索标题、摘要与正文的关键词"`
	Status    string `json:"status,omitempty" jsonschema:"可选，按状态过滤：draft 或 published"`
	Limit     int    `json:"limit,omitempty" jsonschema:"返回数量，默认 20，最大 100"`
	Offset    int    `json:"offset,omitempty" jsonschema:"分页偏移量，默认 0"`
}

type articleSummary struct {
	ID         string `json:"id"`
	Title      string `json:"title"`
	Summary    string `json:"summary"`
	Author     string `json:"author"`
	Status     string `json:"status"`
	PresetID   string `json:"preset_id"`
	WordCount  int    `json:"word_count"`
	CreatedAt  string `json:"created_at"`
	UpdatedAt  string `json:"updated_at"`
	EditorPath string `json:"editor_path"`
}

type listArticlesOutput struct {
	Total int              `json:"total"`
	Items []articleSummary `json:"items"`
}

type getArticleInput struct {
	AccountID string `json:"account_id,omitempty" jsonschema:"目标公众号 ID；留空使用默认公众号"`
	ID        string `json:"id" jsonschema:"文章 ID"`
}

type getArticleOutput struct {
	articleSummary
	Body string `json:"body"`
}

type listPresetsInput struct{}

type listAccountsInput struct{}

type accountSummary struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Description string `json:"description"`
	Default     bool   `json:"default"`
}

type listAccountsOutput struct {
	Items []accountSummary `json:"items"`
}

type presetSummary struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	BuiltIn   bool   `json:"built_in"`
	UpdatedAt string `json:"updated_at"`
}

type listPresetsOutput struct {
	Items []presetSummary `json:"items"`
}

type listImagesInput struct {
	AccountID string `json:"account_id,omitempty" jsonschema:"目标公众号 ID；留空使用默认公众号"`
	Query     string `json:"query,omitempty" jsonschema:"可选，搜索图片显示名、文件名或关键字；多个关键词用空格分隔"`
	GroupID   string `json:"group_id,omitempty" jsonschema:"可选，按分组 ID 过滤；传 ungrouped 查询未分组图片"`
	Limit     int    `json:"limit,omitempty" jsonschema:"返回数量，默认 20，最大 100"`
	Offset    int    `json:"offset,omitempty" jsonschema:"分页偏移量，默认 0"`
}

type imageItem struct {
	Name        string `json:"name"`
	URL         string `json:"url"`
	DisplayName string `json:"display_name"`
	GroupID     string `json:"group_id"`
	GroupName   string `json:"group_name,omitempty"`
	Keywords    string `json:"keywords"`
	Size        int64  `json:"size"`
	CreatedAt   string `json:"created_at"`
	Markdown    string `json:"markdown"`
}

type listImagesOutput struct {
	Total  int         `json:"total"`
	Limit  int         `json:"limit"`
	Offset int         `json:"offset"`
	Items  []imageItem `json:"items"`
}

type listImageGroupsInput struct {
	AccountID string `json:"account_id,omitempty" jsonschema:"目标公众号 ID；留空使用默认公众号"`
}

type imageGroupSummary struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Count     int    `json:"count"`
	CreatedAt string `json:"created_at"`
}

type listImageGroupsOutput struct {
	Items []imageGroupSummary `json:"items"`
}

type uploadImageInput struct {
	AccountID   string `json:"account_id,omitempty" jsonschema:"目标公众号 ID；留空使用默认公众号"`
	ImageBase64 string `json:"image_base64" jsonschema:"必填，图片的 base64 编码；支持纯 base64 或 data:image/png;base64,... 形式"`
	FileName    string `json:"filename,omitempty" jsonschema:"可选，原始文件名，用作默认显示名（最多 100 字）"`
	DisplayName string `json:"display_name,omitempty" jsonschema:"可选，图片显示名（1-100 字）；留空使用 filename"`
	GroupID     string `json:"group_id,omitempty" jsonschema:"可选，目标图片分组 ID；留空表示未分组"`
	Keywords    string `json:"keywords,omitempty" jsonschema:"可选，图片关键字，最多 200 字"`
}

type createImageGroupInput struct {
	AccountID string `json:"account_id,omitempty" jsonschema:"目标公众号 ID；留空使用默认公众号"`
	Name      string `json:"name" jsonschema:"必填，图片分组名称，1-24 个字符，同公众号内不可重名"`
}

func boolPtr(v bool) *bool { return &v }

func tokenFromContext(ctx context.Context) (auth.Token, bool) {
	t, ok := ctx.Value(tokenCtxKey{}).(auth.Token)
	return t, ok
}

func requireScope(ctx context.Context, scope string) error {
	tok, ok := tokenFromContext(ctx)
	if !ok || !tok.HasScope(scope) {
		return fmt.Errorf("访问令牌缺少所需权限: %s，请在 MCP 接入页面重新创建包含该权限的令牌", scope)
	}
	return nil
}

// resolveStore 解析本次工具调用要操作的公众号：
// 显式传 account_id 时校验令牌授权；留空则优先默认公众号，否则取令牌授权的第一个公众号。
func resolveStore(accounts *account.Service, ctx context.Context, requested string) (*store.Store, account.Account, error) {
	tok, _ := tokenFromContext(ctx)
	requested = strings.TrimSpace(requested)
	if requested != "" {
		if !tok.AllowsAccount(requested) {
			return nil, account.Account{}, fmt.Errorf("访问令牌无权访问公众号 %q", requested)
		}
		acc, err := accounts.GetAccount(requested)
		if err != nil {
			return nil, acc, fmt.Errorf("公众号 %q 不存在", requested)
		}
		st, err := accounts.StoreFor(acc.ID)
		if err != nil {
			return nil, acc, err
		}
		return st, acc, nil
	}
	if defID, err := accounts.DefaultAccountID(); err == nil && tok.AllowsAccount(defID) {
		if acc, err := accounts.GetAccount(defID); err == nil {
			if st, err := accounts.StoreFor(defID); err == nil {
				return st, acc, nil
			}
		}
	}
	items, err := accounts.ListAccounts()
	if err != nil {
		return nil, account.Account{}, err
	}
	for _, acc := range items {
		if !tok.AllowsAccount(acc.ID) {
			continue
		}
		st, err := accounts.StoreFor(acc.ID)
		if err != nil {
			return nil, acc, err
		}
		return st, acc, nil
	}
	return nil, account.Account{}, errors.New("该访问令牌未被授权任何公众号，请在 MCP 接入页面重新创建令牌")
}

func summarize(m store.Meta) articleSummary {
	return articleSummary{
		ID:         m.ID,
		Title:      m.Title,
		Summary:    m.Summary,
		Author:     m.Author,
		Status:     m.Status,
		PresetID:   m.PresetID,
		WordCount:  m.WordCount,
		CreatedAt:  m.CreatedAt,
		UpdatedAt:  m.UpdatedAt,
		EditorPath: "/design/" + m.ID,
	}
}

func imageMarkdown(displayName, url string) string {
	alt := strings.TrimSpace(displayName)
	if alt == "" {
		alt = "图片"
	}
	alt = strings.NewReplacer(`\`, `\\`, `[`, `\[`, `]`, `\]`).Replace(alt)
	return "![" + alt + "](" + url + ")"
}

func summarizeImage(it media.Item, groupName string) imageItem {
	return imageItem{
		Name:        it.Name,
		URL:         it.URL,
		DisplayName: it.DisplayName,
		GroupID:     it.GroupID,
		GroupName:   groupName,
		Keywords:    it.Keywords,
		Size:        it.Size,
		CreatedAt:   it.CreatedAt,
		Markdown:    imageMarkdown(it.DisplayName, it.URL),
	}
}

func decodeImageBase64(raw string) ([]byte, error) {
	s := strings.TrimSpace(raw)
	if s == "" {
		return nil, errors.New("image_base64 不能为空：请提供图片的 base64 编码")
	}
	if strings.HasPrefix(strings.ToLower(s), "data:") {
		idx := strings.Index(s, ",")
		if idx < 0 {
			return nil, errors.New("image_base64 的 data URL 格式不正确")
		}
		header := strings.ToLower(s[:idx])
		if !strings.Contains(header, ";base64") {
			return nil, errors.New("image_base64 的 data URL 必须使用 base64 编码")
		}
		s = s[idx+1:]
	}
	s = strings.Map(func(r rune) rune {
		if unicode.IsSpace(r) {
			return -1
		}
		return r
	}, s)
	if s == "" {
		return nil, errors.New("image_base64 不能为空：请提供图片的 base64 编码")
	}
	if len(s) > base64.StdEncoding.EncodedLen(media.MaxImageBytes)+4 {
		return nil, media.ErrImageTooLarge
	}
	data, err := base64.StdEncoding.DecodeString(s)
	if err != nil {
		data, err = base64.RawStdEncoding.DecodeString(s)
	}
	if err != nil {
		return nil, errors.New("image_base64 不是合法的 base64 编码")
	}
	if len(data) > media.MaxImageBytes {
		return nil, media.ErrImageTooLarge
	}
	return data, nil
}

func requireToken(authSvc *auth.Service, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := r.Header.Get("Authorization")
		parts := strings.SplitN(h, " ", 2)
		if len(parts) != 2 || !strings.EqualFold(parts[0], "bearer") {
			writeAuthErr(w, http.StatusUnauthorized, "缺少访问令牌（Authorization: Bearer mg_pat_...）")
			return
		}
		tok, err := authSvc.VerifyAccessToken(strings.TrimSpace(parts[1]))
		if err != nil {
			msg := "访问令牌无效"
			if errors.Is(err, auth.ErrTokenExpired) {
				msg = "访问令牌已过期"
			}
			w.Header().Set("WWW-Authenticate", `Bearer realm="moge", error="invalid_token"`)
			writeAuthErr(w, http.StatusUnauthorized, msg)
			return
		}
		ctx := context.WithValue(r.Context(), tokenCtxKey{}, tok)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func writeAuthErr(w http.ResponseWriter, code int, msg string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(map[string]any{"error": msg})
}

// New 返回挂载到 /mcp 的处理器：无状态 Streamable HTTP + JSON 响应，
// 由官方 Go SDK 负责协议版本协商、2026-07-28 的请求头校验与工具 schema。
func New(accounts *account.Service, authSvc *auth.Service, version string) http.Handler {
	server := mcp.NewServer(&mcp.Implementation{
		Name:    "moge",
		Version: version,
	}, nil)

	mcp.AddTool(server, &mcp.Tool{
		Name:        "create_article",
		Title:       "创建文章",
		Description: "在墨格 MOGE 中创建一篇微信公众号排版文章。正文使用 Markdown，保存后返回文章 ID、字数和排版编辑链接。需要 article:write 权限。",
		Annotations: &mcp.ToolAnnotations{
			Title:           "创建文章",
			ReadOnlyHint:    false,
			DestructiveHint: boolPtr(false),
			IdempotentHint:  false,
			OpenWorldHint:   boolPtr(false),
		},
	}, func(ctx context.Context, req *mcp.CallToolRequest, in createArticleInput) (*mcp.CallToolResult, createArticleOutput, error) {
		var out createArticleOutput
		if err := requireScope(ctx, auth.ScopeArticleWrite); err != nil {
			return nil, out, err
		}
		if strings.TrimSpace(in.Body) == "" {
			return nil, out, errors.New("body 不能为空：请提供 Markdown 正文")
		}
		st, acc, err := resolveStore(accounts, ctx, in.AccountID)
		if err != nil {
			return nil, out, err
		}
		status := strings.TrimSpace(in.Status)
		if status == "" {
			status = "draft"
		}
		if status != "draft" && status != "published" {
			return nil, out, fmt.Errorf("status 只能是 draft 或 published，收到 %q", in.Status)
		}
		if in.PresetID != "" {
			if _, err := accounts.GetPreset(in.PresetID); err != nil {
				return nil, out, fmt.Errorf("preset_id %q 不存在", in.PresetID)
			}
		}
		saved, err := st.Save(store.Detail{
			Meta: store.Meta{
				ID:       store.NewID(),
				Title:    in.Title,
				Summary:  in.Summary,
				Author:   in.Author,
				Status:   status,
				PresetID: in.PresetID,
				Style:    map[string]any{},
			},
			Body: in.Body,
		})
		if err != nil {
			return nil, out, fmt.Errorf("保存文章失败: %w", err)
		}
		out = createArticleOutput{
			ID:         saved.ID,
			Title:      saved.Title,
			Status:     saved.Status,
			WordCount:  saved.WordCount,
			EditorPath: "/design/" + saved.ID,
			CreatedAt:  saved.CreatedAt,
		}
		res := &mcp.CallToolResult{
			Content: []mcp.Content{&mcp.TextContent{
				Text: fmt.Sprintf("已在公众号「%s」创建文章《%s》（ID: %s），可在 %s 打开排版。", acc.Name, saved.Title, saved.ID, out.EditorPath),
			}},
		}
		return res, out, nil
	})

	mcp.AddTool(server, &mcp.Tool{
		Name:        "list_articles",
		Title:       "查询文章列表",
		Description: "按关键词与状态分页查询墨格 MOGE 中的文章列表，返回标题、作者、状态、字数和更新时间。需要 article:read 权限。",
		Annotations: &mcp.ToolAnnotations{
			Title:           "查询文章列表",
			ReadOnlyHint:    true,
			DestructiveHint: boolPtr(false),
			IdempotentHint:  true,
			OpenWorldHint:   boolPtr(false),
		},
	}, func(ctx context.Context, req *mcp.CallToolRequest, in listArticlesInput) (*mcp.CallToolResult, listArticlesOutput, error) {
		var out listArticlesOutput
		if err := requireScope(ctx, auth.ScopeArticleRead); err != nil {
			return nil, out, err
		}
		st, _, err := resolveStore(accounts, ctx, in.AccountID)
		if err != nil {
			return nil, out, err
		}
		limit := in.Limit
		if limit <= 0 {
			limit = 20
		}
		if limit > 100 {
			limit = 100
		}
		if in.Offset < 0 {
			in.Offset = 0
		}
		items, total, err := st.ListFiltered(strings.TrimSpace(in.Query), strings.TrimSpace(in.Status), "", limit, in.Offset)
		if err != nil {
			return nil, out, fmt.Errorf("查询文章失败: %w", err)
		}
		out.Total = total
		out.Items = make([]articleSummary, 0, len(items))
		for _, m := range items {
			out.Items = append(out.Items, summarize(m))
		}
		return &mcp.CallToolResult{
			Content: []mcp.Content{&mcp.TextContent{Text: fmt.Sprintf("共 %d 篇文章，本次返回 %d 篇。", total, len(out.Items))}},
		}, out, nil
	})

	mcp.AddTool(server, &mcp.Tool{
		Name:        "get_article",
		Title:       "读取文章详情",
		Description: "按文章 ID 读取墨格 MOGE 中某篇文章的完整元信息与 Markdown 正文。需要 article:read 权限。",
		Annotations: &mcp.ToolAnnotations{
			Title:           "读取文章详情",
			ReadOnlyHint:    true,
			DestructiveHint: boolPtr(false),
			IdempotentHint:  true,
			OpenWorldHint:   boolPtr(false),
		},
	}, func(ctx context.Context, req *mcp.CallToolRequest, in getArticleInput) (*mcp.CallToolResult, getArticleOutput, error) {
		var out getArticleOutput
		if err := requireScope(ctx, auth.ScopeArticleRead); err != nil {
			return nil, out, err
		}
		if strings.TrimSpace(in.ID) == "" {
			return nil, out, errors.New("id 不能为空")
		}
		st, _, err := resolveStore(accounts, ctx, in.AccountID)
		if err != nil {
			return nil, out, err
		}
		d, err := st.Get(strings.TrimSpace(in.ID))
		if err != nil {
			if errors.Is(err, store.ErrNotFound) {
				return nil, out, fmt.Errorf("文章 %q 不存在", in.ID)
			}
			return nil, out, fmt.Errorf("读取文章失败: %w", err)
		}
		out = getArticleOutput{articleSummary: summarize(d.Meta), Body: d.Body}
		return &mcp.CallToolResult{
			Content: []mcp.Content{&mcp.TextContent{Text: fmt.Sprintf("文章《%s》（ID: %s）正文长度 %d 字。", d.Title, d.ID, d.WordCount)}},
		}, out, nil
	})

	mcp.AddTool(server, &mcp.Tool{
		Name:        "list_presets",
		Title:       "查询样式方案",
		Description: "列出墨格 MOGE 中可用的公众号排版样式方案，可用于创建文章时指定 preset_id。需要 article:read 权限。",
		Annotations: &mcp.ToolAnnotations{
			Title:           "查询样式方案",
			ReadOnlyHint:    true,
			DestructiveHint: boolPtr(false),
			IdempotentHint:  true,
			OpenWorldHint:   boolPtr(false),
		},
	}, func(ctx context.Context, req *mcp.CallToolRequest, in listPresetsInput) (*mcp.CallToolResult, listPresetsOutput, error) {
		var out listPresetsOutput
		if err := requireScope(ctx, auth.ScopeArticleRead); err != nil {
			return nil, out, err
		}
		presets, err := accounts.ListPresets()
		if err != nil {
			return nil, out, fmt.Errorf("查询样式方案失败: %w", err)
		}
		out.Items = make([]presetSummary, 0, len(presets))
		for _, p := range presets {
			out.Items = append(out.Items, presetSummary{
				ID:        p.ID,
				Name:      p.Name,
				BuiltIn:   p.BuiltIn,
				UpdatedAt: p.UpdatedAt,
			})
		}
		return &mcp.CallToolResult{
			Content: []mcp.Content{&mcp.TextContent{Text: fmt.Sprintf("共 %d 个样式方案。", len(out.Items))}},
		}, out, nil
	})

	mcp.AddTool(server, &mcp.Tool{
		Name:        "list_accounts",
		Title:       "查询公众号列表",
		Description: "列出当前访问令牌被授权操作的公众号（ID、名称、简介与是否默认），用于在其他工具中指定 account_id。需要 article:read 权限。",
		Annotations: &mcp.ToolAnnotations{
			Title:           "查询公众号列表",
			ReadOnlyHint:    true,
			DestructiveHint: boolPtr(false),
			IdempotentHint:  true,
			OpenWorldHint:   boolPtr(false),
		},
	}, func(ctx context.Context, req *mcp.CallToolRequest, in listAccountsInput) (*mcp.CallToolResult, listAccountsOutput, error) {
		var out listAccountsOutput
		if err := requireScope(ctx, auth.ScopeArticleRead); err != nil {
			return nil, out, err
		}
		tok, _ := tokenFromContext(ctx)
		defID, _ := accounts.DefaultAccountID()
		items, err := accounts.ListAccounts()
		if err != nil {
			return nil, out, fmt.Errorf("查询公众号失败: %w", err)
		}
		out.Items = make([]accountSummary, 0, len(items))
		for _, acc := range items {
			if !tok.AllowsAccount(acc.ID) {
				continue
			}
			out.Items = append(out.Items, accountSummary{
				ID:          acc.ID,
				Name:        acc.Name,
				Description: acc.Description,
				Default:     acc.ID == defID,
			})
		}
		return &mcp.CallToolResult{
			Content: []mcp.Content{&mcp.TextContent{Text: fmt.Sprintf("共 %d 个可操作公众号。", len(out.Items))}},
		}, out, nil
	})

	mcp.AddTool(server, &mcp.Tool{
		Name:        "create_image_group",
		Title:       "创建图片分组",
		Description: "在指定公众号的图片库中创建图片分组，返回分组 ID 与名称。令牌具有图片上传权限（image:write）即可创建分组，无需额外权限。",
		Annotations: &mcp.ToolAnnotations{
			Title:           "创建图片分组",
			ReadOnlyHint:    false,
			DestructiveHint: boolPtr(false),
			IdempotentHint:  false,
			OpenWorldHint:   boolPtr(false),
		},
	}, func(ctx context.Context, req *mcp.CallToolRequest, in createImageGroupInput) (*mcp.CallToolResult, imageGroupSummary, error) {
		var out imageGroupSummary
		if err := requireScope(ctx, auth.ScopeImageWrite); err != nil {
			return nil, out, err
		}
		st, acc, err := resolveStore(accounts, ctx, in.AccountID)
		if err != nil {
			return nil, out, err
		}
		group, err := media.CreateGroup(st, in.Name)
		if err != nil {
			return nil, out, err
		}
		out = imageGroupSummary{ID: group.ID, Name: group.Name, Count: 0, CreatedAt: group.CreatedAt}
		return &mcp.CallToolResult{
			Content: []mcp.Content{&mcp.TextContent{Text: fmt.Sprintf("已在公众号「%s」创建图片分组「%s」（ID: %s）。", acc.Name, group.Name, group.ID)}},
		}, out, nil
	})

	mcp.AddTool(server, &mcp.Tool{
		Name:        "list_images",
		Title:       "查询图片库",
		Description: "分页查询指定公众号的图片库，返回图片元数据与可直接写入 Markdown 正文的图片语法。可按名称/文件名/关键字搜索，或按分组过滤。需要 image:read 权限。",
		Annotations: &mcp.ToolAnnotations{
			Title:           "查询图片库",
			ReadOnlyHint:    true,
			DestructiveHint: boolPtr(false),
			IdempotentHint:  true,
			OpenWorldHint:   boolPtr(false),
		},
	}, func(ctx context.Context, req *mcp.CallToolRequest, in listImagesInput) (*mcp.CallToolResult, listImagesOutput, error) {
		var out listImagesOutput
		if err := requireScope(ctx, auth.ScopeImageRead); err != nil {
			return nil, out, err
		}
		st, acc, err := resolveStore(accounts, ctx, in.AccountID)
		if err != nil {
			return nil, out, err
		}
		limit := in.Limit
		if limit <= 0 {
			limit = 20
		}
		if limit > 100 {
			limit = 100
		}
		offset := in.Offset
		if offset < 0 {
			offset = 0
		}
		items, err := media.List(st, acc.ID, in.Query, in.GroupID)
		if err != nil {
			return nil, out, fmt.Errorf("查询图片库失败: %w", err)
		}
		groups, err := media.ListGroups(st)
		if err != nil {
			return nil, out, fmt.Errorf("查询图片分组失败: %w", err)
		}
		groupNames := make(map[string]string, len(groups))
		for _, g := range groups {
			groupNames[g.ID] = g.Name
		}
		total := len(items)
		start := offset
		if start > total {
			start = total
		}
		end := start + limit
		if end > total {
			end = total
		}
		out = listImagesOutput{Total: total, Limit: limit, Offset: offset, Items: make([]imageItem, 0, end-start)}
		for _, it := range items[start:end] {
			out.Items = append(out.Items, summarizeImage(it, groupNames[it.GroupID]))
		}
		return &mcp.CallToolResult{
			Content: []mcp.Content{&mcp.TextContent{Text: fmt.Sprintf("共 %d 张图片，本次返回 %d 张。", total, len(out.Items))}},
		}, out, nil
	})

	mcp.AddTool(server, &mcp.Tool{
		Name:        "list_image_groups",
		Title:       "查询图片分组",
		Description: "列出指定公众号图片库的分组（ID、名称、图片数量），可在 upload_image 或 list_images 中作为 group_id 使用。需要 image:read 权限。",
		Annotations: &mcp.ToolAnnotations{
			Title:           "查询图片分组",
			ReadOnlyHint:    true,
			DestructiveHint: boolPtr(false),
			IdempotentHint:  true,
			OpenWorldHint:   boolPtr(false),
		},
	}, func(ctx context.Context, req *mcp.CallToolRequest, in listImageGroupsInput) (*mcp.CallToolResult, listImageGroupsOutput, error) {
		var out listImageGroupsOutput
		if err := requireScope(ctx, auth.ScopeImageRead); err != nil {
			return nil, out, err
		}
		st, _, err := resolveStore(accounts, ctx, in.AccountID)
		if err != nil {
			return nil, out, err
		}
		groups, err := media.ListGroups(st)
		if err != nil {
			return nil, out, fmt.Errorf("查询图片分组失败: %w", err)
		}
		out.Items = make([]imageGroupSummary, 0, len(groups))
		for _, g := range groups {
			out.Items = append(out.Items, imageGroupSummary{ID: g.ID, Name: g.Name, Count: g.Count, CreatedAt: g.CreatedAt})
		}
		return &mcp.CallToolResult{
			Content: []mcp.Content{&mcp.TextContent{Text: fmt.Sprintf("共 %d 个图片分组。", len(out.Items))}},
		}, out, nil
	})

	mcp.AddTool(server, &mcp.Tool{
		Name:        "upload_image",
		Title:       "上传图片到图片库",
		Description: "上传一张图片（PNG/JPG/GIF/WEBP，≤10MB，base64 传入）到指定公众号的图片库，返回图片 URL 与可直接插入 Markdown 正文的图片语法。需要 image:write 权限。",
		Annotations: &mcp.ToolAnnotations{
			Title:           "上传图片到图片库",
			ReadOnlyHint:    false,
			DestructiveHint: boolPtr(false),
			IdempotentHint:  false,
			OpenWorldHint:   boolPtr(false),
		},
	}, func(ctx context.Context, req *mcp.CallToolRequest, in uploadImageInput) (*mcp.CallToolResult, imageItem, error) {
		var out imageItem
		if err := requireScope(ctx, auth.ScopeImageWrite); err != nil {
			return nil, out, err
		}
		st, acc, err := resolveStore(accounts, ctx, in.AccountID)
		if err != nil {
			return nil, out, err
		}
		displayName := strings.TrimSpace(in.DisplayName)
		if displayName != "" {
			clean, ok := media.ValidDisplayName(displayName)
			if !ok {
				return nil, out, media.ErrInvalidDisplayName
			}
			displayName = clean
		}
		fileName := strings.TrimSpace(in.FileName)
		if displayName == "" && fileName != "" {
			clean, ok := media.ValidDisplayName(fileName)
			if ok {
				displayName = clean
			} else {
				return nil, out, errors.New("filename 最多 100 字")
			}
		}
		if displayName == "" {
			displayName = "上传图片"
		}
		keywords, ok := media.ValidKeywords(in.Keywords)
		if !ok {
			return nil, out, media.ErrInvalidKeywords
		}
		data, err := decodeImageBase64(in.ImageBase64)
		if err != nil {
			return nil, out, err
		}
		saved, err := media.Save(st, acc.ID, data, media.UploadInput{
			FileName:    fileName,
			DisplayName: displayName,
			GroupID:     in.GroupID,
			Keywords:    keywords,
		})
		if err != nil {
			return nil, out, err
		}
		groupName := ""
		if saved.GroupID != "" {
			if g, gerr := st.GetUploadGroup(saved.GroupID); gerr == nil {
				groupName = g.Name
			}
		}
		out = summarizeImage(saved, groupName)
		return &mcp.CallToolResult{
			Content: []mcp.Content{&mcp.TextContent{Text: fmt.Sprintf("已上传图片「%s」到公众号「%s」，Markdown: %s", out.DisplayName, acc.Name, out.Markdown)}},
		}, out, nil
	})

	handler := mcp.NewStreamableHTTPHandler(func(r *http.Request) *mcp.Server {
		return server
	}, &mcp.StreamableHTTPOptions{
		// 单进程本地工具不需要会话粘滞；无状态模式也是 2026-07-28 规范要求的 HTTP 形态。
		Stateless:    true,
		JSONResponse: true,
	})
	return requireToken(authSvc, handler)
}
