# AGENTS.md — 墨格 MOGE 项目规范

本文件面向在仓库中工作的 AI 编码代理与新贡献者，约束代码结构、接口契约、安全边界、测试与提交流程。开始修改前请先阅读本文件与 `docs/` 相关文档。

## 1. 项目概览

- 产品：墨格 MOGE，本地优先的微信公众号文章编辑、排版、管理与 MCP 发布工具
- 仓库根目录：本仓库（独立仓 `Moge`），使用 `web/` + `server/` 单仓结构
- 技术栈：
  - 前端：React 19 + TypeScript + Vite + Tailwind CSS v4 + Radix UI（shadcn 风格）+ Zustand + React Router 7
  - 后端：Go 1.27 + chi + modernc SQLite + JWT + 官方 MCP Go SDK
  - 存储：文章 Markdown 文件为真相源；每公众号 `index.db` 可重建索引；全局 `app.db`；认证 `auth.db`
  - 构建：前端 `dist` 内嵌进 Go 二进制

详细文档见 `docs/README.md`。

## 2. 核心架构约束

1. **文章真相源是 `data/accounts/<id>/articles/<id>.md`**：`index.db` 任何数据都可被 `Reindex()` 重建；写文章先原子写文件再更新索引。
2. **多公众号隔离**：文章、回收站、图片库、概览按公众号隔离；样式方案、系统设置、管理员账号、MCP 接入为全局。
3. **请求级账号上下文**：前端 `apiFetch` 自动注入 `X-Account-Id`；后端 `withAccount` 解析并注入 `*store.Store`。不要引入服务端全局“当前公众号”状态。
4. **全局配置存 `app.db`**：样式方案与设置以 `internal/account` 为准；`internal/store` 中遗留的 per-account `presets/settings` 仅为历史兼容，不要新增依赖。
5. **图片物理文件名不可变**：重命名只改 `upload_meta.display_name`，URL 保持 `/uploads/<account_id>/<name>`；物理文件随机名。
6. **MCP 令牌最小权限**：`account_ids` 显式 `["*"]` 才授权全部；省略默认 `["default"]`；令牌明文只在创建时返回一次。
7. **备份默认不动全局配置**：`POST /api/import` 默认只覆盖当前公众号文章与绘图；只有 `restore_config=1` 才替换全局 presets/settings。
8. **绘图场景文件为内容真相源**：`data/accounts/<id>/drawings/<id>.excalidraw` 存内容，`index.db` 的 `drawings` 表存元数据与乐观锁 `version`；保存/重命名/删除必须遵守公众号隔离与版本冲突语义，缩略图属于可重建派生数据。

## 3. 安全底线（必须保持）

- **禁止未净化 HTML 渲染**：文章正文可能来自 MCP/导入备份；`renderMarkdown` 输出必须经过 DOMPurify 净化后才能给 `dangerouslySetInnerHTML`。
- **保持 CSP**：`script-src 'self'`；不要向 `index.html` 添加内联 `<script>`，配置脚本放 `web/public/assets/` 并外链（如 `mathjax-config.js`）。
- **写请求跨源校验**：`-allow-public` 模式必须严格校验 Origin 与 Host 同源；不要放宽 `originGuard` 的 `same-site` 处理。
- **5xx 不暴露内部错误**：业务错误用 4xx 明确信息；内部错误走 `writeErr` 5xx 会统一替换为通用提示并写日志。
- **请求体上限**：JSON 32MB；图片 10MB；头像 5MB；导入 zip 512MB；MCP 20MB；不要绕过 `MaxBytesReader`/`LimitReader`/zip 条目限制。
- **认证**：密码 8-128 字符 bcrypt；JWT HS256 7 天 + `token_version`；改密后旧 JWT 必须失效；登录/初始化有限流；不要打印密码、令牌明文或密钥。
- **令牌**：`mg_pat_` 格式；数据库只存 SHA-256 哈希与前缀；不要回显其它令牌明文。
- **上传校验**：按内容 MIME 检测仅允许 PNG/JPG/GIF/WEBP；文件名使用服务端生成名并匹配白名单正则，防止路径穿越。
- **MCP 图片上传**：仅接受 base64，解码后 ≤10MB，按内容 MIME 检测仅允许 PNG/JPG/GIF/WEBP，拒绝 SVG；不接受服务端本地路径或远程 URL（避免本地文件读取/SSRF）；需 `image:read` / `image:write` 权限并遵守公众号隔离。
- **文件路径**：文章 ID 使用 `store.ValidID`；任何用户来源路径不得直接拼进文件系统路径。
- **绘图安全与 CSP**：`@excalidraw/excalidraw` 固定为 `0.18.1`；字体必须自托管到 `/excalidraw-assets/` 并保留 `installExcalidrawFontGuard()`，不要依赖 CDN 或放宽 `script-src`/`unsafe-eval`；SVG 导出保持 `skipInliningFonts: true`；导入 `.excalidraw` 必须先经过 `lib/excalidrawScene.ts` 的 `restore` 校验；绘图场景请求上限 32MB、缩略图 8MB，iframe/embeddable 保持禁用。

## 4. 目录与模块职责

```text
web/src/
  components/ui/        基础 UI（Radix/shadcn 风格）；下拉统一用 ui/select.tsx
  components/account/   公众号头像与弹窗
  components/editor/    编辑器与弹窗；图片库组件
  components/layout/    AppShell（侧栏/账号切换器/顶栏）
  pages/                路由页面（App.tsx 中全部 lazy 加载，含 Drawings/DrawingEditor）
  components/drawings/  绘图缩略图（Blob URL）
  stores/               Zustand：auth/account/editor/theme
  lib/                  api.ts（统一请求）、markdownEngine.ts（渲染+净化）、excalidrawAssets.ts、excalidrawScene.ts
  packages/             49 个排版组件（纯渲染）
  settings/markdown/    主题/样式预设
  utils/markdown/       渲染器、复制/导出、格式化
desktop/              MyGo 桌面壳（独立 Go module：mygo.config.ts、main.go、resources/icon.png）
server/
  cmd/moge/          入口与 HTTP Server（超时/优雅退出）
  desktopapp/        桌面端复用封装：LoadOptions/Start/Stop
  internal/account/     公众号注册表、全局 presets/settings、目录 Store、迁移
  internal/auth/        管理员/JWT/访问令牌（auth.db）
  internal/store/       文章、回收站、图片元数据、绘图场景/元数据、索引
  internal/httpapi/     REST 路由、中间件、备份导入、上传、绘图接口
  internal/mcpapi/      MCP 工具与令牌鉴权
  internal/doc/         Markdown front matter
  internal/config/      启动参数
  internal/webapp/      内嵌前端与 SPA 回落
scripts/                dev.sh / build.sh / e2e/drawings_mvp.py
docs/                   本仓库设计与开发文档
```

## 5. 开发命令

```bash
# 本地开发（Go 8199 + Vite 5174）
bash scripts/dev.sh        # 或 make dev
cd server && go run ./cmd/moge -addr 127.0.0.1:8199 -data ../data/dev

# 后端检查
cd server && go test ./... && go vet ./...

# 前端检查
pnpm -C web typecheck
pnpm -C web lint
pnpm -C web format:check
pnpm -C web build

# 端到端回归（先构建 server/bin/moge(.exe)；需 Python Playwright）
python scripts/e2e/core_mvp.py
python scripts/e2e/drawings_mvp.py

# 构建单二进制
# 1) pnpm -C web build
# 2) 复制 web/dist/* 到 server/internal/webapp/dist/（保留 .gitkeep）
# 3) cd server && go build -trimpath -ldflags "-s -w -X main.version=$(tr -d '\r\n' < ../VERSION)" -o bin/moge.exe ./cmd/moge
# 或 bash scripts/build.sh（默认读取根目录 VERSION）

# 构建桌面端（MyGo，默认 Windows amd64；需 Go 1.27.3+、Node 22.6+）
bash scripts/build-desktop.sh windows/amd64
```

- 修改前端后如需单二进制运行，必须重新构建并更新 `server/internal/webapp/dist`（仅 `.gitkeep` 入库，构建产物不入库）
- 不要提交 `data/`、`server/bin/`、`server/internal/webapp/dist` 中的构建文件、`web/node_modules`、`web/dist`
- 开发端口：前端 `5174`，后端 `8199`；Vite 代理 `/api`、`/uploads`、`/avatars`、`/mcp`

## 6. 编码规范

### Go

- 提交前保持 `gofmt` 风格（Windows 注意 CRLF，不要整文件重排造成无意义 diff）
- 错误显式处理；不要用 `_ =` 静默吞掉关键路径错误（迁移、删除、令牌清理等）
- 领域错误在 `httpapi` 集中映射为合适 HTTP 状态码（校验类 400，冲突 409，不存在 404）
- 涉及多个写操作的逻辑使用事务或提供可重试/回滚路径
- 新接口需补充对应 Go 单测（正常、越权/隔离、异常输入）

### TypeScript / React

- 保持 `strict` 类型；新增接口类型放 `lib/api.ts`；避免新增 `any`
- 提交前运行 `pnpm -C web lint` 与 `pnpm -C web format:check`（格式化用 `pnpm -C web format`）；ESLint 告警不阻断构建但不要新增错误
- 所有请求走 `apiFetch`（自动处理 401、错误与 `X-Account-Id`）；只有 `beforeunload` 等必须 keepalive 的场景可直接 `fetch`，但必须手动带 `X-Account-Id`
- 下拉框使用 `@/components/ui/select`（Radix）；不要使用原生 `<select>`
- 使用主题 token（`bg-primary`、`text-muted-foreground` 等），不要硬编码与主题冲突的颜色；图标按钮提供 `title` 与 `aria-label`
- 组件交互变更注意不引起布局跳动（固定高度/占位），动画使用 CSS transition/keyframes（参考 `selection-bar-in`）
- 编辑器预览相关修改必须保留 DOMPurify 净化与 `<style>`/安全 SVG 需求
- 新页面加入 `App.tsx` 路由并使用 `React.lazy` 懒加载

## 7. 数据与版本变更

- 版本号唯一来源为根目录 `VERSION`（SemVer，不带 `v`）；`web/package.json`、`site-docs/package.json` 必须同步；发布前更新 `VERSION` 并打 `vX.Y.Z` Tag，详见 [docs/release.md](docs/release.md)；前端版本号通过 `__APP_VERSION__` 注入，不得在组件中硬编码
- 修改 per-account `index.db` schema 时：更新 `store/store.go` 的 `CREATE TABLE`，并对旧库写幂等 `ALTER TABLE ... ADD COLUMN`（忽略 duplicate column），同时保证 `Reindex()` 能重建新字段
- 修改 `app.db` / `auth.db` schema 同理需要兼容已有数据库（`CREATE TABLE IF NOT EXISTS` + `ALTER TABLE` 兼容）
- 任何影响备份导入/导出格式的改动需更新 `docs/data-model.md`、`docs/api.md` 与测试
- 改动前端交互/接口行为时同步更新 `docs/frontend.md` / `docs/api.md` 等文档

## 8. 测试要求

完成改动前至少运行：

```bash
cd server && go test ./... && go vet ./...
pnpm -C web typecheck && pnpm -C web build
```

涉及以下场景时需额外进行浏览器/Playwright 验证：

- 登录 / 首次初始化 / 改密
- 新建/切换/编辑/删除公众号，数据隔离与切换后页面重载
- 文章编辑自动保存、切换文章保存、关闭前保存（非默认公众号）
- 图片上传、分组、搜索、重命名、预览、批量移动/删除、选中浮动条
- 备份导入（默认不覆盖全局配置 / 勾选恢复配置）
- MCP 令牌创建（指定公众号 / 全部公众号）与工具调用
- 编辑器预览含 `<img onerror>` 等恶意 HTML 时不执行，Mermaid 正常渲染
- 核心回归：`scripts/e2e/core_mvp.py` 覆盖首次初始化/改密/登录、公众号新建/切换/编辑/删除归档与隔离、文章自动保存/XSS 净化/Mermaid/回收站、图片库上传/分组/搜索/重命名/预览/批量移动删除、备份默认保留/勾选恢复全局配置、MCP 令牌与工具调用、无外部请求与 CSP 错误
- 绘图回归：`scripts/e2e/drawings_mvp.py` 覆盖绘图 CRUD、自动保存、手动保存/Ctrl+S、缩略图、SVG/JSON 导出、损坏导入拒绝、备份恢复、账号切换、浏览器后退/关闭提示、图片重开、保存到图片库、文章内插入绘图、回收站、历史版本、绘图模板、双标签切号隔离与生产 CSP

## 9. Git 分支与提交规范

### 9.1 分支模型（main / develop / 短生命周期分支）

- `main`：稳定发布分支，始终对应已发布版本；只接受 `develop` 或 `hotfix/*` 的合并，不直接在 `main` 上开发/提交；Release Tag `vX.Y.Z` 只打在 `main` 上。
- `develop`：日常集成分支，汇总已完成的功能与修复；应保持可构建、`go test ./...`、`go vet ./...`、`pnpm -C web typecheck`、`pnpm -C web build` 通过；所有功能分支统一合入此分支。
- 功能/修复分支：从 `develop` 切出，短生命周期，完成后合回 `develop` 并删除；命名为 `<type>/<scope>-<summary>`（小写 kebab-case、ASCII），例如：
  - `feat/drawings-export-image`（新功能）
  - `fix/editor-autosave-race`（Bug 修复）
  - `refactor/image-library-hooks`、`perf/editor-preview-render`、`docs/git-branching`、`chore/bump-deps`
- 紧急修复（hotfix）：从 `main` 切出 `hotfix/<scope>-<summary>`，修复后合入 `main` 并按 `docs/release.md` 发布新版本；随后必须同步合回 `develop`，避免修复缺失。
- 发布流程：在 `develop` 完成版本号递增（`VERSION`、`web/package.json`、`site-docs/package.json`）与文档更新 → 合并到 `main` → 在 `main` 打 `vX.Y.Z` Tag 并推送，详见 [docs/release.md](docs/release.md)。不在 `main` 上直接修改代码或文档。
- 分支同步与合并：功能分支合入前先同步最新 `develop` 并解决冲突；功能分支合入 `develop` 建议使用 squash merge 或 rebase merge（保持单条约定式提交标题、线性历史），`develop` → `main` 使用 merge commit（`--no-ff`）保留发布节点。
- 保护公共分支：禁止 force push 或重写 `main` / `develop` 历史；推送前确认 `git status` 干净、测试通过。协作仓库应为 `main`、`develop` 启用分支保护（禁止直接推送，要求 PR 与 CI 通过）。
- 首次启用说明：如需从当前仅 `main` 的仓库迁移到该模型，从最新 `main` 创建 `develop` 并推送，后续开发一律走特性分支；CI 已在 `push main/develop` 与 `pull_request` 时触发。

### 9.2 提交信息与内容

- 提交信息使用约定式前缀：`feat:`、`fix:`、`docs:`、`perf:`、`refactor:`、`build:`、`chore:`；可带 scope，如 `feat(drawings): ...`
- 只提交与本次改动相关的文件；不要把运行时数据、构建产物、临时脚本带入提交
- 推送前确认 `git status` 干净、测试通过；不要强制推送覆盖他人历史
- 文档修改与对应功能修改保持同步

## 10. 常见陷阱清单

1. 新增脚本不要写在 `index.html` 内联（CSP 会拦截）→ 放 `public/assets/*.js` 并外链。
2. 保存文章时不要绕过 `X-Account-Id`，尤其是 `beforeunload` 的 keepalive 请求。
3. 账号切换后页面依赖 `Outlet key={activeAccountId}` 重挂载，不要在 AppShell 里缓存按账号变化的数据。
4. 删除分组不删图片；删除图片需要同步清理 `upload_meta`。
5. 不要再直接信任客户端提交的 `built_in`、账号 `article_count` 等派生字段。
6. 备份导入默认只还原当前公众号文章；全局配置恢复必须显式请求并保留安全快照。
7. SQLite 每个账号建议保持单连接（`SetMaxOpenConns(1)`），不要在持有 DB 连接时做长耗时文件操作。
8. Windows 脚本：`.sh` 文件必须保持 LF（见 `.gitattributes`）；不要用 `Get-CimInstance` 过滤命令行含当前 shell 关键字的进程来杀服务。
