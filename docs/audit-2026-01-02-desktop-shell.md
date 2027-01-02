# 专项审计：MyGo 桌面端与启动体验（2027-01-02）

> 范围：`v1.3.0..develop` 中新增的启动体验改动（`e0a2d10`）与 MyGo Windows 桌面端 MVP（`258e993`），以及对应的构建脚本、发布工作流、文档与安全边界。
> 基线：`develop` @ `258e993`（审计修复另见下方提交记录）。
> 排除范围：工作区中其他会话未提交的 `web/src/lib/articleTemplates.ts`、`web/src/assets/templates/festivals/` 等改动不在本次审计内，也未改动或提交。

## 1. 审计结论

**未发现阻断级或高危问题。** 本次审计发现 5 项中/低风险问题，已全部修复；剩余为已登记的阶段 2/3 待办与需真机/CI 验证项。

- 桌面端复用现有墨格 HTTP 服务与前端，未引入新的认证绕过、未净化 HTML 渲染或路径穿越面。
- 桌面端强制本机回环监听，拒绝 `-allow-public`；单实例锁先于端口监听；窗口加载外部 loopback URL，未注册 MyGo Bindings，保持默认不受信任页面边界。
- CLI 自动打开浏览器与双击错误弹窗仅作用于本机回环 URL，使用 `exec.Command` 参数传递，无 shell 拼接。
- 构建、发布工作流与文档已同步；Windows 桌面端实测可启动并加载页面，CLI 核心与绘图 E2E 回归通过。

## 2. 发现项与处理

| ID | 级别 | 位置 | 问题 | 处理 |
| --- | --- | --- | --- | --- |
| A-01 | 中 | `scripts/build-desktop.sh` | 当 `web/dist` 已存在时跳过前端构建，修改前端后可能把旧产物打进桌面端 | **已修复**：脚本始终执行 `pnpm install --prefer-offline` 与 `pnpm build` 后再内嵌前端，和 `scripts/build.sh` 保持一致 |
| A-02 | 低 | `desktop/main.go` | `desktop.log` 使用追加模式且无上限，长期运行/页面告警可能无限增长 | **已修复**：启动时若日志超过 2MB，轮转为 `desktop.log.old` |
| A-03 | 低 | `server/desktopapp/app.go` | `LoadOptions` 已拒绝 `-allow-public`，但直接调用导出函数 `Start(Options{AllowPublic:true})` 仍可绕过 | **已修复**：`Start` 增加纵深防御校验并补充单测 |
| A-04 | 低 | `desktop/mygo.config.ts` | 未声明 `license`，Linux 包元数据会回退为 `LicenseRef-custom` | **已修复**：补充 `license: "MIT"` |
| A-05 | 低（文档） | 研究文档/用户文档 | MyGo 在 Windows 使用显示名作为用户数据目录，实测为 `%AppData%\墨格 MOGE`，原研究草稿写作 `%AppData%\MOGE` | **已修复**：研究文档实施记录与文档站统一为 `%AppData%\墨格 MOGE\data` |

## 3. 安全与边界检查

| 检查项 | 结果 |
| --- | --- |
| 桌面端监听范围 | `LoadOptions` 与 `Start` 均拒绝 `-allow-public`，仅监听回环地址；非回环 `-addr` 无 `-allow-public` 时由既有 `config` 校验拒绝 |
| Origin / CSRF | 窗口地址与服务地址同源（`http://127.0.0.1:<port>`），沿用既有 `originGuard`；未放宽 `same-site` |
| 认证与数据隔离 | 沿用 JWT HttpOnly Cookie `moge_token`、账号目录隔离与 MCP 令牌校验，未新增绕过路径 |
| CSP / XSS | 未修改 `script-src 'self'`，未添加内联脚本；桌面端仅在外部页面加载后观测控制台，日志无 CSP 拦截错误；前端仍走既有 DOMPurify 链路 |
| MyGo 页面信任 | 窗口加载 `http://127.0.0.1:8199` 外部 URL，未配置 `TrustedOrigins`，未注册 `mygo.Bind` 服务；`window.mygo` 运行时存在但处于非受信任页面边界 |
| 外部命令调用 | CLI `openBrowser` 仅打开由监听地址构造的本机 URL，使用 `exec.Command` 参数数组（Windows `rundll32`、macOS `open`、Linux `xdg-open`），无 shell 注入 |
| 日志与敏感信息 | 日志仅写本机用户目录并限制体积；不记录密码/令牌；控制台告警仅含资源 URL 与提示 |
| 路径与文件 | 桌面端数据目录来自 MyGo `PathUserData` 或 `-data`/`MOGE_DATA`；`config` 对相对路径转绝对路径，未新增文件读写接口 |
| 单实例与端口 | 单实例锁先于 `desktopapp.Start`；端口冲突同步失败并以原生对话框提示；二次启动恢复并聚焦已有窗口 |

## 4. 性能与资源

- Windows 桌面可执行约 45MB（含内嵌前端与 Go 后端），NSIS 安装包约 22MB。
- 未新增轮询定时器；`desktopapp` 仅在 `Serve` 退出时向缓冲 channel 写一次；`openBrowser` 子进程异步 `Wait`，不阻塞主事件循环。
- 窗口使用 `StateKey: "main"` 记忆位置/尺寸；桌面数据目录按用户隔离，不写入安装目录。
- 日志增加 2MB 轮转，避免长期运行占用空间。

## 5. 验证记录

- `go test ./...`（server 全量、含 `desktopapp` 与 `internal/config` 新增用例）通过
- `go vet ./...`（server 与 `desktop` module）通过
- `go tool mygo build -platform windows/amd64 -version 1.3.0` 在本机成功构建 `MOGE.exe` 与 `moge-setup-1.3.0-amd64.exe`（审计修复后重新构建 `MOGE.exe` 验证通过）
- Windows 11 + WebView2 148 桌面运行验证（WebView2 远程调试 CDP）：
  - `/api/health` 返回 `status: ok`、`version: 1.3.0`、`spa_served: true`
  - 窗口加载 `http://127.0.0.1:<port>/login`，页面正常渲染
  - `typeof window.mygo === "object"`，日志无 CSP/脚本错误，仅既有 KaTeX `tex/ams` 版本告警
- `python scripts/e2e/core_mvp.py` → `CORE E2E PASS`
- `python scripts/e2e/drawings_mvp.py` → `DRAWINGS E2E PASS`
- `pnpm -C site-docs docs:build` 通过
- `.github/workflows/release.yml` YAML 解析通过（桌面构建 job 尚未在远端 Tag 触发的 GitHub Actions 中实际跑过，首次发版需观察）

## 6. 延期/残余事项（非阻断）

- WebView2 下“复制到公众号”富文本剪贴板兼容性尚未专项实测；现有 `ManualCopyDialog` 兜底保留，若需原生剪贴板桥需在阶段 2 评估 IPC 大小限制。
- 原生保存对话框/下载接管、文件上传与大 zip 导入导出专项验证待补。
- Excalidraw 在 WebView2 下的性能与字体加载待专项验证（已确认普通页面与资源加载正常）。
- NSIS 安装/卸载/静默安装与 WebView2 Runtime 缺失检测尚未实测；安装器已有本机构建产物。
- Windows 代码签名、MyGo 自动更新、托盘常驻、文件关联、Linux/macOS 桌面打包按研究规划保留在阶段 2/3。

## 7. 发布建议

当前 Windows 桌面端 MVP 可随下一个版本发布；发布前建议至少补一次人工验证清单（复制到公众号、图片上传、备份导出/导入、Excalidraw、安装/卸载），并观察首个 Tag 的 Release workflow 桌面产物是否成功生成。
