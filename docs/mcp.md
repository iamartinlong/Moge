# MCP 服务设计

## 1. 概述

墨格在同一个 Go 进程中挂载 `/mcp`，采用官方 MCP Go SDK 的 **Streamable HTTP** 无状态模式（`Stateless: true`、`JSONResponse: true`），兼容 MCP 客户端通过 Bearer Token 调用。

- 浏览器用户认证：JWT + HttpOnly Cookie
- MCP 客户端认证：独立访问令牌 `Authorization: Bearer mg_pat_...`
- 两种凭据边界隔离，避免把登录态长期交给 AI 客户端

Web 端「MCP 接入」页面按 **访问令牌 / MCP 接入 / Skills** 三个标签分栏：

- **访问令牌**：创建、查看、吊销 MCP 独立令牌
- **MCP 接入**：服务地址、客户端配置示例与可用工具清单
- **Skills**：内置 Agent Skill（`moge-wechat-publisher`）的说明、复制/下载与 Skill 文件地址

内置 Skill 源文件位于 `web/public/skills/moge-wechat-publisher/SKILL.md`，可通过 `/skills/moge-wechat-publisher/SKILL.md` 访问；它告诉 Agent 如何确认公众号、查询/上传图片并通过 `create_article` 创建带配图文章。

## 2. 访问令牌

### 2.1 生成与存储

- 格式：`mg_pat_` + 32 字节随机数的 base64url（无填充）
- 数据库仅保存 SHA-256 哈希与展示前缀（`mg_pat_` + 6 位）
- 明文只在创建接口响应中返回一次

### 2.2 权限范围（scopes）

| scope | 说明 |
| --- | --- |
| `article:write` | 创建文章（`create_article`） |
| `article:read` | 查询公众号/文章/样式方案（`list_accounts`、`list_articles`、`get_article`、`list_presets`） |
| `image:read` | 查询图片库与分组（`list_images`、`list_image_groups`） |
| `image:write` | 上传图片与创建图片分组（`upload_image`、`create_image_group`）；拥有上传权限即默认拥有创建分组权限 |

省略 scope 时默认 `["article:write"]`（保持最小权限与向后兼容）。需要让 AI 在创建文章时配图，请为令牌勾选 `article:read`、`article:write`、`image:read`、`image:write`；升级前创建的旧令牌需要重新创建才能获得图片权限。

### 2.3 公众号授权（account_ids）

- `["*"]`：授权全部公众号（包括以后新建的）
- 明确列表：仅允许指定账号；创建时后端校验账号存在
- 省略或空列表：最小权限默认 `["default"]`
- 账号被归档删除时，自动从所有令牌的授权列表移除；只授权该账号的令牌会被吊销
- 令牌校验时 `AllowsAccount` 对空列表返回 `false`（防御性默认拒绝）

### 2.4 生命周期

- 可选过期时间（0 = 永不过期；1-3650 天）
- `last_used_at` 在验证时更新，但同一令牌最多每分钟落库一次，降低 SQLite 写放大
- 可在「MCP 接入」页面创建、查看和吊销

## 3. 客户端配置示例

```json
{
  "mcpServers": {
    "moge": {
      "url": "http://127.0.0.1:8199/mcp",
      "headers": {
        "Authorization": "Bearer mg_pat_你的访问令牌"
      }
    }
  }
}
```

## 4. 工具定义

### 4.1 `list_accounts`（`article:read`）

列出当前令牌被授权操作的公众号。

输入：无

输出（structuredContent）：

```json
{
  "items": [
    { "id": "default", "name": "我的公众号", "description": "", "default": true },
    { "id": "20261228-abcd1234", "name": "有颜设计", "description": "设计类内容", "default": false }
  ]
}
```

### 4.2 `create_article`（`article:write`）

在指定公众号创建草稿或已发布文章。

| 参数 | 必填 | 说明 |
| --- | --- | --- |
| `account_id` | 否 | 目标公众号 ID；留空使用令牌可用的默认公众号 |
| `title` | 否 | 标题，最多 64 字，留空保存为「未命名文章」 |
| `body` | 是 | Markdown 正文，非空 |
| `summary` | 否 | 摘要，最多 120 字 |
| `author` | 否 | 作者，最多 8 字 |
| `status` | 否 | `draft`（默认）或 `published` |
| `preset_id` | 否 | 必须存在于全局样式方案 |

输出：`id,title,status,word_count,editor_path,created_at`

### 4.3 `list_articles`（`article:read`）

| 参数 | 必填 | 说明 |
| --- | --- | --- |
| `account_id` | 否 | 目标公众号 ID |
| `query` | 否 | 搜索标题/摘要/正文（与 Web 搜索规则一致：≥3 字 FTS，1-2 字 LIKE 含正文） |
| `status` | 否 | `draft` 或 `published` |
| `limit` | 否 | 默认 20，最大 100 |
| `offset` | 否 | 默认 0 |

输出：`{total, items: articleSummary[]}`。

### 4.4 `get_article`（`article:read`）

| 参数 | 必填 | 说明 |
| --- | --- | --- |
| `account_id` | 否 | 目标公众号 ID |
| `id` | 是 | 文章 ID |

输出：文章摘要字段 + `body`。

### 4.5 `list_presets`（`article:read`）

列出全局样式方案（所有公众号共享）。

输入：无

输出：`{items: [{id,name,built_in,updated_at}]}`

### 4.6 `list_images`（`image:read`）

分页查询指定公众号的图片库，返回图片元数据与可直接写入 Markdown 的图片语法。

| 参数 | 必填 | 说明 |
| --- | --- | --- |
| `account_id` | 否 | 目标公众号 ID；留空使用令牌可用的默认公众号 |
| `query` | 否 | 搜索显示名、文件名或关键字；多个关键词用空格分隔，需全部匹配 |
| `group_id` | 否 | 按分组 ID 过滤；传 `ungrouped` 查询未分组图片 |
| `limit` | 否 | 默认 20，最大 100 |
| `offset` | 否 | 默认 0 |

输出：
```json
{
  "total": 1,
  "limit": 20,
  "offset": 0,
  "items": [
    {
      "name": "20261229-xxxx.png",
      "url": "/uploads/<account_id>/20261229-xxxx.png",
      "display_name": "春日封面",
      "group_id": "group-id",
      "group_name": "封面",
      "keywords": "春日, 封面",
      "size": 35124,
      "created_at": "2026-12-29T...",
      "markdown": "![春日封面](/uploads/<account_id>/20261229-xxxx.png)"
    }
  ]
}
```

### 4.7 `list_image_groups`（`image:read`）

列出指定公众号的图片分组及数量。

输入：`{account_id?: string}`

输出：`{items: [{id,name,count,created_at}]}`

### 4.8 `upload_image`（`image:write`）

上传图片到指定公众号图片库，返回图片信息与 Markdown 图片语法。

| 参数 | 必填 | 说明 |
| --- | --- | --- |
| `account_id` | 否 | 目标公众号 ID |
| `image_base64` | 是 | 图片 base64；支持纯 base64 或 `data:image/png;base64,...` 形式 |
| `filename` | 否 | 原始文件名，用作默认显示名（最多 100 字） |
| `display_name` | 否 | 图片显示名（1-100 字）；留空使用 `filename`，都未填时为「上传图片」 |
| `group_id` | 否 | 目标图片分组 ID；留空为未分组 |
| `keywords` | 否 | 图片关键字，最多 200 字 |

限制：PNG / JPG / GIF / WEBP（按文件内容检测，拒绝 SVG 等非图片），解码后 ≤10MB，单次上传一张。输出与 `list_images` 的 item 相同（含 `url` 与 `markdown`）。

### 4.9 `create_image_group`（`image:write`）

在指定公众号的图片库中创建图片分组。无需额外 scope：令牌拥有图片上传权限 `image:write` 即可调用。

| 参数 | 必填 | 说明 |
| --- | --- | --- |
| `account_id` | 否 | 目标公众号 ID |
| `name` | 是 | 分组名称，1-24 个字符，同一公众号内不可重名 |

输出：`{id,name,count,created_at}`（新建分组 `count` 为 0）。

推荐配图工作流：

1. `list_accounts` 确认 `account_id`
2. `list_image_groups` / `list_images` 查找已有图片与分组；需要新分类时用 `create_image_group` 创建
3. `upload_image` 上传新图片，获取 `markdown`
4. 把 `markdown` 插入 `create_article` 的 `body`
5. 在排版工作台预览并复制到公众号（本机图片会自动内嵌）

## 5. 目标公众号解析规则（`resolveStore`）

1. 显式传入 `account_id`：
   - 先检查 `token.AllowsAccount(account_id)`；越权返回工具错误
   - 再检查账号存在，打开对应 Store
2. 未传 `account_id`：
   - 若令牌允许默认公众号（`default` 或 `*`），使用默认公众号
   - 否则遍历账号列表，取第一个令牌被授权的公众号
   - 都没有则报错：令牌未被授权任何公众号

## 6. 错误处理

- 缺少/无效/过期令牌：HTTP 401，`WWW-Authenticate: Bearer realm="moge", error="invalid_token"`
- 缺少 scope / 账号越权 / 公众号不存在 / 参数不合法：作为工具错误返回（`isError`），让模型能理解并纠正
- 请求体上限 20MB（`http.MaxBytesReader`）；`upload_image` 解码后图片 ≤10MB
- MCP 路由同样经过全局 `originGuard`（跨站浏览器请求被拒；本机/服务端客户端无 Origin 头放行）

## 7. 安全注意事项

- 令牌等同敏感凭据，应只在可信设备配置；公网使用必须配合 HTTPS 反向代理
- 令牌创建页面会列出已有令牌的名称、前缀、权限、授权公众号、过期/最近使用，但不回显明文
- MCP 写入的文章进入对应公众号文章库，排版工作台预览时会经过 DOMPurify 净化，避免 AI 写入 HTML 造成 XSS
- MCP 图片上传只接受 base64 传入，不接受服务端本地路径或远程 URL（避免本地文件读取与 SSRF）；图片按文件内容检测类型并限制 10MB，拒绝 SVG
- 图片库按公众号隔离；`list_images` / `list_image_groups` / `upload_image` 均受令牌 `account_ids` 约束
