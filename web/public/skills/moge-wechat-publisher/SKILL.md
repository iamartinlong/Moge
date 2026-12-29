---
name: moge-wechat-publisher
description: 在墨格 MOGE 中创建适合微信公众号排版的文章，支持查询公众号、文章、样式方案和图片库，上传配图并插入 Markdown 正文。当用户要求写公众号文章、排版文章、给文章配图或通过 MOGE MCP 发布内容时使用。
---

# 墨格 MOGE 公众号文章创作

墨格 MOGE 是一个本地优先的微信公众号文章编辑、排版与素材管理工具。你通过已配置的 MOGE MCP 服务操作它：查询公众号与样式方案、浏览或上传图片库素材，并创建 Markdown 文章供用户在排版工作台继续编辑和复制到公众号。

## 前置条件

- 用户的 MCP 客户端已配置 MOGE MCP 服务地址（由用户或客户端配置提供，常见为 `http://127.0.0.1:8199/mcp`，开发环境为 `http://localhost:5174/mcp`）。
- 访问令牌需要以下权限：
  - 文章：`article:read`、`article:write`
  - 图片库：`image:read`、`image:write`
- 不要在回复、文章正文或日志中输出访问令牌。

## 可用 MCP 工具

| 工具 | 权限 | 用途 |
| --- | --- | --- |
| `list_accounts` | `article:read` | 列出令牌可操作的公众号，确认 `account_id` |
| `list_presets` | `article:read` | 列出全局样式方案，选择 `preset_id` |
| `list_articles` | `article:read` | 按关键词/状态分页查询已有文章 |
| `get_article` | `article:read` | 读取文章完整元信息与 Markdown 正文 |
| `list_image_groups` | `image:read` | 列出图片分组与数量，获取 `group_id` |
| `create_image_group` | `image:write` | 创建图片分组（1-24 字，不可重名）；拥有图片上传权限即可调用 |
| `list_images` | `image:read` | 按名称/文件名/关键字/分组查询图片，返回 `url` 和 `markdown` |
| `upload_image` | `image:write` | 上传一张 base64 图片到图片库，返回 `url` 和 `markdown` |
| `create_article` | `article:write` | 创建文章（默认草稿），返回文章 ID 与排版链接 |

## 标准工作流

1. **确认目标公众号**
   - 调用 `list_accounts`。
   - 若用户明确指定公众号，匹配名称/ID；若只有一个可用公众号可直接使用。
   - 若存在多个公众号且用户未指定，先询问用户，不要猜测。

2. **了解可用样式**
   - 需要指定排版样式时调用 `list_presets`，只能使用返回列表中真实存在的 `preset_id`。
   - 用户未指定样式时可省略 `preset_id`，使用默认样式。

3. **查找或准备配图**
   - 先调用 `list_image_groups` 和 `list_images` 查看已有素材。
   - 用户要求使用已有图片时，直接使用返回的 `markdown` 字段。
   - 如果没有合适的分组且用户需要归类，可调用 `create_image_group`（`name` 1-24 字，不可与本公众号已有分组重名）；令牌拥有 `image:write` 即可创建，无需额外权限。
   - 需要上传新图片时调用 `upload_image`：
     - `image_base64`：图片的 base64 编码，支持纯 base64 或 `data:image/png;base64,...` 形式。
     - 支持 PNG / JPG / GIF / WEBP，单张不超过 10MB，单次上传一张。
     - 如果 Agent 运行在用户本机并拥有文件读取能力，可以读取用户指定的本地图片文件并转为 base64；否则请用户提供 base64，或改用已有图片。
     - 可填写 `filename`（默认显示名）、`display_name`、`group_id`（需来自 `list_image_groups`）、`keywords`。
     - 使用返回的 `markdown` 字段插入正文，不要自己拼造 URL。
   - 无法上传图片时，不要声称图片已上传；可改用已有图片或在回复中说明失败原因。

4. **撰写文章正文**
   - 需要卡片、边框、时间轴、自定义标题等墨格编辑器组件排版时，先读取组件规范 `/llms.txt`（例如 `http://127.0.0.1:8199/llms.txt`，开发环境 `http://localhost:5174/llms.txt`）。文件列出了全部 49 个组件的 Key、语法与完整示例；按示例使用 Markdown 围栏代码块（如 ` ```Card01 `）书写，不要编造组件 Key 或字段顺序。
   - 用 Markdown 写作，适合微信公众号阅读：
     - 标题、短段落、小标题、列表、引用、图片；段落尽量简短。
     - 图片独占一行，使用 `![图片说明](/uploads/<account_id>/<name>)` 形式，不要包在代码块里。
     - 不要写入 `<script>`、`<iframe>`、表单等不安全 HTML。
     - 不要编造数据、引用或事实；不确定的内容先向用户说明或询问。
   - 图片说明（alt）使用图片的 `display_name` 或更贴切的中文说明。
   - 正文应包含用户要求的核心内容，不要只输出占位符或模板。

5. **创建文章**
   - 调用 `create_article`：
     - `account_id`：已确认的目标公众号 ID（省略时服务端按令牌默认规则选择）。
     - `title`：不超过 64 字。
     - `summary`：可选，不超过 120 字。
     - `author`：可选，不超过 8 字。
     - `body`：完整 Markdown 正文（包含图片 Markdown）。
     - `status`：默认使用 `draft`；只有用户明确要求发布时才传 `published`。
     - `preset_id`：可选，必须来自 `list_presets`。
   - 创建成功后，可调用 `get_article` 回查标题、正文与图片链接是否完整。

6. **向用户汇报结果**
   - 返回：文章标题、文章 ID、所属公众号、状态（草稿/已发布）、配图数量、排版链接 `/design/<文章ID>`。
   - 提醒用户可在排版工作台预览并复制到公众号后台；不要把未确认的内容说成已经发布到微信。

## 参数与错误处理

- `account_id` 省略时按令牌规则使用默认公众号；不要访问令牌 `list_accounts` 未返回的公众号。
- `list_images` 的 `query` 支持空格分隔多个关键词（需同时匹配显示名/文件名/关键字）；`group_id` 传 `ungrouped` 查询未分组。
- `upload_image` 参数或权限错误会作为工具错误返回；根据错误信息修正后重试，不要反复盲目重试同一请求。
- 常见拒绝原因：非图片、SVG、超过 10MB、非法 base64、分组不存在/重名/名称超长、缺少 `image:write`、公众号越权。
- 缺少权限时，提示用户到「MCP 接入 → 访问令牌」重新创建包含所需权限的令牌。
- 本文件可通过 MCP 接入页面中的「编辑器组件」标签或左侧菜单「编辑器组件」在线查看、复制或下载。`llms.txt` 的具体组件列表以应用实际提供为准，使用前先读取再书写。
- 本版本没有删除或更新文章/图片的 MCP 工具；不要假设可以覆盖已有文章，需要修改时请用户在排版工作台操作。

## 安全与边界

- 永不输出完整访问令牌。
- 只操作用户授权范围内的公众号和图片。
- 图片内容来自用户提供的文件/已有素材；不要凭空生成 base64 数据冒充文件。
- 默认创建草稿，不擅自将文章标记为已发布。
- 不编造发布结果；只报告 MCP 工具实际返回的文章 ID、链接和状态。
