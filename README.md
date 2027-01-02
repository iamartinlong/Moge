# 墨格 MOGE · 微信文章编辑器

> 落笔有章，排版有格。

📖 **使用手册**：<https://iamartinlong.github.io/Moge/>

面向微信公众号创作者的本地排版与文章管理平台：Markdown 写作、实时预览、主题与自定义 CSS、模板市场、一键复制到公众号，并提供 MCP 服务让 AI 直接创建文章。

## 功能特性

- **账号与登录**：首次启动设置管理员密码，之后使用用户名 + 密码登录；JWT + HttpOnly Cookie 会话，支持修改密码并在改密后失效旧会话
- **公众号工作区**：左上角切换公众号（头像 + 名称），支持新建、编辑、上传头像与归档删除；文章、回收站、图片库与概览按公众号完全隔离，侧边栏切换后整体切换上下文
- **概览 Dashboard**：当前公众号的文章总数、草稿/已发布统计、近 7 天更新趋势、最近文章与快捷入口
- **文章库**：搜索（标题/摘要/正文 FTS5）、草稿/已发布筛选、文章分组与筛选、分页、发布状态切换、导入 Markdown、移入回收站；支持批量选中、全选本页、批量移动分组与批量移入回收站
- **回收站**：删除的文章可恢复或彻底删除，避免误删不可逆
- **排版工作台**：分栏可拖拽的 Markdown 编辑器 + 手机/PC 实时预览、格式化工具栏、多主题与主色、自定义 CSS 样式方案、76 个排版组件（含 17 种跟随主题的 Mermaid 图表）、KaTeX / Mermaid / 代码高亮、文章模板、表格插入、推荐阅读、素材图片库、导出 Markdown/HTML、一键复制到公众号
- **素材与图片库**：上传本地图片并插入文章，支持分组管理、关键字标注与名称/关键字搜索、图片重命名与批量选择/移动/删除，复制/导出时自动将本机图片内嵌为 data URL
- **绘图（Excalidraw）**：按公众号管理绘图，支持空白/6 套内置模板新建、搜索、重命名、复制、导入 `.excalidraw`、回收站（恢复/彻底删除/清空）；独立全屏编辑器支持自动保存、手动保存、版本冲突保护、历史版本（预览/下载/恢复最近 20 版）与缩略图；支持导出 PNG/SVG/`.excalidraw`、保存到图片库、在文章编辑器内插入绘图快照；字体自托管，生产 CSP 离线可用
- **模板市场**：6 套内置场景模板（编辑手记、实战教程、活动预告、人物专访、周报盘点、节日散文），支持分类筛选、搜索、预览与推荐主色
- **样式方案**：全局共享自定义 CSS 方案（所有公众号可用），工作台内自动保存并同步服务端
- **导入与备份**：按当前公众号下载/导入备份（包含文章与绘图，自动安全快照；全局样式方案与设置默认不覆盖，需显式勾选恢复）、Markdown 导入、搜索索引重建
- **MCP 接入**：创建/吊销独立访问令牌，可为令牌指定一个或多个公众号（或全部公众号），通过 Streamable HTTP MCP 服务操作对应公众号的文章与图片库（查询/上传配图，`image:read` / `image:write` 独立权限）；未指定公众号时按最小权限仅授权默认公众号；内置 `moge-wechat-publisher` Skill 与编辑器组件 `llms.txt`（可在 MCP 接入页面的「编辑器组件」标签查看）
- **视觉与主题**：方案 C「刊物便当」视觉体系，默认浅色、支持切换深色；概览页提供加载骨架屏
- **Windows 桌面端（MyGo）**：使用系统 WebView 窗口加载同一套墨格前端与本地服务，支持单实例、窗口位置记忆、固定回环端口与原生启动错误弹窗；CLI 单二进制继续用于服务器/MCP 场景

## 技术栈

| 层 | 技术 |
| --- | --- |
| 前端 | React 19 + TypeScript + Vite + Tailwind CSS v4 + shadcn/ui 风格组件（Radix）+ Zustand + React Router |
| 编辑器 | CodeMirror 5 + marked + highlight.js + KaTeX(MathJax) + mermaid + juice；绘图使用 `@excalidraw/excalidraw` 0.18.1 |
| 后端 | Go + chi + modernc SQLite + JWT + 官方 MCP Go SDK |
| 存储 | 公众号注册表、全局样式方案与设置为 `data/app.db`；各公众号数据位于 `data/accounts/<id>/`（文章 md 为唯一真相源，index.db 为可重建索引）；`data/auth.db` 存管理员账号与访问令牌 |
| 部署 | 前端构建产物通过 `go:embed` 内嵌进单个 Go 二进制 |

## 本地开发

环境要求：Node.js 18+（建议 20+）、pnpm、Go 1.27+。

```bash
# 前后端分离开发：Go API 127.0.0.1:8199 + React Vite localhost:5174
make dev
# 等价于：bash scripts/dev.sh

# 只起后端
make api-run

# 前端类型检查
make lint

# 单元测试
cd server && go test ./...

# 绘图端到端回归（需先构建单二进制，并安装 Python Playwright）
python scripts/e2e/drawings_mvp.py

# 构建单二进制（前端内嵌到 server/bin/moge.exe）
make build

# 构建 Windows 桌面端与安装包（MyGo，产物在 desktop/build/windows-amd64/）
bash scripts/build-desktop.sh windows/amd64
```

首次打开 `http://localhost:5174`（或单二进制运行后的 `http://127.0.0.1:8199`）会进入「首次使用，设置管理员密码」页面，创建管理员账号后即可登录。

## 文档

- **使用手册文档站**（面向产品使用者，VitePress）：<https://iamartinlong.github.io/Moge/>（源码在 `site-docs/`）
- **开发与设计文档**（面向开发者，仓库内 Markdown）：[docs/README.md](docs/README.md)
- 版本号规则与发布流程见 [docs/release.md](docs/release.md)
- 面向贡献者与 AI 编码代理的项目规范见 [AGENTS.md](AGENTS.md)

## 数据与安全

- `data/app.db`：公众号注册表（名称、简介、颜色、头像）、全局样式方案、全局设置
- `data/accounts/<id>/`：每个公众号独立的数据目录
  - `articles/*.md`：文章正文与元信息（front matter），备份以它为准
  - `index.db`：文章列表与全文检索索引，可随时按 md 文件重建
  - `trash/`：回收站中的文章文件
  - `uploads/`：素材图片库文件（访问地址 `/uploads/<id>/<filename>`，兼容旧地址 `/uploads/<filename>` 回落默认公众号）
  - `drawings/`：Excalidraw 绘图场景文件 `*.excalidraw` 与可重建缩略图 `*.thumb.webp`；元数据保存在 `index.db` 的 `drawings` 表中，场景文件是绘图内容的真相源
- 导入与备份按当前公众号打包文章 Markdown 与绘图场景文件；备份格式为 `moge/2`，导入同时兼容旧版 `moge/1` 备份
- `data/avatars/`：公众号头像文件
- `data/archived-accounts/`：归档删除的公众号数据（可手动恢复）
- `data/auth.db`：管理员账号（bcrypt 哈希）、JWT 签名密钥、MCP 访问令牌（仅存 SHA-256 哈希，含授权公众号列表）
  - **不会**进入文章备份包，也不会被文章索引重建清除
- 旧版单库结构（`data/articles/`、`data/trash/`、`data/uploads/`、`data/index.db`）在首次启动时自动迁移为默认公众号「我的公众号」，存量 MCP 令牌归属 `default`
- 服务默认只监听回环地址 `127.0.0.1:8199`，并对浏览器跨源写请求做校验；内置 CSP、`X-Content-Type-Options`、`X-Frame-Options` 等安全响应头与 gzip 压缩；需要局域网访问时显式使用 `-allow-public`
- 公网部署请放在 HTTPS 反向代理之后

## MCP 接入

1. 登录后进入「MCP 接入」页面，创建访问令牌（选择权限范围与可操作的公众号；需要配图请勾选 `article:read`、`article:write`、`image:read`、`image:write`；省略公众号范围时默认仅授权 `default`，选「全部公众号」才授权 `*`），令牌明文只显示一次
2. 在支持 Streamable HTTP 的 MCP 客户端中配置：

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

3. 客户端可调用以下 MCP 工具：

| 工具 | 权限 | 说明 |
| --- | --- | --- |
| `list_accounts` | `article:read` | 列出令牌被授权操作的公众号（ID、名称、简介、是否默认） |
| `create_article` | `article:write` | 在指定公众号（`account_id` 可选，缺省为令牌可用的默认公众号）创建文章：`title` / `body`（必填）/ `summary` / `author` / `status`（`draft` 默认或 `published`）/ `preset_id` |
| `list_articles` | `article:read` | 按 `account_id`、关键词、状态分页查询文章列表 |
| `get_article` | `article:read` | 按文章 ID 读取指定公众号文章的完整元信息与 Markdown 正文 |
| `list_presets` | `article:read` | 列出全局可用样式方案 |
| `list_images` | `image:read` | 按关键词/分组分页查询图片库，返回 URL 与可直接插入 Markdown 的图片语法 |
| `list_image_groups` | `image:read` | 列出图片分组及图片数量 |
| `create_image_group` | `image:write` | 创建图片分组（拥有图片上传权限即可调用） |
| `upload_image` | `image:write` | 上传图片（PNG/JPG/GIF/WEBP，≤10MB，base64）并返回 URL 与 Markdown |

创建成功的文章会立即出现在对应公众号的「文章库」中。AI 可先调用 `upload_image`（或 `list_images` 选择已有图片）取得 `markdown`，再插入 `create_article` 的 `body` 完成配图。

MCP 接入页面分为「访问令牌 / MCP 接入 / Skills」三个标签；「Skills」中提供内置 Agent Skill `moge-wechat-publisher`（`web/public/skills/moge-wechat-publisher/SKILL.md`），可复制或下载后交给支持 Skills 的 AI 客户端使用。

## 目录结构

```
web/                 新 React + shadcn/ui 前端（当前默认构建目标）
server/                    Go 后端（API、认证、MCP、内嵌前端）
  cmd/moge/             程序入口
  internal/account/        公众号工作区、全局样式方案与设置（app.db）
  internal/auth/           账号、JWT、MCP 访问令牌（auth.db）
  internal/mcpapi/         MCP 服务与文章工具
  internal/httpapi/        REST API、中间件、备份、Dashboard
  internal/store/          文章/样式方案存储（md + SQLite 索引）
  internal/webapp/         内嵌前端产物与 SPA 回落
scripts/                   dev.sh / build.sh
docs/                      架构、接口、安全与开发文档（入口 docs/README.md）
AGENTS.md                  项目开发规范（贡献者与 AI 编码代理）
data/                      本地运行数据（不入库）
```

## 提交规范

- `feat:` 新功能
- `fix:` 修复 Bug
- `docs:` 文档修改
- `perf:` 性能优化
- `refactor:` 代码重构
- `build:` 构建或依赖修改
- `chore:` 其他日常事务
