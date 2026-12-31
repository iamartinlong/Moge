# 安全设计与审计修复

## 1. 威胁模型

默认场景是本机单用户工具（仅监听回环地址）。主要风险面：

1. 浏览器页面被跨站利用（CSRF / DNS rebinding）
2. 内容注入：文章正文来自 MCP/AI 或导入备份，可能在管理员页面执行脚本（存储型 XSS）
3. 访问令牌泄露或权限过大（MCP 可写文章）
4. 公网/局域网暴露（`-allow-public`）下的认证暴力尝试、DoS、大请求体/压缩炸弹
5. 数据完整性与误操作（备份覆盖全局配置、账号删除、迁移失败）

## 2. 认证与会话

- 管理员密码使用 bcrypt（默认 cost），要求 8-128 字符；首次启动 `Setup` 仅允许一次
- `/api/auth/setup`：先检查用户表是否为空再做 bcrypt，避免已初始化后重复触发昂贵哈希；独立限流（10 次/5 分钟/IP）
- `/api/auth/login`：不存在用户时执行 dummy bcrypt 比较，降低用户名枚举时间差；登录限流 10 次/5 分钟/IP
- JWT：HS256，`iss=moge`，7 天过期，`token_version` 校验；改密后递增版本，旧 JWT 立即失效
- Cookie：`moge_token`，`HttpOnly`、`SameSite=Lax`、`Path=/`，HTTPS（含 `X-Forwarded-Proto: https`）时加 `Secure`
- 登录响应仍兼容返回 `token` 字段供 Bearer 脚本使用；浏览器端仅依赖 HttpOnly Cookie，不落 localStorage
- 管理员用户名在 `/api/auth/status` 返回用于登录页预填（单管理员本地工具；公网部署可自行权衡）

## 3. 跨站请求防护

- 所有请求经过 `originGuard`：
  - 回环模式：要求 `Host` 为回环名，写请求校验 `Sec-Fetch-Site`/`Origin`（允许本机回环来源，包括 Vite 开发页）
  - `-allow-public` 模式：任何写请求若带 `Origin`，必须与 `Host` **严格同源**（同 scheme + host:port）；`same-site` 兄弟子域不再放行
  - 浏览器标记 `Sec-Fetch-Site: cross-site` 或未知值直接拒绝；无 Origin 的 `same-site` 写请求拒绝
  - 本机脚本（curl，无 Origin/Sec-Fetch 头）放行
- 会话 Cookie `SameSite=Lax` 作为第二道防线

## 4. XSS 与内容安全

### 4.1 Markdown 预览净化（已修复）

- 文章正文可能来自 MCP（AI）或备份导入，属于不可信输入
- `renderMarkdown` 输出经过 **DOMPurify** 净化：
  - 移除 `script/iframe/object/embed/form/input/button/textarea/select/option/link/meta/base`
  - 移除 `on*` 事件属性、`srcdoc`、`formaction` 等危险属性
  - 清理 `style` 标签与内联 `style` 中的 `@import`、`expression()`、`javascript:`、`behavior:`、`-moz-binding`
  - 链接 `target` 自动补 `rel="noopener noreferrer"`
- 预览区 `dangerouslySetInnerHTML` 只接收净化后的 HTML

### 4.2 CSP 与安全响应头

全局中间件为所有响应设置：

```text
Content-Security-Policy:
  default-src 'self';
  script-src 'self';
  style-src 'self' 'unsafe-inline' https:;
  img-src 'self' data: blob: https: http:;
  font-src 'self' data:;
  connect-src 'self';
  worker-src 'self' blob:;
  object-src 'none';
  base-uri 'self';
  frame-ancestors 'none'

X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
```

- `index.html` 中 MathJax 配置已拆为外部文件 `/assets/mathjax-config.js`，满足 `script-src 'self'`，避免 CSP 拦截或被迫开放 `unsafe-inline` 脚本
- 样式主题与代码高亮需要 `style-src 'unsafe-inline' https:`
- 生产构建已验证 CSP 下 Mermaid 动态渲染正常

## 5. 请求面与拒绝服务防护

| 防护 | 值/机制 |
| --- | --- |
| HTTP Server 超时 | `ReadHeaderTimeout=5s`、`ReadTimeout=5m`、`WriteTimeout=10m`、`IdleTimeout=2m`、`MaxHeaderBytes=1MB` |
| JSON 请求体 | `io.LimitReader` 32MB |
| 备份导入 | 请求体 `MaxBytesReader`（zip 512MB + 16MB 边界），先限制再解析 multipart；zip 条目 ≤5000、解压总大小 ≤512MB、单条目 ≤64MB |
| 图片上传 | 10MB，服务端按内容 MIME 检测仅允许 PNG/JPG/GIF/WEBP |
| 头像上传 | 5MB，同样内容类型检测 |
| MCP | 请求体限制 20MB（`POST /mcp` 使用 `MaxBytesReader`） |
| 登录/初始化 | 每 IP 10 次/5 分钟的内存限流 |
| 批量图片操作 | 名称去重，单次数量 ≤10000 |

## 6. 输出与错误处理

- `writeErr` 对 4xx 返回业务错误信息；**5xx 统一返回「服务器内部错误」**，详细错误只写服务端日志，避免泄露 SQL/文件路径
- 未知 `/api/*` 返回 JSON 404；不支持方法 JSON 405
- 敏感文件 `auth.db` 不进入任何备份包；访问令牌只存哈希

## 7. 文件与路径安全

- 文章 ID 校验 `^[0-9A-Za-z_-]{6,64}$`；上传文件名为服务端生成 16 位十六进制 + 白名单扩展名；头像文件名 `账号ID-随机ID.ext` 匹配严格正则
- 静态图片/头像路径使用白名单正则，拒绝目录穿越
- 旧 `/uploads/<name>` 兼容路径也只接受合法文件名

## 8. 数据安全

- 旧版迁移：样式/设置迁移事务化；目录移动完成后再插入 `accounts` 行；错误显式处理并可重试
- 删除公众号采用归档目录；数据库删除失败时尝试恢复目录；禁止删除最后一个账号
- 备份导入默认**不覆盖**全局样式方案/设置，需显式 `restore_config=1`；替换操作事务化
- 导入前保留安全快照（最近 20 份）
- 样式方案 `built_in` 只能由服务端维护；文章状态白名单校验

## 9. 残余风险与后续建议

| 项 | 说明 | 建议 |
| --- | --- | --- |
| 静态图片/头像公开访问 | `/uploads/*`、`/avatars/*` 无需登录，仅依赖随机文件名（不可猜测） | 公网部署依赖反向代理访问控制或后续增加签名 URL |
| 数据文件权限 | 数据目录 0755、文件 0644，多用户主机其他本地用户可读 | 共享主机上收紧为 0700/0600 |
| CSP `style-src` 允许 https 与 inline | 兼容主题/外部代码高亮 CSS | 如需更严格可本地化代码高亮主题并收窄来源 |
| 前端工程化 | 已接入 ESLint/Prettier、`core_mvp.py` 与 `drawings_mvp.py` 并纳入 CI | 保持 CI 绿灯，新增功能同步补充 E2E |
| 备份不含图片/回收站 | 跨环境恢复后图片引用失效 | 已确认不提供完整备份（2026-12-31）；图片素材按需单独备份 `data/accounts/<id>/uploads/` |
| MCP 令牌无额外频控 | 持有有效令牌可高频调用 | 公网场景在网关层加限流 |
| 单 SQLite 连接/账号 | 写请求串行；已对 last_used_at 做节流 | 大量并发时可分库/连接池优化 |
| 登录页暴露管理员用户名 | `/api/auth/status` 返回 username 用于预填 | 公网部署可通过配置关闭返回 |
