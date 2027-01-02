# 总体架构设计

## 1. 产品定位

墨格 MOGE 是面向微信公众号创作者的**本地优先**排版与文章管理工具：

- 单管理员、多公众号工作区
- Markdown 为文章唯一真相源
- 本地 SQLite 索引 + 本地文件存储
- 支持浏览器 Web UI 与 MCP（AI 客户端）两种写入入口
- 前端构建产物内嵌进单一 Go 二进制，便于本地运行或反向代理部署

## 2. 技术栈

| 层 | 技术 |
| --- | --- |
| 前端 | React 19、TypeScript、Vite 8、Tailwind CSS v4、Radix UI（shadcn 风格封装）、Zustand、React Router 7、sonner |
| 编辑器 | CodeMirror 5、marked、highlight.js、KaTeX（MathJax）、mermaid、juice、dompurify |
| 后端 | Go 1.27、chi v5、modernc.org/sqlite、golang-jwt、官方 MCP Go SDK |
| 存储 | 每公众号 `index.db` + `articles/*.md` + `drawings/*.excalidraw`；全局 `app.db`；认证 `auth.db` |
| 构建 | Vite 构建前端 → 复制到 `server/internal/webapp/dist` → `go:embed` 单二进制 |

## 3. 代码目录

```text
Moge/
├── web/                          # React 前端
│   ├── public/                   # 静态资源（favicon、MathJax 配置与库）
│   ├── src/
│   │   ├── components/ui/        # shadcn 风格基础组件（Input/Select/Dialog/...）
│   │   ├── components/account/   # 公众号头像与账号弹窗
│   │   ├── components/editor/    # 编辑器、样式面板、图片库等
│   │   ├── components/layout/    # AppShell 侧边栏/顶栏
│   │   ├── pages/                # 路由页面
│   │   ├── stores/               # Zustand：auth/account/editor/theme
│   │   ├── lib/                  # apiFetch、markdownEngine、模板与工具
│   │   ├── packages/             # 76 个 Markdown 排版组件（纯渲染函数，含 17 种 Mermaid 图表）
│   │   ├── settings/             # 主题、字体、代码主题等预设
│   │   └── utils/markdown/       # 渲染器、复制/导出后处理、格式化
│   └── index.html
├── desktop/                      # MyGo 桌面壳（独立 module，桌面端入口/配置/图标）
├── server/                       # Go 后端（module: github.com/iamartinlong/Moge/server）
│   ├── cmd/moge/              # 入口：参数解析、HTTP Server、优雅退出
│   ├── desktopapp/               # 桌面端复用封装：LoadOptions/Start/Stop
│   ├── internal/account/         # 公众号注册表、全局样式方案/设置、账号目录 Store
│   ├── internal/auth/            # 管理员、JWT、MCP 访问令牌
│   ├── internal/store/           # 文章/回收站/图片元数据存储
│   ├── internal/httpapi/         # REST API、中间件、备份/导入、上传
│   ├── internal/mcpapi/          # MCP Streamable HTTP 服务与工具
│   ├── internal/doc/             # Markdown front matter 编解码
│   ├── internal/config/          # 启动参数/环境变量
│   ├── internal/webapp/          # 内嵌前端与 SPA 回落
│   └── scripts/smoke.sh          # 接口冒烟脚本
├── scripts/                      # build.sh / dev.sh / build-desktop.sh
├── docs/                         # 本目录
├── Makefile
└── AGENTS.md                     # 项目开发规范
```

## 4. 后端分层与模块职责

### 4.1 `internal/account`

负责全局工作区层：

- `accounts` 注册表（`data/app.db`）：名称、简介、颜色、头像、创建/更新时间
- **全局共享**的样式方案（`presets`）与系统设置（`settings`）也存于 `app.db`
- 每个公众号独立的文章/回收站/图片目录与 `index.db`，通过 `StoreFor(accountID)` 懒加载并缓存 `*store.Store`
- 账号 CRUD、头像保存、删除归档（`data/archived-accounts/`）
- 旧版单库结构首次启动自动迁入 `default` 公众号
- 账号级打开锁（`openLocks`），避免打开慢 Store 时阻塞其它账号；账号文章计数直接统计 md 文件，不为计数打开索引

### 4.2 `internal/store`

每个公众号一个 Store（位于 `data/accounts/<id>/`）：

- 文章：`articles/*.md` 为唯一真相源，`index.db` 中的 `articles` 表与 `articles_fts`（FTS5 trigram）为可重建索引
- 回收站：删除文章移入 `trash/<id>.md`，可恢复或彻底删除
- 图片：物理文件位于 `uploads/`，`upload_groups` / `upload_meta` 保存分组、显示名、关键字
- 绘图：场景文件 `drawings/<id>.excalidraw` 为内容真相源，`drawings` 表保存标题、乐观锁 `version`、统计与缩略图标记；缩略图 `*.thumb.webp` 可重建；备份按 `moge/2` 打包场景与 `drawings/index.json` 清单
- 索引维护：`Reindex()` 启动时自愈、导入后重建；`Save()` 先原子写文件（临时文件 + fsync + rename）再更新索引
- 列表/搜索：`ListFiltered(query, status, limit, offset)`，≥3 字走 FTS5 `bm25` 排序，1-2 字回退 `LIKE`（包含正文 `body` 列）

### 4.3 `internal/auth`

- `auth.db`：`users`、`auth_meta`（JWT 密钥、`token_version`）、`access_tokens`
- 首次启动 `Setup` 创建唯一管理员并签发 JWT；后续仅允许 `Login`
- JWT：HS256、7 天有效期、`iss=moge`、`ver` 版本校验；改密递增 `token_version` 使旧 JWT 失效
- 管理员 Cookie：`moge_token`，`HttpOnly`、`SameSite=Lax`、HTTPS 时 `Secure`
- MCP 访问令牌：`mg_pat_` 前缀 + 32 字节随机数；数据库只存 SHA-256 哈希和展示前缀；支持 `scopes`、`account_ids`、过期时间；`last_used_at` 最多每分钟落库一次
- 令牌授权 `account_ids`：`["*"]` 表示全部公众号；未指定时默认仅 `["default"]`；`AllowsAccount` 空列表按拒绝处理

### 4.4 `internal/httpapi`

- 路由挂载于 `/api/*`，需要登录的接口经过 `requireAuth` + `withAccount`
- `withAccount` 从 `X-Account-Id` 请求头解析当前公众号并注入请求上下文；缺省回落默认公众号；未知账号返回 404
- 文章/回收站/图片库/概览/备份导入使用当前账号 Store；样式方案/设置/MCP 令牌为全局
- 中间件链：`Recoverer` → `securityHeaders` → `Compress(gzip)` → `originGuard`
- 备份/导入、图片上传、头像上传、MCP 令牌管理

### 4.5 `internal/mcpapi`

- 挂载 `/mcp`，使用 Streamable HTTP 无状态模式 + JSON 响应
- 独立 Bearer Token 鉴权（`mg_pat_...`），不走浏览器 JWT
- 工具：`list_accounts`、`create_article`、`list_articles`、`get_article`、`list_presets`
- `resolveStore`：工具传入 `account_id` 时校验令牌授权；未传时优先令牌可用的默认公众号，否则取第一个已授权公众号

### 4.6 `internal/webapp`

- 通过 `go:embed all:dist` 内嵌前端构建产物
- 命中静态文件直接提供；`/assets/*` 设置 `Cache-Control: public, max-age=31536000, immutable`
- 无扩展名的未知路径回落 `index.html`（SPA history 路由），带扩展名缺失则 404

### 4.7 `cmd/moge`

- CLI 参数：`-addr`（默认 `127.0.0.1:8199`）、`-data`（默认可执行文件同目录 `data`，可用 `MOGE_DATA` 环境变量）、`-allow-public`、`-open`（双击/桌面交互启动默认自动打开浏览器，服务/CI 用 `-open=false`）
- 默认拒绝非回环监听，除非显式 `-allow-public`
- HTTP Server 超时：`ReadHeaderTimeout=5s`、`ReadTimeout=5m`、`WriteTimeout=10m`、`IdleTimeout=2m`、`MaxHeaderBytes=1MB`
- 信号退出时优雅关闭并关闭所有 Store/DB 连接

### 4.8 `desktop/` 与 `internal/console`

- `desktop/` 是 MyGo（系统 WebView）桌面壳：单实例锁优先于监听端口，随后通过 `server/desktopapp` 在本进程启动墨格 HTTP 服务并让窗口加载固定回环地址（默认 `127.0.0.1:8199`），CLI 与服务端部署继续使用 `cmd/moge`。
- `internal/console` 提供 Windows 双击启动失败时的原生消息框（`ShowError`）与双击判断（`GetConsoleProcessList`），避免控制台一闪而过；非 Windows 为空操作。

## 5. 请求链路

### 5.1 浏览器请求

```text
Browser (React)
  └─ apiFetch()
       ├─ 自动带 X-Account-Id（除 /api/auth/*、/api/accounts*、/api/health）
       └─ Cookie: moge_token
            ↓
Go HTTP Server
  ├─ securityHeaders / Compress / originGuard
  ├─ /api route
  ├─ requireAuth → VerifyJWT
  ├─ withAccount → accounts.StoreFor(X-Account-Id)
  └─ Handler → account.Store / account.Service → 文件 + SQLite
```

### 5.2 MCP 请求

```text
MCP Client (Authorization: Bearer mg_pat_...)
  └─ POST /mcp
       ├─ limitRequestBody(20MB)
       ├─ mcpapi.requireToken → auth.VerifyAccessToken → token in ctx
       ├─ tool requireScope(article:read | article:write)
       └─ resolveStore(account_id, token.AccountIDs) → account.StoreFor(id)
```

### 5.3 静态资源

- `/uploads/<account_id>/<filename>`：文章图片（兼容旧地址 `/uploads/<filename>` 回落默认公众号），GET/HEAD，不可变缓存
- `/avatars/<filename>`：公众号头像，GET/HEAD，不可变缓存
- 其余路径：内嵌 SPA

## 6. 多公众号工作区

- 公众号是数据隔离边界：文章、回收站、图片库、概览统计全部按账号隔离
- 全局共享：样式方案、系统设置、管理员账号、MCP 接入页面
- 前端通过 `useAccountStore` 管理账号列表与当前账号；切换后 `AppShell` 用 `key={activeAccountId}` 重新挂载页面数据
- 当前账号写入 `localStorage["moge-account-id"]`，并通过 `storage` 事件同步多标签页
- 删除采用归档策略：数据移入 `data/archived-accounts/<id>-<timestamp>/`，账号记录删除，相关 MCP 令牌授权自动清理；禁止删除最后一个公众号

## 7. 本地开发拓扑

```text
浏览器 http://localhost:5174 (Vite dev server)
   │  /api、/uploads、/avatars、/mcp 代理
   ▼
Go API http://127.0.0.1:8199（数据目录 data/dev）
```

生产/单二进制模式：

```text
浏览器 http://127.0.0.1:8199
   ▼
单个 Go 进程（内嵌前端 + REST API + MCP）
```

公网部署建议置于 HTTPS 反向代理之后，并显式传入 `-allow-public`。公网模式下写请求必须严格 `Origin` 与 `Host` 同源。
