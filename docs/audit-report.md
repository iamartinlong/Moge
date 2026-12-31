# 全量审计报告与整改记录（2026-12-28）

## 1. 审计范围

对 `server/`（Go 后端）、`web/src/`（React 前端）、SQLite 存储、认证与 MCP、上传/备份流程、开发与构建脚本进行功能、安全、性能、编码架构四个维度的审计。

基线：`go test ./...`、`go vet ./...`、`pnpm typecheck`、`pnpm build` 均通过。

## 2. 已完成的整改

### 安全

| 项 | 整改内容 |
| --- | --- |
| 存储型 XSS | Markdown 预览接入 DOMPurify 白名单净化（移除 script/iframe/on* 等、清理危险 CSS）；清理 `dangerouslySetInnerHTML` 入口 |
| CSP 与安全头 | 全局中间件设置 CSP、nosniff、X-Frame-Options、Referrer-Policy、Permissions-Policy；MathJax 内联配置拆为 `/assets/mathjax-config.js` 外链脚本 |
| 公网 CSRF | `originGuard` 在公网模式严格校验 Origin 与 Host 同源，`same-site` 兄弟子域不再直接放行；未知 Sec-Fetch-Site 值拒绝 |
| 初始化/登录 DoS | `/api/auth/setup` 先检查初始化状态再 bcrypt，并增加独立限流；登录不存在用户执行 dummy bcrypt 比较 |
| 请求限制 | HTTP Server 补充读/写/空闲超时与头大小限制；MCP 限制 16MB 请求体；导入在解析 multipart 前加 MaxBytesReader |
| 令牌最小权限 | 未指定 `account_ids` 的 MCP 令牌默认仅授权 `default`；`AllowsAccount` 空列表拒绝 |
| 错误信息 | 5xx 统一返回通用错误并记录日志，不暴露 SQL/路径；未知 API 返回 JSON 404 |
| 其他 | 令牌 `last_used_at` 写入节流（1 分钟）；移除旧头像/清理令牌失败的静默忽略改为日志 |

### 功能与数据一致性

| 项 | 整改内容 |
| --- | --- |
| 关闭前保存 | `beforeunload` 最终保存请求补充 `X-Account-Id`，避免跨公众号写错或丢失 |
| 备份导入配置覆盖 | 默认只导入当前公众号文章，不覆盖全局样式方案/设置；新增 `restore_config=1` 显式恢复选项与前端复选框 |
| 事务与迁移 | `ReplacePresets`/`ReplaceSettings` 事务化；旧版迁移事务化并完成后再写账号记录，错误显式处理 |
| 删除账号 | 数据库删除失败时尝试回滚归档目录；令牌清理失败记录日志 |
| 样式方案与状态 | `built_in` 由服务端维护；文章状态白名单校验；相关校验错误返回 400 |
| 短词搜索 | 文章表新增 `body` 列，1-2 字查询可检索正文；≥3 字继续 FTS5 |
| 其他 | Markdown 以 `---` 开头且未闭合时按纯正文解析；多标签页账号切换通过 `storage` 事件同步；图片批量操作去重与数量上限 |

### 性能

| 项 | 整改内容 |
| --- | --- |
| 首屏体积 | 路由懒加载 + Mermaid/Prettier 动态加载；入口 JS 约 3.6MB → 约 710KB |
| 传输压缩 | chi Compress gzip 中间件（静态资源与 JSON） |
| 搜索 | FTS 改为 JOIN + `ORDER BY bm25()` 分页，去掉二次全量查询与 O(n²) 排序 |
| 账号读取 | 文章数直接统计 md 文件，不为计数打开所有 Store/Reindex；每账号打开锁替代全局锁持有 |
| 图片分组计数 | 从 `upload_meta` 聚合，避免重复目录扫描；前端操作后静默刷新 |
| MCP | `last_used_at` 节流写库 |

### 测试

新增回归测试覆盖：安全响应头与 JSON 404、导入配置默认不覆盖/显式恢复、短词正文搜索、非法文章状态、公网 same-site Origin 校验、令牌默认授权 `default`、历史域名/迁移/账号隔离/上传分组等既有测试全部通过。

## 3. 暂未实施 / 后续计划

| 项 | 说明 | 建议 |
| --- | --- | --- |
| 图片库大组件拆分 | `ImageLibraryModal.tsx` 仍承担搜索/分组/多选/预览/弹窗 | 拆分为 hooks 与独立弹窗组件 |
| 遗留双持久化 | `store` 仍保留每账号 presets/settings 表与旧方法 | 规划移除或明确标为废弃兼容层 |
| 前端工程化 | 无 ESLint/Prettier 检查脚本与前端自动化测试进仓库 | 接入 ESLint/Prettier、Playwright 冒烟/回归用例并纳入 CI |
| 完整备份 | 备份仍不包含图片库、回收站、头像 | 2026-12-31 已确认不需要：保持当前备份范围，图片素材按需手动备份 |
| 图片库规模化 | 全量返回图片列表、无虚拟列表 | 分页/虚拟滚动与缩略图 |
| 编辑器预览性能 | 每次输入同步渲染 + CSS/主题重建 | 渲染 debounce、缓存 CSS 解析、Web Worker |
| 剩余低风险项 | 公开静态图片、数据文件权限、登录页用户名暴露等 | 见 [security.md](./security.md) 第 9 节 |
