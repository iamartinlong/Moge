# 关键设计决策记录（ADR 摘要）

## ADR-001 多公众号工作区使用「全局应用库 + 每账号目录」

- 决策：`data/app.db` 保存公众号注册表、全局样式方案与设置；每公众号数据放 `data/accounts/<id>/`（articles/trash/uploads/index.db）；`data/auth.db` 全局保存管理员与令牌。
- 理由：最大化复用围绕单数据目录设计的 `store`，天然隔离备份/回收站/图片，避免单库多租户过滤遗漏。

## ADR-002 样式方案与设置为全局共享，文章/回收站/图片按公众号隔离

- 决策：公众号是内容隔离边界；样式方案、系统设置、管理员、MCP 接入跨公众号共享。
- 理由：排版风格与站点配置是同一作者/团队的公共资产；用户明确选择全局共享。

## ADR-003 微信公众号上下文通过 `X-Account-Id` 请求头传递

- 决策：不使用服务端全局“当前公众号”；所有业务请求由前端自动带 `X-Account-Id`，缺失时回落默认公众号。
- 理由：避免多标签页/并发请求串数据；兼容旧脚本。

## ADR-004 删除公众号采用归档而非物理删除

- 决策：删除时目录移入 `data/archived-accounts/<id>-<时间>/` 并写 `account.json`，禁止删除最后一个公众号，同时清理令牌授权。
- 理由：误删可恢复；归档数据可人工重新导入。

## ADR-005 MCP 访问令牌授权多个公众号，最小权限默认 `default`

- 决策：令牌 `account_ids` 可为 `["*"]` 或列表；未指定/空列表默认 `["default"]`；工具可选 `account_id`，留空选默认或第一个被授权账号。
- 理由：满足 AI 跨公众号操作需求，同时避免遗漏字段导致默认拿到全站权限。

## ADR-006 文章 Markdown 为唯一真相源，SQLite 索引可重建

- 决策：文章正文与元信息写 `articles/<id>.md`；索引存 `index.db`，启动 Reindex 自愈。保存先原子写文件再更新索引。
- 理由：数据可读、可迁移、抗索引损坏；FTS 索引可随文件重建。

## ADR-007 图片物理文件名不可变，重命名只改显示名

- 决策：上传时生成随机物理文件名，URL 为 `/uploads/<account_id>/<name>`；重命名只更新 `upload_meta.display_name`。
- 理由：保证文章 Markdown 中已引用的图片地址长期有效；旧 `/uploads/<name>` 回落默认账号兼容历史内容。

## ADR-008 图片库按公众号分组，支持关键字与批量操作

- 决策：每组数据存于账号 `index.db` 的 `upload_groups`/`upload_meta`；关键字用于前端图片搜索；删除分组仅移回未分组不删图片。
- 理由：分组是轻量元数据，不移动物理文件；误操作可逆。

## ADR-009 备份默认只还原当前公众号文章，全局配置需显式勾选

- 决策：备份包包含文章与全局配置快照，但导入默认仅写文章；`restore_config=1` 时才事务化替换全局 presets/settings；导入前自动留安全快照。
- 理由：避免单账号备份导入悄悄覆盖所有公众号共享的全局样式/设置。

## ADR-010 编辑器预览必须经过 DOMPurify 净化并配合 CSP

- 决策：渲染管线输出统一净化；CSP 限制 `script-src 'self'`；MathJax 配置外置文件；主题/CSS 内联需 `style-src 'unsafe-inline'`。
- 理由：正文来自 MCP/导入备份属于不可信输入，存储型 XSS 可窃取或操纵管理员会话；双重防护避免单点失效。

## ADR-011 前端下拉统一使用 Radix Select 封装，不混用原生 select

- 决策：`components/ui/select.tsx` 封装 shadcn 风格 Select；移除旧原生 `<select>`。
- 理由：统一视觉、键盘导航、无障碍与弹出层体验。

## ADR-012 前端构建产物内嵌进单一 Go 二进制

- 决策：`web/dist` 复制到 `server/internal/webapp/dist` 后 `go:embed`；`.gitkeep` 入库、产物不入库。
- 理由：分发简单，双击即可运行；减少生产环境静态资源部署依赖。

## ADR-013 本地开发前后端分离，生产单进程同源

- 决策：开发使用 Vite 5174 + Go 8199 代理；生产单二进制同源提供 SPA 与 API。
- 理由：开发热更新体验好；生产避免 CORS 并简化 CSP/Origin 校验。

## ADR-014 安全默认回环监听，公网需显式 `-allow-public`

- 决策：默认只监听 `127.0.0.1` 并校验 Host/回环；开放局域网/公网需显式参数，写成严格同源 Origin 校验。
- 理由：本地工具默认不应把文章与令牌暴露到网络。

## ADR-015 图片库交互：搜索原地展开、选中浮动条置顶

- 决策：搜索默认只显示图标，点击在同一容器宽度过渡展开为内嵌图标输入框；选中状态条浮于图片卡片顶部居中，带从上到下淡入动画，按钮紧凑 24px。
- 理由：保持列表空间稳定、减少视觉噪音，同时让批量操作随时可见。

## ADR-016 路由懒加载与重依赖动态导入

- 决策：所有页面 `React.lazy`；Mermaid、Prettier 插件动态 `import()`；Go 启用 gzip。
- 理由：将首屏主包从约 3.6MB 降至约 710KB，非编辑器页面无需加载编辑器重依赖。

## ADR-017 产品命名统一为 MOGE / moge

- 决策：新仓库中的产品标识统一使用 `MOGE` / `moge` 命名；旧名称 `weditor` / `superweditor` 仅保留在历史仓库名说明中。
  - 二进制与 Release 产物：`moge.exe`、`moge-windows-amd64.exe`、`moge-linux-amd64`
  - 后端入口：`server/cmd/moge`
  - Go module：`github.com/iamartinlong/Moge/server`
  - 环境变量：`MOGE_DATA`、`MOGE_API`、`MOGE_BIN`
  - 前端包名：`moge-web`
  - Cookie：`moge_token`
  - 浏览器存储/事件：`moge-*`、`moge:unauthorized`
- 兼容性影响：
  - 数据目录结构不变（`data/app.db`、`data/auth.db`、`data/accounts/...`），已有文章与配置完整保留
  - Cookie 名称变化会使现有登录态失效，升级后需重新登录
  - localStorage 键名变化会重置前端偏好（主题、侧栏折叠、分栏比例、手机预览宽度、当前公众号选择）
- 理由：避免旧产品名 `weditor` 出现在可执行文件、Release 下载项、Cookie、日志、文档和开发者配置中，统一品牌识别。

## ADR-018 绘图模块采用 Excalidraw 自托管 + 场景文件为真相源

- 决策：绘图以每账号 `drawings/<id>.excalidraw` 为内容真相源，`index.db` 的 `drawings` 表只保存标题、版本与统计；缩略图是派生数据。编辑器固定 `@excalidraw/excalidraw@0.18.1`，字体全部自托管并过滤 FontFace 的 esm.sh 兜底源，生产 CSP 不允许 `unsafe-eval` 时 SVG 导出不内嵌字体。浏览器后退通过 data router `useBlocker` 先保存再离开。
- 理由：与文章文件真相源和公众号隔离一致；避免 CSP/离线环境依赖 CDN；防止多标签页覆盖与浏览器后退丢失修改。

## ADR-019 备份范围不包含回收站/图片库/头像

- 决策（2026-12-31）：不提供包含图片库、回收站、头像的「完整公众号备份」。当前备份（`moge/2`）保持为**当前公众号活动文章 + 活动绘图场景 + 全局样式方案/设置快照**；回收站、绘图回收站、绘图历史版本、图片库、头像与访问令牌继续不进入备份。
- 理由：图片库与头像体积大且属于可另行归档的素材；回收站与历史版本是暂存/派生状态，不应随备份跨环境传播；如需迁移图片素材，直接备份 `data/accounts/<id>/uploads/` 与 `data/avatars/` 即可。
