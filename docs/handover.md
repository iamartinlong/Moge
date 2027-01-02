# 项目交接文档

> 交接日期：2026-12-28；最近更新：2027-01-02
> 仓库：`https://github.com/iamartinlong/Moge.git`（分支 `main`）
> 本地独立目录：`F:\Chatty-Go\Development\Moge`

## 0. 最新交接（2026-12-30）：绘图模块合入 Moge

**结论：绘图（Excalidraw）已从历史仓库 `Super.Weditor.Web` 的 `feature/just-front` 完整迁移合入 `Moge` 主仓；后续绘图与所有新功能都只在 `Moge` 仓库开发。**

- 迁移内容：
  - 前端：`web/src/pages/Drawings.tsx`、`DrawingEditor.tsx`、`components/drawings/DrawingThumbnail.tsx`、`lib/excalidrawAssets.ts`、`lib/excalidrawScene.ts`、`web/scripts/copy-excalidraw-assets.mjs`；`App.tsx` 切换为 data router 并用 `useBlocker` 保护浏览器后退保存；`AppShell` 新增「绘图」菜单。
  - 后端：`server/internal/store/drawings.go`、`httpapi/drawings.go`，`router.go` 注册 9 个绘图接口；`index.db` 新增 `drawings` 表；备份升级为 `moge/2` 并兼容 `moge/1`。
  - 测试与回归：`store/drawings_test.go`、`httpapi/drawings_test.go`、`httpapi/backup_test.go`；仓库内 E2E 脚本 `scripts/e2e/drawings_mvp.py`。
  - 文档：`docs/excalidraw-drawings-plan.md`、`docs/excalidraw-drawings-audit.md`，并同步更新 README、API、数据模型、前端、架构、决策与 AGENTS。
- 关键约束（后续开发必须保留）：
  - 依赖固定 `@excalidraw/excalidraw@0.18.1`，仅编辑器路由懒加载；字体必须自托管在 `/excalidraw-assets/fonts`（构建前脚本复制，目录不入库），并保留 `installExcalidrawFontGuard()` 过滤 `esm.sh` 兜底源。
  - 生产 CSP 不要添加 `unsafe-eval`；SVG 导出保持 `skipInliningFonts: true`（保留字体名但不内嵌字体文件）。
  - 场景文件 `data/accounts/<id>/drawings/<id>.excalidraw` 是内容真相源；缩略图是派生数据，备份不包含，打开绘图或备份导入后会自动重建。
  - `.excalidraw` 导入必须先经 `normalizeExcalidrawScene` 的 `restore` 校验，损坏文件拒绝建库；iframe/embeddable 禁用。
- 验证结果：
  - `go test ./...`、`go vet ./...`、`pnpm -C web typecheck`、`pnpm -C web build` 通过
  - `python scripts/e2e/drawings_mvp.py` → `DRAWINGS E2E PASS`（生产 CSP、无外部请求；覆盖 CRUD、自动保存、缩略图、导入导出、损坏导入拒绝、备份恢复、账号切换、浏览器后退保存）
- 本地运行：`F:\Chatty-Go\Development\Moge\server\bin\moge.exe -addr 127.0.0.1:8199 -data F:\Chatty-Go\Development\Moge\data\dev`；修改前端后必须重新 `pnpm -C web build`、复制 `web/dist` 到 `server/internal/webapp/dist`（保留 `.gitkeep`）并重建二进制。
- 后续可选项：MCP 绘图工具与 `drawing:read` / `drawing:write` 独立权限、多人协作；`A-05` 依赖 peer 警告与构建耗时继续观察。

## 1. 当前状态

墨格 MOGE 已完成核心功能开发、全量审计整改与文档整理，可作为独立项目继续迭代。

- 代码位置：`F:\Chatty-Go\Development\Moge`
- GitHub：`https://github.com/iamartinlong/Moge.git`（`main` 已推送）
- 项目结构：单仓 `web/`（React 前端）+ `server/`（Go 后端）+ `docs/` + `AGENTS.md`
- 历史说明：新仓库使用全新初始提交（`69b426b`），已移除旧项目历史以及旧 `.workflow/`、`.husky/`、迁移计划等遗留文件；原 `Super.Weditor.Web` 仓库仅作为历史对照保留，不再作为本版本主开发目录
- 当前发布：`v1.3.0`（方案 C「刊物便当」视觉体系与编辑器/文章/模板/绘图页布局对齐、文章库批量选中/移动分组/批量删除、模板市场、概览骨架屏；布局组件分类与 26 个信息/布局/日历/滚动卡片组件，组件总数 76；排版组件面板收藏/最近/搜索/预览与 Mermaid hover 实时预览；发布前检查、作者介绍、精选风格、图片画廊、富文本粘贴、命令面板、手动复制兜底等增强）；`v1.2.1` 为上线前最终审计修复、ESLint/Prettier 与核心/绘图 E2E 接入 CI、图片库组件拆分、编辑器组件渲染缓存与预览防抖；`v1.2.0` 为 Excalidraw 绘图模块及二期（导出到图片库、文章内插入绘图、绘图回收站、历史版本、6 套内置模板）与编辑器组件注册表收敛；`v1.1.0` 为 MCP 图片库查询/上传/图片分组与 Skills 接入、Mermaid 主题跟随与 17 种图表组件等；`v1.0.1` 起产品命名统一为 **MOGE / moge**（可执行文件 `moge.exe`、`moge-*-amd64`，环境变量 `MOGE_*`，Cookie `moge_token`）；`v1.0.0` 为历史 `weditor` 命名版本
- 当前功能可用，`go test ./...`、`go vet ./...`、`pnpm typecheck`、`pnpm build` 均通过
- 生产构建、CSP、编辑器 XSS 净化、公众号切换保存、备份导入配置隔离等关键路径已用 Playwright 实测验证

> 新目录 `Moge` 未拷贝 `node_modules`、`web/dist`、`server/bin`、`data/`；首次开发前需执行 `pnpm -C web install`，首次构建后运行 `bash scripts/build.sh` 或手动构建。

## 2. 已实现功能总览

- **认证**：首次启动设置管理员密码；bcrypt + JWT（HS256，7 天）+ HttpOnly Cookie；改密后旧会话失效；登录/初始化限流
- **多公众号工作区**：侧边栏左上角切换器（头像、新建、编辑、上传头像、归档删除、公众号管理页）；文章/回收站/图片库/概览按公众号隔离；全局样式方案与设置共享
- **文章库**：FTS5 搜索（1-2 字 LIKE 含正文回退）、状态筛选、分组管理、分页、Markdown 导入、发布/草稿切换、移入回收站；支持复选框批量选中、全选本页、批量移动分组与批量移入回收站
- **回收站**：恢复、彻底删除
- **排版工作台**：Markdown 编辑 + 实时预览、（手机尺寸下拉 320-480 / PC 预览）、主题/主色/字体、自定义 CSS 样式方案（全局）、76 个排版组件（含 17 种跟随文章主题的 Mermaid 图表）、KaTeX/MathJax、Mermaid、highlight.js、文章模板、表格/推荐阅读、导出 Markdown/HTML、一键复制到公众号（图片自动内嵌）
- **模板市场**：6 套内置场景模板（编辑手记、实战教程、活动预告、人物专访、周报盘点、节日散文），支持分类筛选、搜索、预览与推荐主色
- **图片库**：第一格上传卡片、拖拽/多选上传、分组新建/重命名/删除、关键字与名称搜索（搜索图标原地宽度动画展开）、图片预览弹窗、名称内联编辑、编辑名称/关键字/分组、timeago 时间、三点悬浮/点击操作按钮、批量选择/移动/删除、顶部居中选中浮动条（从上到下淡入动画）
- **绘图（Excalidraw）**：按公众号管理绘图；管理页支持从空白或 6 套内置模板新建、搜索、重命名、复制、移入回收站（恢复/彻底删除/清空）、导入 `.excalidraw`；独立全屏编辑器支持自动保存、`Ctrl/Cmd+S`、PNG/SVG/`.excalidraw` 导出、保存到图片库、版本冲突保护、历史版本（最近 20 版，预览/下载/恢复）、缩略图与浏览器后退保存；文章编辑器「插入 → 插入绘图」可上传 PNG 快照并插入 Markdown；字体自托管、生产 CSP 离线可用；备份包含活动绘图（`moge/2`，不含回收站/历史版本/缩略图）
- **样式方案**：全局共享，新建/编辑/删除，内置方案不可删除
- **备份与导入**：下载/导入当前公众号备份（zip，含文章与绘图场景 `*.excalidraw`），导入前自动安全快照；全局样式方案/设置默认不覆盖，勾选恢复配置时才替换；导出不包含图片库/回收站/令牌/缩略图（缩略图恢复后自动重建）
- **MCP 接入**：访问令牌（`mg_pat_...`，只存哈希）、多公众号授权（默认仅 `default`，显式 `*` 才全部）、过期时间、吊销；Streamable HTTP MCP 工具：`list_accounts`、`create_article`、`list_articles`、`get_article`、`list_presets`、`list_images`、`list_image_groups`、`upload_image`（base64，≤10MB，PNG/JPG/GIF/WEBP）、`create_image_group`（9 个工具，`image:read` / `image:write` 独立权限）；MCP 接入页面分「访问令牌 / MCP 接入 / Skills / 编辑器组件」标签，内置 `moge-wechat-publisher` Skill，并提供编辑器组件 `llms.txt` 查看、复制与下载
- **Windows 桌面端（MyGo，develop 待发布）**：`desktop/` + `server/desktopapp`，系统 WebView2 窗口加载同一套墨格服务；单实例、固定 `127.0.0.1:8199`、窗口状态记忆、原生启动错误弹窗、默认数据目录 `%AppData%\墨格 MOGE\data`；CLI 单二进制继续保留；详见 [desktop-shell-mygo-research.md](./desktop-shell-mygo-research.md) 第 9 节
- **其他**：概览 Dashboard（含加载骨架屏）、浅色/深色主题、方案 C「刊物便当」视觉体系（`web/src/theme-editorial.css`）、shadcn/Radix UI 组件（下拉统一 Radix Select）；视觉设计稿与源码在 `docs/design/`

## 3. 安全与审计整改摘要

详见 `docs/security.md` 与 `docs/audit-report.md`，关键点：

- 编辑器预览使用 DOMPurify 净化（防 MCP/导入 Markdown 存储型 XSS）
- 全局安全响应头：CSP（`script-src 'self'`，MathJax 配置外置 `/assets/mathjax-config.js`）、`nosniff`、`X-Frame-Options`、`Referrer-Policy`、`Permissions-Policy`
- `originGuard`：默认回环限制；`-allow-public` 模式严格同源，`same-site` 兄弟子域不再放行
- HTTP Server 超时、JSON 32MB、图片 10MB、头像 5MB、导入 zip 512MB/条目限制、MCP 20MB、gzip 压缩
- 5xx 隐藏内部错误；未知 API 返回 JSON 404
- 旧版迁移事务化、账号删除归档与回滚、全局 presets/settings 替换事务化
- 备份导入 `restore_config=1` 显式恢复全局配置；`beforeunload` 保存携带 `X-Account-Id`

## 4. 关键代码入口

| 模块 | 路径 |
| --- | --- |
| 后端入口 | `server/cmd/moge/main.go` |
| 公众号/全局配置 | `server/internal/account/account.go` |
| 认证/JWT/MCP 令牌 | `server/internal/auth/auth.go` |
| 文章/回收站/图片元数据存储 | `server/internal/store/`（`articles.go`、`store.go`、`uploads.go`、`trash.go`） |
| REST 路由/中间件/备份/上传 | `server/internal/httpapi/`（`router.go`、`auth.go`、`accounts.go`、`backup.go`、`uploads.go`） |
| MCP 服务 | `server/internal/mcpapi/mcpapi.go` |
| 前端路由与懒加载 | `web/src/App.tsx` |
| 前端状态 | `web/src/stores/`（`auth.ts`、`account.ts`、`editor.ts`、`theme.ts`） |
| API 封装/账号头 | `web/src/lib/api.ts` |
| 渲染与净化 | `web/src/lib/markdownEngine.ts`、`web/src/utils/markdown/` |
| 图片库 | `web/src/components/editor/ImageLibraryModal.tsx` |
| 编辑器页面 | `web/src/pages/Editor.tsx` |
| 绘图存储/接口 | `server/internal/store/drawings.go`、`server/internal/httpapi/drawings.go` |
| 绘图页面 | `web/src/pages/Drawings.tsx`、`web/src/pages/DrawingEditor.tsx`、`web/src/lib/excalidrawScene.ts` |
| 绘图回归 | `scripts/e2e/drawings_mvp.py` |
| 视觉设计稿 | `docs/design/`（方案 C 刊物便当高保真稿、设计变量与生成/校验脚本） |
| 项目规范 | `AGENTS.md` |
| 开发设计文档 | `docs/README.md` |

## 5. 本地启动与开发

环境要求：Node.js 18+（建议 20+）、pnpm、Go 1.27+、bash（Windows 使用 Git Bash）。

```bash
cd F:\Chatty-Go\Development\Moge

# 首次安装前端依赖
pnpm -C web install

# 开发模式：后端 127.0.0.1:8199 + Vite http://localhost:5174
bash scripts/dev.sh
# 或手动：
cd server && go run ./cmd/moge -addr 127.0.0.1:8199 -data ../data/dev

# 测试/检查
cd server && go test ./... && go vet ./...
pnpm -C web typecheck && pnpm -C web build

# 构建单二进制：先构建前端并复制到 server/internal/webapp/dist（保留 .gitkeep）
# 再执行：
cd server && go build -trimpath -ldflags "-s -w -X main.version=20261228" -o bin/moge.exe ./cmd/moge
# 或一键脚本：
bash scripts/build.sh 20261228
```

启动参数：`-addr`（默认 `127.0.0.1:8199`）、`-data`（数据目录，环境变量 `MOGE_DATA`）、`-allow-public`（允许非回环监听，需严格同源）、`-open`（双击/桌面交互启动默认自动打开浏览器，服务/脚本用 `-open=false`）。首次访问会进入设置管理员密码页面。

## 6. 数据目录与运维

默认数据目录 `data/`（开发脚本使用 `data/dev`）：

- `auth.db`：管理员、JWT 密钥、MCP 令牌（**不进入备份包**）
- `app.db`：公众号注册表、全局样式方案、设置
- `accounts/<id>/`：`articles/*.md`（文章真相源）、`drawings/*.excalidraw`（绘图内容真相源）、`drawings/*.thumb.webp`（可重建缩略图）、`trash/`、`uploads/`、`index.db`（含 `drawings` 表）
- `avatars/`：公众号头像
- `archived-accounts/`：删除归档（可人工恢复）
- `.safety-*.zip`：导入前安全快照（保留最近 20 份）

运维注意：

- 重置登录状态（保留文章）：删除 `auth.db`、`auth.db-shm`、`auth.db-wal`
- 旧版单库数据启动时自动迁移到 `accounts/default`；迁移前建议备份 `data/`
- 不要手工删除 `accounts/<id>/articles/*.md` 后再指望索引恢复；索引只是可重建缓存
- 公网部署必须放在 HTTPS 反向代理后，并显式使用 `-allow-public`；备份与 `data/` 目录不应暴露为静态目录
- 发布新版本前端后必须重新生成 `server/internal/webapp/dist` 并重建二进制，否则单二进制仍为旧界面

## 7. 验证与测试记录

已完成验证：

- `go test ./...`、`go vet ./...`、`pnpm -C web typecheck`、`pnpm -C web build`
- 生产构建 CSP 无控制台错误，Mermaid 正常渲染
- 编辑器恶意 HTML（`<img onerror>`）被净化不执行
- 公众号切换后文章保存归属正确；关闭页面前最终保存带 `X-Account-Id` 归入当前公众号
- 备份导入默认不覆盖全局样式方案/设置；勾选恢复配置时替换
- 图片库：分组/搜索/重命名/预览/批量移动/批量删除/顶部选中浮动条交互
- MCP 图片库工具与分组：`list_images`、`list_image_groups`、`upload_image`、`create_image_group` 及 `image:read` / `image:write` 权限实测通过
- Mermaid：17 种示例图表离线渲染、5 种主题/主色/字体/字号切换重绘、非法语法错误提示、复制/导出包含当前主题 SVG 均验证通过
- 编辑器源码区与预览区双向滚动同步验证通过
- 文章库操作栏按钮图标与状态切换渲染验证通过
- `v1.1.0` GitHub Release 工作流完成，Windows / Linux 产物与校验和文件已发布

前端已有绘图模块仓库内自动化 E2E：`python scripts/e2e/drawings_mvp.py`（需 Python Playwright 与已构建二进制；自动启动全新临时实例）；其余模块此前使用临时 Playwright 脚本验证，建议继续把冒烟/回归用例纳入仓库与 CI。

2026-12-30 补充：绘图模块合入 Moge 后已重新执行 `go test ./...`、`go vet ./...`、`pnpm -C web typecheck`、`pnpm -C web build`、`go build` 单二进制与 `python scripts/e2e/drawings_mvp.py`，全部通过；8199 本地服务已用重建后的 `moge.exe` 重启。

## 8. 已知遗留与后续建议

详见 `docs/audit-report.md` 第 3 节，优先级较高项：

1. 图片库组件 `ImageLibraryModal.tsx` 体量大，建议拆分为 hooks 与独立弹窗组件
2. 清理历史遗留的 per-account `store` 中 `presets/settings` 表与旧方法（当前全局配置以 `app.db` 为准）
3. 引入 ESLint / Prettier 检查与 Playwright 自动化回归测试进 CI
4. 备份范围已确认（2026-12-31）：不提供包含图片库/回收站/头像的“完整公众号备份”；备份仍仅含活动文章、活动绘图与全局配置快照，图片素材按需备份 `data/accounts/<id>/uploads/` 与 `data/avatars/`
5. 图片库全量列表、无虚拟滚动，图片量大时建议分页/虚拟列表
6. 编辑器每次输入同步渲染预览，长文性能可通过 debounce/CSS 缓存/Web Worker 进一步优化
7. 低风险安全项：静态 `/uploads`、`/avatars` 为公开访问（随机文件名）、数据文件权限 0644/0755、登录页返回管理员用户名等，详见 `docs/security.md` 第 9 节
8. Mermaid SVG 粘贴到微信公众号后台的进一步兼容适配（当前优先保证预览与导出正确）
9. 编辑器自定义组件扩展机制收敛：统一围栏注册表分发、修复 `marked.use` 累积与脚注重置、组件类型契约去 `any`、`llms.txt` 自动生成与异步组件水合协议，详见 `docs/editor-component-extension-plan.md`

日常进展与待办勾选记录在 [worklog.md](./worklog.md)。

## 9. 接手注意事项

- 先阅读 `AGENTS.md` 与 `docs/README.md`；改动前确认架构约束与安全底线
- 当前仓库 `main` 只包含当前版本代码，不保留旧项目 Git 历史；绘图模块已于 2026-12-30 迁移完成，后续只在 `Moge` 开发，不要从旧 `Super.Weditor.Web` 仓库覆盖文件
- `.gitignore` 已忽略 `web/node_modules`、`web/dist`、`server/bin`、`data/`、`server/internal/webapp/dist/*`（仅保留 `.gitkeep`）
- GitHub 推送凭据由本机 Git 凭据管理器保存；当前会话未配置 `GITHUB_TOKEN`/`GH_TOKEN`
- 首次访问 `http://127.0.0.1:8199` 需重新设置管理员密码（`data/` 为空时）
- 提交信息遵循 `feat:` / `fix:` / `docs:` / `perf:` / `refactor:` / `build:` / `chore:`
