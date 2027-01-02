# MyGo 桌面壳接入墨格 MOGE 研究规划

> 日期：2027-01-02
> 状态：已实施阶段 0/1（Windows MVP，见第 9 节实施记录；原生保存对话框/剪贴板兜底/托盘/自动更新等后续阶段待做）
> 参考：[MyGo 仓库](https://github.com/egoist/mygo)、[中文文档](https://mygo.run/zh/docs/getting-started)

## 1. 结论摘要

**可行，推荐采用「MyGo 桌面壳 + 进程内复用墨格 Go HTTP 服务」的方案**（本文方案 A）。

核心判断：

- 墨格前端已经完整依赖本地 REST API（`/api`、`/uploads`、`/avatars`、`/mcp`），不需要改写成 MyGo 绑定（Bindings）也能运行。
- MyGo 是 MIT 协议的纯 Go 桌面框架（当前版本 `v1.0.0-beta.20`），使用系统 WebView（Windows WebView2 / macOS WKWebView / Linux WebKitGTK），不引入 cgo，能直接与现有 Go 后端共享代码。
- 桌面端可以做成 **新增分发形态**，现有 `moge.exe` / `moge-linux-amd64` 单二进制继续保留给 CLI、服务器、MCP 与 NAS/反代部署。
- 预计改动量中等：新增 `desktop/` MyGo 工程 + 抽出可复用的 `server/desktopapp` 启动包 + 扩展发布流程；前端、API、MCP、数据模型基本不动。
- 上线前必须先用一个最小原型验证 4 个关键风险：**WebView 下 CSP/MyGo runtime 注入、富文本复制到公众号、文件上传/下载（导出与备份）、WebView2/WebKitGTK 运行环境与 Excalidraw 性能**。

## 2. MyGo 能力与约束

### 2.1 基本信息

- 仓库：[egoist/mygo](https://github.com/egoist/mygo)（约 9.2k stars，MIT）
- 当前版本：`v1.0.0-beta.20`，仍处于 1.0 beta 阶段，API 可能变化，需要固定版本。
- 要求 Go **1.27.3+**；带 Web 前端的 MyGo 工程默认需要 Bun，但纯 Go / 不声明前端的工程可以用 `mygo.json` 或 `mygo.config.ts`，通过 `go tool mygo` 构建，无需 Bun。
- 纯 Go、无 cgo；WebView 使用系统能力：
  - Windows：WebView2 Runtime（Windows 11 内置，Windows 10 需安装）
  - macOS 13+：WKWebView
  - Linux：GTK 4.6+ 与 WebKitGTK 6.0（Debian 12+、Ubuntu 24.04+ 等）。

### 2.2 对墨格有价值的能力

| 能力 | 说明 | 对墨格的价值 |
| --- | --- | --- |
| 原生窗口 + 系统 WebView | `mygo.NewWindow`，支持窗口位置记忆 `StateKey`、最小尺寸、背景色、隐藏至就绪显示 | 双击应用图标直接打开桌面窗口，不再依赖默认浏览器与命令行窗口 |
| 单实例锁 | `App.RequestSingleInstanceLock()`，第二次启动把参数转给已有实例 | 避免重复启动抢占 8199 端口，第二次启动时聚焦已有窗口 |
| 原生菜单/托盘/对话框/Shell | `mygo.Dialog`、`Clipboard`、`Menus`、`Tray`、`Shell.OpenExternal/OpenPath` | 后续可加应用菜单、打开数据目录、保存/打开文件对话框、托盘常驻、剪贴板兜底 |
| 打包分发 | Windows NSIS 安装包（当前用户安装、开始菜单/桌面快捷方式、卸载器）；macOS `.app`/`.dmg`；Linux 归档/`install.sh`/`.deb`/`.rpm`/PKGBUILD | Windows 运行时不显示控制台窗口，直接解决双击黑框一闪而过的问题；提供正式安装/卸载体验 |
| 自动更新（可选） | Ed25519 签名、增量更新、更新清单、更新窗口插件 | 后期可以让桌面端自动升级，但需要额外密钥管理与发布流程改造 |
| 文件关联/深度链接（可选） | `fileAssociations` + `App.OnOpenFile`、`urlSchemes` + `OnOpenURL` | 后期可支持双击 `.md` 用墨格打开、`moge://` 链接 |
| 测试能力 | `apptest`、`plugins/automation`、Windows `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222` | 可用于无头/自动化验证桌面壳 |

### 2.3 约束与风险

- **beta 阶段**：固定 `v1.0.0-beta.20` 版本；把 MyGo 依赖局限在 `desktop/` 壳与少量启动胶水代码，避免侵入核心业务。
- **WebView 运行时依赖**：不再是“单个 exe 零依赖”，Windows 需要 WebView2（Win10 可能缺失），Linux 需要 GTK 4.6 + WebKitGTK 6.0；必须在安装器/文档中说明或检测。
- **WebView 与 Chromium 行为差异**：剪贴板富文本、文件下载/上传、下载目录、跨域/自定义协议、字体渲染、Canvas 性能可能不同，需要逐项验证。
- **打包复杂度**：新增图标资源、NSIS、macOS 签名公证、CI 矩阵与更新密钥管理。

## 3. 墨格当前架构与接入约束

- 后端：Go + chi，`server/internal/httpapi.New(accounts, auth, version, opts)` 提供完整 REST、静态前端（`internal/webapp` `go:embed`）、上传、备份与 `/mcp`。
- 前端：React 19 + Vite，`apiFetch` 使用相对路径；依赖同源 Cookie（`moge_token`，HttpOnly、SameSite=Lax、HTTPS 时 Secure）与 `localStorage`（主题、当前公众号、组件面板偏好、分栏/手机宽度等）。
- 安全：
  - CSP `script-src 'self'`，禁止内联脚本与外链脚本。
  - `originGuard` 对写请求做同源校验。
  - 默认只监听 `127.0.0.1:8199`；`-allow-public` 才允许非回环监听。
- 数据目录：当前单二进制默认可执行文件同目录 `data/`，可用 `-data` / `MOGE_DATA` 指定；文章、`index.db`、`uploads`、`drawings`、`auth.db` 按既定目录布局存储。
- 复制到公众号：`navigator.clipboard.write([new ClipboardItem({ 'text/html': ..., 'text/plain': ... })])`，失败时弹出 `ManualCopyDialog` 兜底。
- 发布：`VERSION` 为唯一版本源，前端通过 `__APP_VERSION__` 注入，后端通过 `-ldflags "-X main.version=..."` 注入；GitHub Release 产出 Windows/Linux CLI 单二进制与 `SHA256SUMS.txt`。

**关键约束**：`localStorage` 与 Cookie 按 scheme + host + port 隔离。如果桌面端每次启动使用随机端口，登录态和所有界面偏好都会丢失。因此桌面端应保持**固定 origin**（推荐固定 `127.0.0.1:8199`）。

## 4. 候选架构对比

### 方案 A（推荐）：MyGo 壳 + 进程内墨格 HTTP 服务

桌面进程启动时在 goroutine/同进程中初始化墨格 `account`、`auth`、`httpapi` 并监听固定本机地址 `127.0.0.1:8199`，MyGo 窗口直接加载 `http://127.0.0.1:8199`。

```text
MOGE Desktop (MyGo)
  ├─ 单实例锁
  ├─ server/desktopapp（复用 internal/account, auth, httpapi）
  │    └─ 127.0.0.1:8199（API + Web + uploads + MCP）
  └─ MyGo Window (WebView2 / WKWebView / WebKitGTK)
       └─ 加载 http://127.0.0.1:8199
```

优点：

- **前端零改动**：相对路径、Cookie、同源校验、CSP、Excalidraw 字体与资源全部沿用现有实现。
- **origin 稳定**：固定端口下登录 Cookie 与 `localStorage` 在多次启动间保留。
- **下载/上传/剪贴板沿用浏览器标准能力**，风险低于自定义协议承载写出内容。
- **MCP 继续可用**：桌面应用运行期间外部 AI 客户端仍可连接 `http://127.0.0.1:8199/mcp`。
- 启动/关闭在同一进程内可控：能复用现有 `account.Open`、`auth.Open`、`httpapi.New` 与优雅退出逻辑。

风险与应对：

- 端口被占用：`RequestSingleInstanceLock` 先拦截自身重复启动；若被外部进程占用，应弹出原生错误对话框并说明处理方式（关闭其他实例或使用 `-addr`）。
- MyGo runtime 注入与站点 CSP 可能冲突：需原型验证；若页面不需要 `window.mygo`，尽量不启用绑定，确认 CSP 下无报错。
- 桌面端数据目录与现有 CLI 的 `exeDir/data` 不同：需要明确默认目录与迁移说明（见 5.2）。

### 方案 B：MyGo 自定义协议承载前端 + Go 绑定/API 代理

使用 `mygo://localhost`（Windows 为 `http://mygo.localhost`）由 MyGo 直接提供前端静态文件，页面请求经自定义协议处理器或改写为 MyGo 绑定调用墨格后端。

- 优点：无本地端口、origin 稳定、安全上下文由 MyGo 保证。
- 缺点：
  - 现有前端所有 `/api`、`/uploads`、`/avatars`、`/mcp` 路径需要改写到 `protocol.Handle` 或 MyGo Bindings；MCP 仍需额外监听 HTTP 端口。
  - 自定义协议对大文件上传/下载、Windows 响应缓冲（1MB 后行为特殊）、流式响应有额外限制；备份导入（512MB zip）、Excalidraw 资源、导出 HTML 内嵌图片都需要逐项适配。
  - 浏览器与桌面端路径分叉，测试和文档维护成本高。
- 结论：不作为首版方案；如果未来要求完全隐藏 loopback HTTP 端口，再评估局部采用，例如仅前端资源走 `mygo://`、API 保持在环回端口并补齐 CORS/CSP。

### 方案 C：MyGo 仅做启动器/子进程壳

MyGo 壳启动已有 `moge.exe` 子进程（或检测已启动服务），窗口加载 `http://127.0.0.1:8199`。

- 优点：改动最小，可快速验证。
- 缺点：双进程生命周期管理、子进程路径/权限/更新、端口冲突处理、退出残留风险；用户体验不如单进程内嵌。
- 结论：可作为极早期验证原型，不作为最终架构。

## 5. 推荐方案 A 的具体设计

### 5.1 代码结构

墨格当前核心服务在 `server/internal/*`，不能直接被 `server/` 模块外导入（Go internal 限制）。建议抽出可复用的公开启动包：

```text
server/
  desktopapp/                 # 新增导出包（模块内，可导入 internal）
    app.go                    # Start(opts) / Stop(ctx)：打开 store、绑定 listener、启动 HTTP、返回 URL
  internal/...                # 现有 account/auth/httpapi/store 保持不动
  cmd/moge/                   # 现有 CLI 单二进制入口保持不动
desktop/                      # 新增 MyGo 工程（独立 Go module）
  main.go                     # 单实例锁、启动 desktopapp、创建 MyGo 窗口、退出清理
  mygo.config.ts / mygo.json  # 应用名称、标识符、图标、版本（从 VERSION 读取，见 5.5）
  resources/icon.png          # 1024×1024 应用图标（需从现有 logo 生成）
  go.mod                      # require mygo 与 server（本地 replace ../server）
```

- `desktopapp.Start` 内部复用现有 `account.Open`、`auth.Open`、`httpapi.New`，并同步 `net.Listen`（绑定成功后才返回，避免端口冲突时报错不清晰）。
- `desktop/main.go` 大致流程：

```go
func main() {
    if !mygo.App.RequestSingleInstanceLock() {
        return // 已有实例接管并将窗口带到前台
    }
    mygo.App.OnSecondInstance(func(args []string, workingDir string) {
        if win != nil {
            win.Restore()
            win.Focus()
        }
    })

    dataDir := resolveDesktopDataDir() // 默认 App.Path(PathUserData)/data，支持 -data / MOGE_DATA
    srv, err := desktopapp.Start(desktopapp.Options{Addr: "127.0.0.1:8199", DataDir: dataDir, Version: ...})
    if err != nil {
        mygo.Dialog.Error("墨格 MOGE 启动失败", err.Error())
        return
    }

    mygo.App.WhenReady(func() {
        win = mygo.NewWindow(mygo.WindowOptions{
            Title:           "墨格 MOGE",
            URL:             srv.URL(),
            Width:           1440,
            Height:          900,
            MinWidth:        1100,
            MinHeight:       720,
            StateKey:        "main",
            BackgroundColor: "light-dark(#f6f8f7, #0f1514)",
        })
    })
    mygo.App.OnQuit(func() {
        srv.Stop(context.Background()) // 5 秒超时，等待 WAL 与请求收尾
    })
    if err := mygo.App.Run(); err != nil {
        mygo.Dialog.Error("墨格 MOGE 异常退出", err.Error())
    }
}
```

注意：

- `mygo.App.Run()` 必须在主 goroutine 调用；墨格服务在单独 goroutine/自身生命周期中运行，不阻塞事件循环。
- 桌面壳不启用 CLI 的“自动打开系统浏览器”逻辑（直接打开应用窗口）。
- 退出时先优雅关闭 HTTP server，再关闭 `accSvc` / `authSvc`，确保 SQLite WAL 落盘；保留现有 beforeunload 最终保存能力。

### 5.2 数据目录策略

- 建议桌面端默认使用 MyGo 用户数据目录（MyGo `PathUserData`，Windows 打包后按应用显示名落到 `%AppData%\墨格 MOGE`）：
  - Windows：`%AppData%\墨格 MOGE\data`
  - macOS：`~/Library/Application Support/MOGE/data`
  - Linux：`~/.config/MOGE/data`
- 继续支持 `-data` 与 `MOGE_DATA` 覆盖，便于老用户迁移现有 `data/`。
- 不建议默认把桌面数据放安装目录：MyGo 安装/更新可能替换应用文件，虽然未知文件通常保留，但把用户数据放用户数据目录更稳妥。
- 需要在首次启动/文档中说明：桌面端与 CLI 的默认数据目录不同；从 CLI 迁移只需指定 `-data` 或把 `data/` 复制到桌面数据目录。

### 5.3 固定端口与 origin

- 推荐桌面端默认固定 `127.0.0.1:8199`，保持与现有墨格 CLI、文档、MCP 地址一致。
- `127.0.0.1`、`localhost` 不同 host，以及不同端口属于不同 origin；MyGo 窗口必须与服务器监听地址完全一致，不能出现服务监听 `127.0.0.1:8199` 而窗口加载 `http://localhost:8199` 的混用。
- 端口占用时：
  - 先通过 `RequestSingleInstanceLock` 避免重复打开桌面应用；
  - 若被现有 CLI 墨格服务占用，弹出原生错误框说明“已有墨格服务占用 8199，可关闭后重试或使用 `-addr` 指定其他端口（切换端口会改变浏览器存储 origin，需要重新登录）”；
  - 后续可选增强：检测 `/api/health` 后提供“连接到已有实例”选项，但需明确关闭窗口不会停止该外部服务。

### 5.4 安全与 WebView 验证点

1. **CSP 与 MyGo runtime**：墨格 `script-src 'self'` 非常严格；MyGo 注入 `window.mygo` runtime / preload 可能被 CSP 拦截或在控制台报错。原型中通过 `Page.OnConsoleMessage` 观察，确认是否需要在桌面模式调整 CSP（不建议直接放宽到 `unsafe-inline`；若确需注入，评估 MyGo 的脚本注入方式是否绕过 CSP 或仅使用不注入 runtime 的选项）。
2. **页面信任边界**：窗口加载 `http://127.0.0.1:8199` 是普通外部 HTTP URL，默认不信任 MyGo Bindings；首版不需要 Bindings，这样最安全。后续如果要开放原生桥（剪贴板/保存对话框），仅把精确的 `http://127.0.0.1:8199` 加入 `PageOptions.TrustedOrigins`，不要把其他页面或用户内容视为受信任页面。
3. **本地服务暴露**：与当前 CLI 一致，仅监听回环且所有接口有 JWT/令牌校验；桌面端强制不允许 `-allow-public`。可选后续加固：每次启动生成随机 token 拼在入口 URL 或校验请求头，降低同机其他进程访问风险，但会增加前端/接口改动，首版不必须。
4. **外链与弹窗**：保留默认 `http(s)` 外链在系统浏览器打开；确认预览区 `target="_blank"`、图片外链等行为符合预期。

### 5.5 版本与发布集成

- 版本号唯一来源仍为根目录 `VERSION`：
  - `mygo.config.ts` 可读取 `../VERSION` 计算 `version`（Node 22.6+ 可执行 TS 配置；CI 已有 Node），避免人工同步第二份版本。
  - 桌面壳把 `mygo.App.Version()` 传给 `httpapi.New`，保证 `/api/health`、界面版本、安装包版本一致。
  - 若选用 `mygo.json`，发布脚本必须自动写入版本（或 `mygo build -version` 覆盖），不要让 `mygo.json` 成为第二个手工版本源。
- 保持现有 CLI Release 流程不变：继续发布 `moge-windows-amd64.exe`、`moge-linux-amd64`、`SHA256SUMS.txt`（供服务器、MCP、无桌面环境使用）。
- 桌面端新增产物（建议先不进自动更新）：
  - Windows：`moge-setup-<version>-amd64.exe`（NSIS 安装包）+ 可直接运行的 `MOGE.exe`
  - Linux：`.tar.gz` + `.deb` / `.rpm`（声明 GTK 4.6 + WebKitGTK 6.0 依赖）
  - macOS（如需要）：`.app` + `.dmg`（需要 macOS runner 与签名/公证身份）
  - 在现有 Release workflow 中增加 job，构建后 `gh release upload` 附加到同一 Tag；与现有 CLI 产物并存。
- 后续阶段（P2/P3）再启用 MyGo 自动更新：
  - `mygo keygen` 生成更新密钥，公钥进配置，私钥进 CI Secret `MYGO_UPDATER_PRIVATE_KEY`；
  - 生成 `update-<platform>.json`、归档与增量 patch 并上传到同一 Release；
  - 注意 GitHub API 限流（每 IP 每小时 60 次）与“最新 Release”语义，如果与 CLI 共用 Tag，需要保证清单文件齐全；
  - 必须处理 Windows 代码签名与 macOS 公证，否则 SmartScreen/Gatekeeper 会拦截下载的安装包。

### 5.6 原生能力分阶段接入

| 阶段 | 能力 | 说明 |
| --- | --- | --- |
| P1 | 原生窗口、单实例、窗口位置记忆、优雅退出、启动失败对话框 | 首版核心体验 |
| P1 | 下载文件保存对话框（`OnWillDownload` + `mygo.Dialog.Save`） | 导出 Markdown/HTML、备份 zip 更可控；需验证 zip 文件流 |
| P1 | `<input type=file>` 原生文件选择（WebView 默认能力） | 图片上传、备份导入、Markdown 导入；需验证大文件 |
| P2 | 富文本剪贴板兜底（MyGo `Clipboard.WriteHTML` 或绑定桥） | 若 WebView2/WebKitGTK 下 `ClipboardItem` 复制到公众号不可靠，增加原生兜底；需确认大 HTML 经 IPC 的限制（MyGo 事件/消息有 16 KiB 等限制，可能需分片或改为只传预览/导出） |
| P2 | 应用菜单/快捷键/托盘 | 菜单：文件/编辑/视图/窗口/帮助、打开数据目录；托盘可选“关闭到托盘”以保持 MCP 服务运行 |
| P2 | 系统主题/标题栏/深色模式同步 | 跟随系统或保留应用内主题；窗口背景色避免白屏闪烁 |
| P3 | 自动更新、文件关联 `.md`、`moge://` 深度链接 | 依赖签名密钥与发布流程改造 |

## 6. 分阶段实施建议

### 阶段 0：原型验证（约 0.5–1 周）

目标：用一个最小 `desktop/` 壳在 Windows 上加载现有墨格服务，验证 Go/MyGo 构建链路与关键体验风险，不改核心业务。

验证清单（Windows 优先）：

1. `mygo doctor`、`go tool mygo build` 在当前仓库/新 `desktop/` 模块跑通（需要先确认 Go 1.27.3+ 环境；当前 `server/go.mod` 为 `go 1.27.0`，需评估升级到 `1.27.3` 对现有构建的影响）。
2. 窗口打开后所有页面正常渲染，无 CSP 控制台错误（重点观察 MyGo runtime 注入）。
3. 首次设置管理员密码、登录、重启应用后登录状态与 `localStorage` 偏好保留（固定 8199 端口）。
4. 复制到公众号：WebView2 中 `ClipboardItem` 富文本是否成功；失败时手动复制弹窗是否可用；记录是否需要原生剪贴板桥。
5. 图片上传、Markdown 导入、备份导入（含大 zip）、导出 Markdown/HTML、备份下载；检查原生文件选择器与下载行为。
6. Excalidraw 绘图页：字体、Canvas、保存、缩略图、导出 PNG/SVG 是否正常，WebView2 性能是否可接受。
7. 单实例锁、二次启动聚焦已有窗口、8199 端口被占用时的错误提示、退出时服务优雅关闭与 WAL 数据完整。
8. MCP：桌面运行期间通过 `http://127.0.0.1:8199/mcp` 调用工具正常。
9. 数据目录使用 `App.Path(PathUserData)/data` 与 `-data` 覆盖的迁移验证。

### 阶段 1：Windows 桌面 MVP（约 1 周）

- 抽出 `server/desktopapp` 包并补 Go 单元测试（启动/停止、端口占用、版本注入、数据目录）。
- 新增 `desktop/` MyGo 工程：单实例锁、固定端口、窗口创建、StateKey、退出清理、启动失败原生对话框。
- 图标资源（从现有品牌图标生成 1024 PNG / `.ico`）、应用名称与标识符确定。
- 增加 `scripts/build-desktop.*` 与 CI job（Go 1.27.3+、`mygo-cli`/`go tool mygo`、NSIS）；先以无自动更新方式把安装包附加到 Release。
- 更新用户文档：桌面版安装/卸载、数据目录、与 CLI 版区别、端口冲突处理；保留 CLI 单二进制下载。

### 阶段 2：体验补齐与 Linux 桌面（约 1 周）

- 下载保存对话框、文件选择器、剪贴板兜底（根据阶段 0 结论实施）。
- 菜单/快捷键/“打开数据目录”/托盘常驻（可选）。
- Linux 桌面构建（`.deb`/`.rpm`/tar + `install.sh`）与 GTK/WebKitGTK 依赖说明；评估 Linux 桌面性能与 WebKitGTK 兼容性。
- 可选：提供 Windows WebView2 Runtime 检测/安装提示流程（安装器或首次启动对话框）。
- 可选：macOS 构建（需 macOS runner、Developer ID 签名与公证）。

### 阶段 3：分发增强（后续按需）

- Windows 代码签名证书接入；避免 SmartScreen 警告。
- MyGo 自动更新（更新密钥、增量更新、更新窗口）；发布清单与现有 Tag 流程整合。
- 文件关联打开 `.md`、深度链接、托盘常驻保持 MCP 服务。

## 7. 风险与待决策项

### 7.1 主要风险

| 风险 | 影响 | 可能性 | 应对 |
| --- | --- | --- | --- |
| MyGo runtime 注入与严格 CSP 冲突 | 页面脚本被拦截/控制台错误 | 中 | 阶段 0 首选验证；必要时确认 MyGo 是否可关闭 runtime 或调整注入方式，避免放宽 CSP |
| WebView2/WebKitGTK 富文本剪贴板复制异常 | 核心“复制到公众号”受影响 | 中 | 保留手动复制弹窗；阶段 0 实测；必要时接入 MyGo `Clipboard.WriteHTML` 兜底 |
| WebView 下下载/上传/大文件行为差异 | 备份导入、导出失败 | 中 | 阶段 0 覆盖 zip/Markdown/HTML/大图；必要时用 `OnWillDownload` 和原生文件对话框接管 |
| WebView2/GTK/WebKitGTK 未安装 | 用户无法启动桌面端 | 中（Win10/Linux） | 安装器检测与提示；文档说明；保留 CLI/浏览器模式 |
| 固定 8199 端口冲突 | 桌面端无法启动 | 中 | 单实例锁 + 清晰原生错误提示；`-addr` 备选；后续评估检测已有实例 |
| MyGo 仍为 beta，API 变动 | 升级维护成本 | 中 | 固定版本；壳代码保持薄层；升级前跑桌面 smoke 测试 |
| 新增 macOS 签名/公证与 Windows 签名成本 | 分发门槛 | 高 | 首版先不签或仅提供 Windows 安装包；正式分发前准备证书与 CI 密钥 |
| 桌面端与 CLI 两套数据目录导致用户困惑 | 用户找不到旧数据 | 中 | 文档明确说明；支持 `-data` 迁移；桌面首次启动给出数据目录入口 |

### 7.2 需要确认的决策

1. **首发平台**：建议 Windows 优先（当前主要使用场景与双击 exe 痛点），Linux 桌面随后；macOS 视是否需要签名/公证再排期。
2. **默认数据目录**：建议 `App.Path(PathUserData)/data`，保留 `-data` / `MOGE_DATA` 覆盖与 CLI 迁移说明。
3. **端口策略**：建议默认固定 `127.0.0.1:8199` + 单实例锁；不走随机端口，避免登录态与偏好丢失。
4. **是否保留 CLI 单二进制**：建议保留；桌面端是新增分发形态，不替换服务器/MCP 场景。
5. **自动更新是否进入首版**：建议首版不做，先解决安装/运行/数据路径与 WebView 兼容；后续再接入签名与更新清单。

## 8. 参考资料

- MyGo 仓库：<https://github.com/egoist/mygo>
- 快速开始：<https://mygo.run/zh/docs/getting-started>
- 窗口：<https://mygo.run/zh/docs/windows>
- 应用/生命周期/单实例：<https://mygo.run/zh/docs/app>
- 前端与页面加载：<https://mygo.run/zh/docs/frontend>
- 构建与分发：<https://mygo.run/zh/docs/distribution>
- 自动更新：<https://mygo.run/zh/docs/updates>
- 配置：<https://mygo.run/zh/docs/configuration>
- 菜单与托盘：<https://mygo.run/zh/docs/menus>
- 桌面 API：<https://mygo.run/zh/docs/native>
- CLI：<https://mygo.run/zh/docs/cli>

## 9. 实施记录（阶段 0/1 Windows MVP）

2027-01-02 已按方案 A 落地基础桌面端：

- `server/desktopapp/`：导出包 `Start(Options)` / `Stop(ctx)` / `Errors()`，复用 `account.Open`、`auth.Open`、`httpapi.New`；`Options` 解析复用 `config.LoadDesktop`（默认数据目录由桌面端传入，`-data` / `MOGE_DATA` 可覆盖），桌面端拒绝 `-allow-public`，固定只监听本机回环地址。
- `server/go.mod` 升级到 `go 1.27.3`（匹配 MyGo `v1.0.0-beta.20` 要求；本地通过 Go 自动 toolchain 切换）。
- `desktop/` MyGo 工程（独立 Go module，`replace github.com/iamartinlong/Moge/server => ../server`）：
  - `mygo.config.ts` 读取根目录 `VERSION` 计算版本，应用名 `MOGE`，标识符 `com.iamartinlong.moge`，Windows 显示名「墨格 MOGE」，图标 `desktop/resources/icon.png`（1024×1024，由 `web/public/favicon.svg` 渲染）。
  - `main.go`：`RequestSingleInstanceLock` 单实例；默认数据目录 `mygo.App.Path(PathUserData)/data`；`desktopapp.Start` 成功后再创建窗口；窗口 `1440×900`（最小 `1024×700`，`StateKey: "main"`）；通过 `LoadURL(srv.URL())` 加载本机服务；日志写到 `%AppData%\墨格 MOGE\logs\desktop.log`；退出时优雅停止 HTTP 服务/数据库；启动失败用原生 `Dialog.Error` 弹窗。
  - 端口冲突：`net.Listen` 同步失败，启动错误对话框提示关闭其他实例或使用 `-addr`。
- 构建：新增 `scripts/build-desktop.sh`；`go tool mygo build -platform windows/amd64 -version <VERSION>` 已产出 `desktop/build/windows-amd64/MOGE.exe`（约 68MB）与 `moge-setup-1.3.0-amd64.exe`（NSIS 安装包，约 22MB）。
- 发布流程：`.github/workflows/release.yml` 增加安装 NSIS、构建 Windows 桌面端、收集 `moge-desktop-windows-amd64.exe` 与 `moge-setup-*.exe`、写入 `SHA256SUMS.txt` 并随现有单二进制一起发布；CLI 产物保持不变。
- 验证（Windows 11 + WebView2 148）：
  - `go test ./desktopapp ./internal/config` 与全量 Go 测试通过；`go vet` 通过。
  - 运行 `MOGE.exe -addr 127.0.0.1:<随机端口> -data <临时目录>`：`/api/health` 返回 `spa_served: true`、版本 `1.3.0`；通过 WebView2 远程调试（CDP）确认窗口已加载 `http://127.0.0.1:<端口>/login`，标题与页面正常，`typeof window.mygo === "object"`；日志中未出现 CSP 拦截/脚本错误（仅既有 KaTeX `[tex]/ams` 版本提示告警）。
  - 仍待人工/专项验证：WebView2 下复制到公众号富文本剪贴板、图片上传/备份 zip 导入导出、Excalidraw 绘图与字体、安装包静默安装/卸载、WebView2 缺失场景、Linux 桌面打包。
