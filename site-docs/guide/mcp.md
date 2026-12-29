# MCP 接入

墨格 MOGE 提供 MCP（Model Context Protocol）服务，让支持 Streamable HTTP 的 AI 客户端可以直接创建和查询文章，并支持查询、上传图片库素材用于文章配图。MCP 使用独立访问令牌鉴权，不使用浏览器登录状态。

页面顶部按 **访问令牌 / MCP 接入 / Skills / 编辑器组件** 四个标签分栏，分别管理令牌、查看接入配置、获取 Agent 技能与查看编辑器组件 `llms.txt`。左侧菜单的 **编辑器组件** 也可直接进入 `llms.txt` 查看页面。

![MCP 接入](/screenshots/mcp.jpg)

*MCP 接入页：服务地址、客户端配置示例与可用工具（图示为演示环境端口，默认地址为 `http://127.0.0.1:8199/mcp`）*

## 1. 创建访问令牌

进入侧边栏 **MCP 接入** 页面，点击 **创建访问令牌**：

| 配置项 | 说明 |
| --- | --- |
| 令牌名称 | 1-50 字，例如「Claude Code」「Cursor」 |
| 权限范围 | `article:write`（创建文章）、`article:read`（读取公众号/文章/样式方案）、`image:read`（查询图片库/分组）、`image:write`（上传图片与创建图片分组）；至少选一个。需要配图可点击「文章 + 配图（全选）」 |
| 可操作的公众号 | 勾选 **全部公众号**（包括以后新建的），或勾选一个/多个具体公众号；不选时默认仅授权默认公众号 |
| 有效期 | 30 天、90 天、1 年或永不过期 |

点击 **创建令牌** 后，完整令牌（以 `mg_pat_` 开头）**只显示一次**，请立即复制并妥善保存。

## 2. 客户端配置

创建成功后弹窗会生成配置示例，也可以在页面右侧「客户端配置示例」处复制最新示例：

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

将 `url` 和 `Authorization` 替换成你的实际服务地址与令牌，配置到支持 Streamable HTTP 的 MCP 客户端中即可。

## 3. Skills（Agent 技能）

页面 **Skills** 标签提供内置技能 `moge-wechat-publisher`（墨格公众号文章创作）：

- 告诉 Agent 如何确认目标公众号、查询样式方案与图片库
- 指导 Agent 使用 `upload_image` 上传配图，并把返回的 Markdown 插入正文
- 说明工具参数、权限、错误处理与安全边界（默认草稿、不泄露令牌等）
- 支持 **复制 SKILL.md**、**下载 SKILL.md**，并展示可直接读取的 Skill 文件地址：
  - `http://<你的服务地址>/skills/moge-wechat-publisher/SKILL.md`

使用方式：将下载的 `SKILL.md` 放入 Agent 的 skills 目录（例如 Claude Code 的 `.claude/skills/moge-wechat-publisher/SKILL.md`），或添加到项目规则/自定义指令中。使用前确保 MCP 客户端已配置服务地址与令牌，且令牌包含 `article:read`、`article:write`、`image:read`、`image:write` 权限。

![Skills 标签](/screenshots/mcp-skills.jpg)

*Skills 标签：内置 moge-wechat-publisher 技能、复制/下载按钮与 SKILL.md 预览*

## 4. 编辑器组件 llms.txt

页面 **编辑器组件** 标签（或左侧菜单 **编辑器组件**）提供 `llms.txt` 的在线预览、复制与下载，方便 AI Agent 使用自定义组件实现文章排版：

- 汇总全部 49 个编辑器组件的 Key、语法和完整示例，包括卡片、边框、时间轴、自定义标题、滚动条与 17 种 Mermaid 图表
- 说明组件使用 Markdown 围栏代码块书写的方式（例如 ` ```Card01 `）以及图片、标题层级等排版规范
- 提供 Agent 可直接读取的静态地址：`http://<你的服务地址>/llms.txt`
- 支持 **复制 llms.txt**、**下载 llms.txt** 和 **打开原始文件**

在内置 Skill `moge-wechat-publisher` 中也会引导 Agent 读取 `/llms.txt`，再通过 MCP `create_article` 创建带自定义组件排版的文章。

## 5. 可用的 MCP 工具

| 工具 | 所需权限 | 说明 |
| --- | --- | --- |
| `list_accounts` | `article:read` | 列出当前令牌可操作的公众号（ID、名称、简介、是否默认） |
| `create_article` | `article:write` | 在指定公众号创建文章 |
| `list_articles` | `article:read` | 按关键词、状态分页查询文章列表 |
| `get_article` | `article:read` | 按文章 ID 读取完整元信息与 Markdown 正文 |
| `list_presets` | `article:read` | 列出全局可用的样式方案 |
| `list_images` | `image:read` | 按关键词、分组分页查询图片库，返回 URL 与可直接插入 Markdown 的图片语法 |
| `list_image_groups` | `image:read` | 列出图片分组及图片数量 |
| `create_image_group` | `image:write` | 创建图片分组（1-24 字，不可重名）；拥有图片上传权限即可调用 |
| `upload_image` | `image:write` | 上传图片（PNG/JPG/GIF/WEBP，≤10MB，base64）到图片库 |

### 公众号选择规则

- 工具参数 `account_id` 可选：
  - 不填：优先使用令牌可用的默认公众号；如果令牌未授权默认公众号，则使用令牌被授权的第一个公众号
  - 填写：目标公众号必须在令牌授权范围内，否则返回工具错误
- 可以在「MCP 接入」页面给令牌选择「全部公众号」，或只授权部分公众号提高安全性

### 创建文章示例

让 AI 客户端调用 `create_article`：

- `account_id`：可选，目标公众号 ID
- `title`：文章标题（可选，最多 64 字）
- `body`：Markdown 正文（必填）
- `summary`：摘要（可选，最多 120 字）
- `author`：作者（可选，最多 8 字）
- `status`：`draft`（默认）或 `published`
- `preset_id`：可选，必须是已存在的全局样式方案 ID

创建成功后文章会出现在对应公众号的「文章库」中，可直接在排版工作台继续修改。

### 图片库与配图

需要让 AI 创建文章时同时插入配图，请为令牌勾选 `article:read`、`article:write`、`image:read`、`image:write`（旧令牌需要重新创建才能获得图片权限）。

推荐流程：

1. 调用 `list_accounts` 确认目标公众号
2. 调用 `list_image_groups` / `list_images` 查找已有素材与分组；需要新分组时用 `create_image_group` 创建
3. 调用 `upload_image` 上传新图（`image_base64` 必填，支持纯 base64 或 `data:image/png;base64,...`；可选 `display_name`、`group_id`、`keywords`）
4. 从返回结果中取 `markdown` 字段（例如 `![春日封面](/uploads/<公众号ID>/xxx.png)`），放进 `create_article` 的 `body`
5. 在排版工作台预览并复制到公众号，本机图片会自动内嵌

限制：PNG / JPG / GIF / WEBP，单张不超过 10MB，单次上传一张；上传的图片按当前公众号隔离。

## 6. 令牌管理

页面下方「访问令牌」列表显示：

- 令牌名称
- 授权的公众号（全部公众号，或具体公众号名称列表）
- 令牌前缀（仅前缀可见，完整令牌不再显示）
- 权限范围
- 过期时间（已过期会标记）
- 最近使用时间
- **吊销** 按钮（确认后使用该令牌的客户端立即失效）

## 7. 安全建议

- 访问令牌等同于账号敏感凭据，请只在可信设备上配置
- 只为需要的公众号授权，避免不必要的全站权限
- 设置合理有效期；不再使用时及时吊销
- 通过公网访问时务必使用 HTTPS 反向代理，并注意不要在日志或截图中暴露令牌
- AI 写入的文章正文在排版预览时会经过安全净化，无法通过 HTML 脚本执行恶意代码
