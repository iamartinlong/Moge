# 本地开发与构建指南

## 1. 环境要求

- Node.js 18+（推荐 20+）与 pnpm
- Go 1.27+
- Git Bash / bash（`scripts/*.sh` 与 `Makefile` 基于 bash；Windows 可使用 Git Bash）
- 现代浏览器（Chrome/Edge/Firefox/Safari）

## 2. 启动开发环境

```bash
# 一条命令：后端 127.0.0.1:8199 + Vite localhost:5174
make dev
# 等价于
bash scripts/dev.sh

# 仅启动后端（默认数据目录 server/data）
make api-run
# 或自定义端口/数据目录
cd server && go run ./cmd/moge -addr 127.0.0.1:8199 -data ../data/dev
```

Vite 已代理 `/api`、`/uploads`、`/avatars` 与精确 `/mcp` 到 `http://127.0.0.1:8199`（可通过环境变量 `MOGE_API` 覆盖）。前端代码只写相对路径。

首次访问 `http://localhost:5174` 会进入「首次使用，设置管理员密码」；之后使用用户名 + 密码登录。

### 启动参数

| 参数 / 环境变量 | 默认 | 说明 |
| --- | --- | --- |
| `-addr` | `127.0.0.1:8199` | 监听地址；非回环地址必须加 `-allow-public` |
| `-data` / `MOGE_DATA` | 可执行文件旁 `data/` | 数据目录；相对路径按当前工作目录解析 |
| `-allow-public` | `false` | 允许非回环监听；写请求严格同源校验 |
| `-open` | 双击/桌面交互启动为 `true`，服务/CI/脚本为 `false` | 启动成功后自动用默认浏览器打开页面；显式 `-open=true/false` 可覆盖 |
| 版本注入 | `dev`（脚本传入 `VERSION`） | 发布构建 `-ldflags "-X main.version=X.Y.Z"`，见 [release.md](./release.md) |

Windows 双击启动失败（如端口被占用）时会弹出错误消息框，不再直接一闪而过。`scripts/dev.sh`、E2E 与 CI 启动参数均显式带 `-open=false`。

## 3. 检查与测试

```bash
# 后端
cd server
go test ./...
go vet ./...

# 前端
pnpm -C web typecheck
pnpm -C web lint
pnpm -C web format:check
pnpm -C web test:editor
pnpm -C web llms:check
pnpm -C web build
pnpm -C web test:editor   # 编辑器组件注册表/渲染/净化/llms.txt 一致性检查

# 接口冒烟（需先准备 server/bin/moge.exe 或启动服务）
cd server && go test ./... && go build -o bin/moge.exe ./cmd/moge && bash scripts/smoke.sh
```

- 新增/修改编辑器排版组件见 [editor-component-guide.md](./editor-component-guide.md)（组件定义、分类登记、`llms:generate`、测试与文档同步）
- `pnpm -C web build` 会先执行 `tsc --noEmit` 再 `vite build`
- 前端使用 ESLint 9+ 扁平配置（`web/eslint.config.js`）与 Prettier（`web/.prettierrc.json`）：`pnpm -C web lint`、`pnpm -C web format:check`，修复用 `pnpm -C web lint:fix` / `pnpm -C web format`；`make lint` 依次运行 typecheck、lint 与 format:check
- `pnpm -C web typecheck` 使用 `@typescript/native` 提供的 TypeScript 7 `tsc`；`typescript` 包名通过别名指向 `@typescript/typescript6`，供 typescript-eslint 使用兼容的 TS 6 API
- 涉及编辑器/账号切换/上传/备份等交互变更时，建议额外用 Playwright 或浏览器手工验证并覆盖关键回归路径
- 核心功能回归：先构建 `server/bin/moge(.exe)`，再执行 `python scripts/e2e/core_mvp.py`（依赖 Python Playwright；自动启动全新临时实例并校验首次初始化/改密/登录、公众号新建/切换/编辑/删除归档与隔离、文章自动保存/XSS 净化/Mermaid/回收站、图片库上传/分组/搜索/重命名/预览/批量移动删除、备份导入默认保留/勾选恢复全局配置、MCP 令牌与工具调用、无外部请求与 CSP 错误）
- 绘图模块回归：先构建 `server/bin/moge(.exe)`，再执行 `python scripts/e2e/drawings_mvp.py`（依赖 Python Playwright；脚本自动启动全新临时实例并校验生产 CSP、保存、手动保存/Ctrl+S、beforeunload、图片重开、保存到图片库、文章内插入绘图、历史版本、回收站、绘图模板、缩略图、导入导出、备份恢复与账号切换/双标签切号隔离）
- 两个 E2E 脚本均可通过 `--base-url` 指向已启动的全新实例；自动启动二进制时也支持 `MOGE_BIN` 环境变量指定路径（CI 的 `e2e` job 会在打包 job 之后运行两份回归）

## 4. 构建单二进制

手动步骤（Windows PowerShell 示例）：

```powershell
# 1. 构建前端
pnpm -C web build

# 2. 复制产物到 Go embed 目录（保留 .gitkeep）
Remove-Item -Recurse -Force server\internal\webapp\dist
New-Item -ItemType Directory -Force server\internal\webapp\dist | Out-Null
Copy-Item -Recurse -Force web\dist\* server\internal\webapp\dist\
New-Item -ItemType File -Force server\internal\webapp\dist\.gitkeep | Out-Null

# 3. 构建后端（版本号读取根目录 VERSION）
$ver = (Get-Content ..\VERSION -Raw).Trim()
cd server
go build -trimpath -ldflags "-s -w -X main.version=$ver" -o bin/moge.exe ./cmd/moge
```

或使用脚本：

```bash
bash scripts/build.sh
```

脚本默认从仓库根目录 `VERSION` 读取版本号并同时注入前端（`MOGE_VERSION`）与后端（`main.version`）。版本号规则、发布步骤与校验见 [release.md](./release.md)。

> 注意：`server/internal/webapp/dist` 下的构建产物不入库，仅 `.gitkeep` 入库；修改前端后必须重新构建并内嵌，否则单二进制仍是旧界面。

### 4.1 桌面端（MyGo，Windows）

桌面端是新增分发形态，使用 MyGo 系统 WebView 窗口加载同一套墨格前端/服务，CLI 单二进制继续保留。

- 额外要求：Go 1.27.3+（`server/go.mod` 与 `desktop/go.mod` 已指定，Go 可自动切换 toolchain）、Node.js 22.6+（求值 `desktop/mygo.config.ts`）、Windows WebView2 Runtime（Win11 内置）；构建 Windows 安装包需要 NSIS（Windows 下 `mygo build` 会自动下载，Linux 用 `apt install nsis`）。
- 代码结构：
  - `server/desktopapp/`：导出 `LoadOptions`、`Start`、`Stop`，复用 `account`/`auth`/`httpapi`，同步监听本机回环地址；桌面端拒绝 `-allow-public`。
  - `desktop/`：MyGo 工程（独立 module，`replace` 指向 `../server`），单实例锁、窗口状态记忆、原生错误弹窗、日志与优雅退出；默认数据目录为 MyGo `PathUserData/data`（Windows：`%AppData%\墨格 MOGE\data`），可用 `-data` / `MOGE_DATA` 覆盖，`-addr` 可改端口。
- 构建：
  ```bash
  # 默认 windows/amd64；会先内嵌现有 web/dist 到 server/internal/webapp/dist
  bash scripts/build-desktop.sh windows/amd64
  # 仅构建可执行文件、跳过 NSIS 安装包（快速验证）
  bash scripts/build-desktop.sh windows/amd64 -skip-installer

  # PowerShell 等价手动步骤（前端产物需已复制到 server/internal/webapp/dist）
  cd desktop
  go tool mygo build -platform windows/amd64 -version (Get-Content ..\VERSION -Raw).Trim()
  ```
  产物在 `desktop/build/windows-amd64/`（`MOGE.exe` 与 `moge-setup-<version>-amd64.exe`）。
- 本地运行：`cd desktop && go run . -data ../data/dev`（或使用构建后的 `MOGE.exe -data ...`）。
- 注意：桌面端默认固定 `127.0.0.1:8199`，`localStorage`/Cookie 按 origin 持久化，不要改成随机端口；CLI 的 `-open` 自动打开浏览器逻辑不用于桌面窗口。

## 5. 数据目录与重置

开发默认使用 `data/dev`。常见操作：

```powershell
# 查看数据目录（文章为 accounts/<id>/articles/*.md）
Get-ChildItem data\dev -Force

# 重置为首次启动（清空管理员账号，保留文章数据）
Remove-Item -Force data\dev\auth.db, data\dev\auth.db-shm, data\dev\auth.db-wal

# 完全重置开发数据（谨慎）
Remove-Item -Recurse -Force data\dev
```

旧版单库数据（`data/articles`、`data/index.db` 等）首次用新版本启动会自动迁入 `accounts/default`，并在 `app.db` 生成默认公众号与全局配置。

## 6. 前端分包与性能检查

构建后可查看 `web/dist/assets/` 体积：

- 首屏入口 `index-*.js` 应保持在数百 KB；编辑器/渲染逻辑位于独立 `markdownEngine-*.js` chunk
- Mermaid、Prettier 插件为动态导入 chunk
- Go 服务启用 gzip；静态资源带 immutable 缓存
- `web/index.html` 的 MathJax 配置必须外置（`/assets/mathjax-config.js`），以符合 CSP `script-src 'self'`

## 7. 调试与常见问题

| 现象 | 排查 |
| --- | --- |
| 页面接口 401 | 检查 Cookie `moge_token` 是否过期；重新登录；`/api/auth/status` 是否已初始化 |
| 切换公众号后接口 404 | 检查 `X-Account-Id` 是否指向已删除账号；清理 localStorage `moge-account-id` 后刷新 |
| 编辑器保存报错 | 查看后端日志与文章 ID 是否合法；确认 `X-Account-Id` 对应公众号存在 |
| 图片不显示 | 检查 `/uploads/<account>/<name>` 是否存在；旧地址回落默认公众号 |
| 导入备份失败 | 检查 zip 大小/条目/单文件限制；查看响应错误信息；确认是否勾选恢复全局配置 |
| 生产页面脚本被 CSP 拦截 | 不要把脚本写成内联；放到 `web/public/assets/` 并外链，或调整 `securityHeaders` 中间件 |
| 端口被占用 | `-addr` 换端口，或结束占用 8199 的进程；开发代理设置 `MOGE_API` |

## 8. 发布前检查清单

完整发布规范见 [release.md](./release.md)（版本号来源、递增规则、Tag 与 Release 工作流）。

- [ ] 已更新根目录 `VERSION`，并与 `web/package.json`、`site-docs/package.json` 保持一致
- [ ] `go test ./...`、`go vet ./...` 通过
- [ ] `pnpm -C web typecheck`、`pnpm -C web build` 通过
- [ ] 更新 `server/internal/webapp/dist` 并重新构建二进制
- [ ] 手工/自动化验证：登录、账号切换、文章保存（含关闭前保存）、图片库、备份导入配置勾选、MCP 令牌、编辑器预览 XSS 净化、复制到公众号
- [ ] 确认左上角版本号与 `/api/health.version` 均为新版本
- [ ] 更新 `docs/` 与 `README.md` 中受影响的行为说明
- [ ] 使用规范的提交信息（`feat:` / `fix:` / `docs:` / `perf:` / `refactor:` / `build:` / `chore:`）
