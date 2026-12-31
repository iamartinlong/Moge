# 最终上线审计报告（2026-12-31）

## 1. 审计范围与方法

- 审计对象：仓库 `F:\Chatty-Go\Development\Moge` 当前 `develop`（含 v1.2.0 之后未发布的工程化改动）。
- 覆盖维度：功能、安全、性能、发布/运维准备。
- 执行方式：
  - 全量 Go 测试与 `go vet`
  - 前端类型检查、ESLint、Prettier、组件测试、`llms.txt` 一致性检查、生产构建
  - 文档站 VitePress 构建
  - Playwright 生产单二进制端到端回归：`scripts/e2e/core_mvp.py` 与 `scripts/e2e/drawings_mvp.py`
  - 源码审计：认证/会话、跨源防护、CSP、文件上传/静态访问、备份导入导出、MCP 权限与工具、SQLite/文件存储、前端渲染与编辑器链路
- 审计基线（2026-12-31 修复后全部通过）：
  - `cd server && go test ./... && go vet ./...`
  - `pnpm -C web typecheck`、`lint`（0 error / 31 条既有 unused-vars warning）、`format:check`
  - `pnpm -C web test:editor`、`llms:check`、`build`
  - `pnpm -C site-docs docs:build`
  - `python scripts/e2e/core_mvp.py` → `CORE E2E PASS`
  - `python scripts/e2e/drawings_mvp.py` → `DRAWINGS E2E PASS`

## 2. 功能审计

### 2.1 回归覆盖结论

核心用户路径均通过自动化回归：

| 模块 | 覆盖内容 | 结果 |
| --- | --- | --- |
| 认证 | 首次初始化、改密、旧会话失效、重新登录 | 通过（core E2E + Go 单测） |
| 公众号 | 新建、切换、编辑、删除归档、数据隔离 | 通过（core E2E + Go 单测） |
| 文章 | 自动保存、搜索、回收站/恢复、MCP 创建 | 通过（core E2E + Go 单测） |
| 编辑器 | XSS 净化（`<img onerror>`）、Mermaid、组件注册/渲染/缓存/脚注稳定 | 通过（core E2E + `test:editor`） |
| 图片库 | 上传、分组、搜索、内联重命名、预览、批量移动/删除 | 通过（core E2E） |
| 备份 | 导出、导入默认不覆盖全局配置、勾选恢复配置 | 通过（core E2E + Go 单测） |
| MCP | 页面创建令牌、`initialize`、`list_accounts`、`create_article`、账号隔离 | 通过（core E2E + Go 单测） |
| 绘图 | CRUD、自动保存/冲突、缩略图、导入导出、备份恢复、导出图片库、文章插入、回收站、历史版本、6 套模板、CSP/无外部请求 | 通过（drawings E2E + Go 单测） |
| 构建 | 单二进制内嵌、生产 CSP、文档站构建 | 通过 |

### 2.2 本次修复的缺陷

| 编号 | 级别 | 问题 | 修复 |
| --- | --- | --- | --- |
| F-01 | P1 | `GET /api/mcp-tokens` 返回的 `scopes` 仅包含 `article:write`/`article:read`，缺少 `image:read`/`image:write`，与令牌权限模型及文档不一致 | 修正 `server/internal/httpapi/auth.go`，补齐 4 个权限范围；`auth_test.go` 增加断言 |
| F-02 | P2 | `DELETE /api/uploads/{name}` 删除物理文件后忽略 `DeleteUploadMeta` 错误，可能静默留下元数据脏数据 | 返回 500 并记录错误，不再 `_ =` 吞掉 |
| F-03 | P2 | 文档中 MCP 请求体上限存在 16MB/20MB 不一致，权限列表与当前 4 个 scope 不一致 | 统一为 20MB 并补齐 `image:read`/`image:write`（`AGENTS.md`、`docs/api.md`、`docs/data-model.md`、`docs/architecture.md`、`docs/security.md`、`docs/handover.md` 同步） |

### 2.3 剩余功能注意项

- 浏览器自动化仅覆盖 Chromium（Playwright 默认）；Safari/WebKit 的剪贴板路径（`writeRichClipboard`）仍依赖实现兜底与人工验证。
- MCP 绘图工具（绘制/写入绘图）按方案 B 暂缓，当前绘图功能仅 Web 端与 REST 可用。
- 完整公众号备份已确认不做；图片素材与头像需手工归档 `uploads/`、`avatars/`。

## 3. 安全审计

### 3.1 已验证的安全控制

- **认证与会话**
  - bcrypt（默认 cost），密码 8–128 字符；首次初始化检查与事务二次校验；登录不存在用户执行 dummy bcrypt
  - 登录/初始化每 IP 限流（内存，5 分钟 10 次）
  - JWT HS256、7 天过期、`iss=moge`、`token_version` 改密失效；`VerifyJWT` 回查用户存在
  - Cookie `HttpOnly`、`SameSite=Lax`、HTTPS/`X-Forwarded-Proto: https` 时 `Secure`
- **跨源与 CSRF**
  - `originGuard`：回环模式校验 `Host` 为回环；`-allow-public` 严格校验 `Origin` 与 `Host` 同源；拒绝 `cross-site`、未知 `Sec-Fetch-Site` 与无 Origin 的 `same-site` 写请求；拒绝 `Origin: null`
- **CSP 与响应头**
  - `script-src 'self'`、`object-src 'none'`、`base-uri 'self'`、`frame-ancestors 'none'`；`X-Content-Type-Options: nosniff`、`X-Frame-Options: DENY`、Referrer-Policy、Permissions-Policy
  - 生产单二进制 E2E 确认 0 条 CSP 报错、0 个外部网络请求（核心/绘图流程）
- **XSS 与内容净化**
  - 文章/模板预览统一经过 `renderMarkdown` → DOMPurify，移除 script/iframe/form 等标签与 `on*`/`srcdoc`/`formaction`，清理危险 CSS
  - 模板预览与编辑器预览均只接收净化后 HTML；Mermaid `securityLevel: 'strict'`
  - 绘图导入经 `normalizeExcalidrawScene` 的 `restore` 校验，损坏文件拒绝；iframe/embeddable 禁用
- **上传与路径**
  - 图片/头像按内容 MIME 仅允许 PNG/JPG/GIF/WEBP，大小限制（图片 10MB、头像 5MB、缩略图 8MB）
  - 上传文件名服务端生成 + 白名单正则；静态 `/uploads/*`、`/avatars/*` 拒绝目录穿越；文章/绘图 ID 使用严格 `ValidID`
- **MCP 权限**
  - 令牌 `mg_pat_` 仅存 SHA-256 哈希与前缀；`drawing` 未授权；4 个 scope 白名单
  - `account_ids` 缺省仅授权 `default`，显式 `["*"]` 才全量；工具层通过 `AllowsAccount` 与按账号 Store 隔离；`upload_image` 仅接受 base64、解码 ≤10MB、内容 MIME 校验，拒绝本地路径/远程 URL
  - MCP 请求体上限 20MB；令牌过期校验与 `last_used_at` 节流
- **备份导入**
  - 导入前生成安全快照（保留 20 份）；zip ≤512MB、条目 ≤5000、解压总量/单文件限制；路径校验防止穿越
  - 默认不覆盖全局配置；只有显式 `restore_config=1` 才替换；替换 presets/settings 事务化
- **错误与输出**
  - 5xx 统一返回通用提示并写日志；未知 API 返回 JSON 404/405
  - 生产 `auth.db` 不进入备份包；日志未打印密码/令牌明文

### 3.2 残余风险（不阻断上线，建议后续处理）

| 编号 | 级别 | 风险 | 建议 |
| --- | --- | --- | --- |
| S-01 | 低 | `/uploads/*`、`/avatars/*` 公开访问，仅依赖随机不可猜测文件名 | 公网部署时由反向代理增加访问控制或改用签名 URL |
| S-02 | 低 | 数据目录/文件默认权限 0755/0644，多用户主机其他本地用户可读 | 共享主机上收紧为 0700/0600 |
| S-03 | 低 | CSP `style-src` 允许 `'unsafe-inline' https:`，编辑器默认高亮主题仍引用 bootcdn 远程 CSS；`img-src` 允许 http/https 可能导致预览外链图片泄露访问信息 | 评估将 highlight.js 主题本地化并收窄 `style-src`；公网如需严格隐私可在反代层限制外链 |
| S-04 | 低 | CSS 清理基于正则（`cleanCssText`），未完全解析 CSS 转义；DOMPurify 已阻断脚本与事件属性 | 保持 DOMPurify 为唯一渲染入口；如担心 CSS 逃逸可改用 CSS AST/白名单 |
| S-05 | 低 | 登录限流为进程内按 `RemoteAddr` 内存 Map，反代后所有用户共用同一 IP；无持久化 | 公网部署在反代/网关按真实 IP 限流，并考虑清理过期条目 |
| S-06 | 低 | MCP/已登录写接口无额外频控；MCP 令牌持有者可高频调用 | 公网入口在网关层加限流 |
| S-07 | 低 | `/api/auth/status` 返回管理员用户名用于登录页预填；登录响应 JSON 仍包含 token（兼容脚本） | 单管理员本地工具可接受；公网部署可考虑关掉用户名预填与 JSON token 返回 |
| S-08 | 低 | 公网 HTTPS 由反代终止，应用未设置 HSTS | 反代配置 HSTS、强制 HTTPS、限制管理入口 |

## 4. 性能审计

### 4.1 现有优化

- 路由全部懒加载；Excalidraw、Mermaid、Prettier、Markdown 渲染拆分为独立 chunk；生产包由 Go gzip 中间件压缩
- 文章列表 ≥3 字使用 FTS5 + `bm25()` 分页；短词回退 LIKE 含正文
- 每账号 Store 按需打开，打开时互不阻塞；账号文章数直接统计文件，避免打开所有索引库
- 编辑器：CSS 解析缓存、每次渲染独立 Marked 实例、组件围栏结果 LRU 缓存（200 条，引用模式绕过）、正文输入预览 120ms 防抖
- 图片分组计数基于 `upload_meta` 聚合；MCP `last_used_at` 写库节流；绘图缩略图/历史版本为派生/按需归档数据

### 4.2 主要性能观察

当前构建产物（`web/dist`，未经 gzip 的 JS 原始大小）：
- 首屏入口约 765 KB；兼容性/公共 chunk 约 1.78 MB（按路由/按需共享）
- 编辑器渲染 `markdownEngine` 约 1.32 MB（懒加载）；Excalidraw 约 1.02 MB（仅绘图/导出快照按需加载）
- CSS 约 72 KB + 139 KB（Excalidraw 独立样式懒加载）

剩余性能债务（不阻断单机上线）：

| 编号 | 级别 | 观察 | 建议 |
| --- | --- | --- | --- |
| P-01 | P2 | `GET /api/uploads` 每次全量扫描 `uploads/` 目录与 `upload_meta`，返回全部图片，无分页/虚拟滚动 | 图片量增大时增加分页或虚拟列表，必要时在路由层缓存目录列表 |
| P-02 | P2 | `Store.Reindex()` 在每次 `Store.Open()` 启动时读取全部文章并扫描 `drawings-trash/`、`.history/` 元数据；大数据量首次打开会慢 | 评估仅索引差异/延迟后台重建；保留手动重建索引入口 |
| P-03 | P2 | 文章保存/读取每次经过认证与账号中间件会查询 SQLite；单 SQLite 连接串行化写请求 | 本地单用户可接受；高并发部署时考虑缓存账号信息/连接池优化 |
| P-04 | P2 | 编辑器 120ms 防抖后仍在主线程执行 marked + DOMPurify；长文初次渲染或大文档粘贴仍可能卡顿 | 后续可评估 Web Worker 渲染或增量 Markdown 解析 |
| P-05 | P2 | 绘图保存同步归档历史版本并裁剪；32MB 大场景自动保存会产生明显 I/O | 保持当前上限；大场景可考虑异步归档/压缩历史版本 |
| P-06 | P3 | 备份导入导出在数据目录下生成临时文件（最大 512MB），需要足够磁盘空间 | 部署前确认磁盘余量并监控 `.safety-*.zip` 清理 |
| P-07 | P3 | Excalidraw 0.18.1 仍对内置旧 Radix 依赖产生 React 19 peer warning，生产构建耗时偏高 | 继续观察，升级单独评估并回归 |

## 5. 上线前检查清单

- [ ] 确认发布版本号：当前 `develop` 领先 `main` / `v1.2.0`（ESLint/Prettier、E2E、图片库拆分、编辑器 M3、文档与本次审计修复尚未发布）；需要发布时按 `docs/release.md` 递增版本、合并 `main`、打 Tag
- [ ] 生产运行使用 `GET /api/health` 验证 `version` 与 `spa_served`
- [ ] 公网部署置于 HTTPS 反向代理后，显式使用 `-allow-public`，配置 HSTS、真实 IP 限流与访问控制
- [ ] 保护数据目录权限（建议 0700/0600）与 `.safety-*.zip` 备份策略；图片素材/头像手工归档
- [ ] 重新构建单二进制（前端 `pnpm -C web build` → 复制到 `server/internal/webapp/dist` → `go build`），确认生产 CSP 无报错、无外部请求
- [ ] 在目标浏览器（Chrome/Edge/Safari/Firefox）进行一次人工冒烟：登录、文章编辑、复制到公众号、图片库、绘图编辑器、备份导入、MCP 客户端连接
- [ ] 清理开发机本地 `data/` 中的测试数据，使用全新生产数据目录初始化管理员密码

## 6. 审计结论

- **无 P0/P1 未修复安全漏洞，无阻断上线功能缺陷**。
- 本次修复 1 个 P1 功能契约问题（令牌列表 scopes 缺失 image 权限）与 1 个 P2 数据一致性错误处理问题，并统一文档口径。
- 自动化验证覆盖核心、绘图与安全响应头/CSP/XSS 链路，当前 `develop` 可作为最终上线候选；正式发布前需按版本流程打 Tag 并完成上面的部署检查清单。
