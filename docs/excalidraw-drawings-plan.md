# 绘图模块（Excalidraw）技术方案

> 状态：一期 MVP 已合入 Moge 主仓并通过复审；二期 M1（导出到图片库与验证收口）、M2（文章内插入绘图）、M3（绘图回收站）、M4（绘图历史版本）、M5（绘图模板）已完成（2026-12-30）；后续开发以 Moge 仓库为准
> 合入记录：2026-12-30 从 `Super.Weditor.Web` 的 `feature/just-front`（原提交 `a2a2a9b` / `d5424c3` / `c126128`）迁移适配到 Moge `main`，保留 Moge 较新的 MCP、编辑器组件等变更
> 日期：2026-12-29
> 审计报告：[excalidraw-drawings-audit.md](./excalidraw-drawings-audit.md)
> 交接文档：[handover.md](./handover.md) / [worklog.md](./worklog.md)
> 范围：本文定义方案与实施清单；一期不包含文章内直接插入绘图、绘图回收站和实时协作。

## 实施记录（2026-12-29）

一期 MVP 已按本文完成，实际落地与验证情况：

- 依赖固定为 `@excalidraw/excalidraw@0.18.1`；编辑器路由懒加载，CSS 与字体不进入首屏包。
- `web/scripts/copy-excalidraw-assets.mjs` 在 `dev` / `build` 前复制自托管字体到 `web/public/excalidraw-assets/fonts`，生成目录不入库。
- 后端完成 `drawings` 表、场景文件原子写、乐观锁版本冲突、缩略图、复制、重命名（`PATCH /api/drawings/{id}`）和备份 `moge/2` 打包/恢复。
- 前端完成侧边栏「绘图」入口、管理页（新建/搜索/重命名/复制/删除/导入）、全屏编辑器（中文、主题同步、自动保存、`Ctrl/Cmd+S`、离开前保存、冲突重新加载、PNG/SVG/`.excalidraw` 导出）。
- 已通过：`go test ./...`、`pnpm typecheck`、`pnpm build`、单二进制构建，以及生产 CSP 下的 Playwright 端到端验证。
- 端到端验证覆盖：新建绘图、画矩形、中文文字、自动保存、生成缩略图、修改标题、导出 `.excalidraw` / PNG、导入 `.excalidraw`、重命名、复制、删除、重新打开、双标签页版本冲突与重新加载、深色主题；控制台零 CSP 报错，零外部网络请求。
- 本地提交：`a2a2a9b feat(drawings): 新增 Excalidraw 绘图模块一期 MVP`。
- 初审记录：`a2a2a9b` 之后审计结论为有条件通过（A-01 浏览器后退、A-02 缩略图重建口径、A-03 测试/文档证据、A-04 导入校验）。
- 复审处理：已迁移 `createBrowserRouter` 并用 `useBlocker` 修复浏览器后退保存；导入前使用 `restore` 规范化并拒绝损坏文件；备份恢复/打开无缩略图绘图时自动重建缩略图；新增 413、损坏/超限备份单测，并纳入 `scripts/e2e/drawings_mvp.py` 浏览器回归。SVG 导出改为不内嵌字体，避免 `unsafe-eval` CSP 报错。
- 复审结论：`docs/excalidraw-drawings-audit.md` 复审为**通过**；仍未直接自动验证的项继续在清单中保持未勾选。
- 实际验证中发现的额外坑：Excalidraw 在构造 `FontFace` 时会把 `https://esm.sh/@excalidraw/...` 作为兜底源追加在本地源之后，而 Chromium 会先尝试最后一个源，导致 CSP 控制台报错后才回退本地。实现已在 `web/src/lib/excalidrawAssets.ts` 中对 `FontFace` 构造做窄包装，剔除该兜底源；字体全部从本站 `/excalidraw-assets/` 加载。

## 1. 结论与目标

**可行，采用官方 `@excalidraw/excalidraw` 嵌入，不自研画布。**

目标是在墨格 MOGE 中增加一个按公众号隔离的绘图模块：

- 侧边栏增加「绘图」入口，进入绘图管理页
- 支持新建、搜索、重命名、复制、删除、导入 `.excalidraw` 和导出
- 进入独立全屏的 Excalidraw 编辑器，支持自动保存、显式保存、冲突保护和缩略图
- 绘图纳入现有账号隔离、单二进制构建和导入/备份链路
- 完全离线可用，不依赖 Excalidraw CDN

### 一期范围

- 绘图管理页与菜单入口
- 空白新建、`.excalidraw` 导入、导出 `.excalidraw` / PNG / SVG
- Excalidraw 中文编辑器和主题同步
- 场景保存、版本冲突检测、自动保存、缩略图
- 按公众号隔离存储与接口鉴权
- 备份包打包/恢复绘图、导入前安全快照包含绘图

### 不在本期范围

- 把绘图直接插入文章或导出到图片库（二期候选）
- 绘图回收站、历史版本（二期候选）
- 多人实时协作、云端账号登录
- 针对手机端的完整编辑适配
- MCP 绘图工具

## 2. 可行性基线

### 2.1 依赖与项目匹配度

当前项目：React 19.3、Vite 8、TypeScript 7、React Router 7、pnpm 9；后端 Go + SQLite，前端产物通过 `go:embed` 内嵌进单二进制。

Excalidraw 稳定版：**`0.18.1`，MIT 协议**。

| 检查项 | 结论 | 说明 |
| --- | --- | --- |
| React 19 | 可行 | 官方 peer dependencies 明确支持 `^19.0.0` |
| 安装 | 有警告但可完成 | pnpm 9 会对 Excalidraw 内部旧版 Radix 依赖输出 unmet peer 警告；安装可完成。不要直接强制覆盖依赖版本，先做真实渲染验证 |
| 类型与构建 | 基本可行 | 提供 TS 类型和 `index.css`；项目已开启 `skipLibCheck`。固定精确版本 `0.18.1`，避免 0.18 之后的破坏性变更 |
| 包体积 | 可接受，但必须懒加载 | 编辑器 JS 约 2.7 MB（gzip 约 1 MB）、CSS 约 141 KB；字体目录约 12.5 MB。只能进入编辑器路由后加载，不能进入首屏包 |
| 布局 | 需要独立全屏路由 | Excalidraw 要求父容器有明确高度；现有 `AppShell` 主区域有最大宽度和内边距，不适合直接嵌入 |
| 后端 | 高度契合 | 可复用 `requireAuth`、`withAccount`、`X-Account-Id`、公众号独立目录、原子写文件和备份机制 |
| 持久化 | 需要自建 | Excalidraw 组件只负责编辑与导出，场景存储、缩略图、权限和冲突处理由本项目实现 |

### 2.2 必须遵守的 Excalidraw 集成约束

1. 引入 `@excalidraw/excalidraw/index.css`。
2. Excalidraw 根容器、编辑器窗口和挂载节点都必须有确定高度，否则画布空白。
3. 场景通过 `onChange(elements, appState, files)` 获取，使用 `serializeAsJSON(elements, appState, files, "local")` 生成标准场景 JSON。
4. 初始加载使用 `initialData`，在场景取回后再挂载编辑器，避免初始数据触发一次“已修改”保存。
5. 只持久化必要 `appState`（背景色、网格状态、网格大小等），不保存选区、弹窗、协作信息、窗口尺寸等易变状态。
6. 不把 Excalidraw 内置的“打开本地文件 / 保存到本地文件”作为业务保存入口，统一由系统顶栏处理保存与导出。

### 2.3 CSP 与离线字体（关键风险）

现有 `server/internal/httpapi/router.go` 设置的安全头：

- `script-src 'self'`
- `font-src 'self' data:`
- `connect-src 'self'`
- `img-src 'self' data: blob: https: http:`
- `worker-src 'self' blob:`

Excalidraw 默认从 CDN 加载字体，会被 `font-src` 和 `connect-src` 拦截。实施时必须：

1. 将 `node_modules/@excalidraw/excalidraw/dist/prod/fonts` 的全部内容复制到前端静态目录，例如 `web/public/excalidraw-assets/`。
2. 推荐增加复制脚本并在 `predev` / `prebuild` 执行，生成目录加入 `.gitignore`，避免手工拷贝和版本库膨胀。
3. 在打包后的模块代码中、加载编辑器之前设置：

   ```ts
   window.EXCALIDRAW_ASSET_PATH = '/excalidraw-assets/'
   ```

4. 不能用 `index.html` 内联脚本设置，因为 `script-src 'self'` 不允许内联脚本。
5. 字体随前端进入 `web/dist`，由 `scripts/build.sh` 复制到 `server/internal/webapp/dist`，最终被 `go:embed` 内嵌，无需新增代理或公开静态路由。
6. 建议为 `/excalidraw-assets/` 增加长期缓存头；当前 `webapp` 只对 `/assets/` 设置 immutable 缓存。
7. CSP 已允许 Excalidraw 所需的 `blob` worker、内联样式和 `data:` 图片，无需放宽脚本来源。
8. 通过 `validateEmbeddable={false}` 关闭画布内 iframe 嵌入，避免与 `default-src 'self'` 及 `X-Frame-Options: DENY` 冲突。
9. Excalidraw 还会在每个字体的 `FontFace` 源列表末尾追加 `https://esm.sh/@excalidraw/...` 兜底地址，Chromium 会优先尝试最后一个源并触发 CSP 控制台报错。需要通过 `web/src/lib/excalidrawAssets.ts` 的 `installExcalidrawFontGuard()` 剔除该兜底源（仅过滤 `esm.sh/@excalidraw`，不影响其它字体）。

验证标准：断网并在生产安全头下打开编辑器，Network 面板没有任何对 CDN 的字体或脚本请求，控制台无 CSP 报错，中文、手写字体和文本正常渲染。

## 3. 信息架构与交互

### 3.1 路由与菜单

在 `web/src/components/layout/AppShell.tsx` 的「工作区」分组中、图片库之后增加：

- 菜单名称：**绘图**
- 图标：`Shapes` 或 `PenTool`
- 链接：`/drawings`
- `ROUTE_TITLES` 增加 `'/drawings': '绘图'`

在 `web/src/App.tsx` 增加路由：

| 路由 | 布局 | 说明 |
| --- | --- | --- |
| `/drawings` | `AppShell` | 绘图管理页 |
| `/drawings/:id/edit` | 独立全屏 + `ProtectedRoute` | Excalidraw 编辑器，模式与 `/design/:id` 一致 |

管理页只加载管理界面，不导入 Excalidraw；编辑器模块必须通过 `React.lazy` 动态加载。

### 3.2 绘图管理页 `/drawings`

- 顶部操作：「新建绘图」「导入 `.excalidraw`」
- 标题搜索、按更新时间倒序、分页
- 卡片展示：缩略图、标题、更新时间、元素数量/文件体积
- 卡片操作：打开、重命名、复制、删除
- 删除采用二次确认；一期直接物理删除，不并入现有文章回收站
- 空状态说明用途并给出新建/导入入口
- 缩略图不存在时显示统一占位图
- 账号切换后整页重新加载；现有 `AppShell` 的 `<Outlet key={activeAccountId}>` 已具备该行为

### 3.3 绘图编辑器 `/drawings/:id/edit`

全屏布局：

```text
┌─────────────────────────────────────────────────────────────┐
│ 返回 | 标题输入 | 保存状态 | 保存 | 导出 ▾                  │ 52px 自定义顶栏
├─────────────────────────────────────────────────────────────┤
│                                                             │
│                    <Excalidraw />                           │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

要求：

- 自定义顶栏：返回管理页、可编辑标题、保存状态文案、保存按钮、导出菜单
- 编辑器填满剩余高度，页面不出现外层滚动条
- 同步系统浅色/深色主题；`langCode` 设为中文
- 保留图片插入、复制粘贴、撤销重做和画布背景设置
- 隐藏或关闭 Excalidraw 自带的本地打开/保存入口，统一由顶栏处理保存与导出
- 导出菜单：PNG、SVG、`.excalidraw`
- 进入编辑器时固定公众号 ID，绘图接口显式携带该 `X-Account-Id`。防止另一个标签页切换公众号后，全局活动账号变化导致正在编辑的绘图被错发到新账号
- 返回前若有未保存内容，先提示并尝试保存；刷新/关闭页面触发 `beforeunload`
- 浏览器/移动端不做完整适配，先保证桌面端可用

### 3.4 新建、导入与导出

- 「新建绘图」：调用 `POST /api/drawings` 创建空白记录，返回 ID 后进入 `/drawings/:id/edit`。空白记录立即出现在管理页，退出后可删除
- 「导入 `.excalidraw`」：浏览器读取文件，限制体积，前端用 `restoreElements` / `restoreAppState` 校验和恢复后通过 `POST /api/drawings` 创建新绘图；不覆盖已有记录
- 导出 `.excalidraw`：直接导出当前场景标准 JSON
- 导出 PNG / SVG：使用 Excalidraw 导出工具在浏览器生成并下载，不占用服务端资源
- 导出时文件名优先使用标题，并过滤路径非法字符

## 4. 保存模型

采用 **自动保存 + 显式保存 + 版本冲突检测**，不只做手动保存。

### 4.1 状态

编辑器维护以下状态：

```text
加载中 → 已保存 ⇄ 有修改 → 保存中 → 已保存
                          └→ 保存失败 → 重试
                          └→ 版本冲突 → 重新加载 / 导出当前场景
```

### 4.2 保存流程

- 内容变化后约 2 秒防抖自动保存；`Ctrl/Cmd + S` 立即保存
- 同一时间只允许一个保存请求；保存期间又有修改，本次完成后再补一次
- 保存失败保留“未保存”状态，显示错误并允许重试；不把失败状态显示为已保存
- 每次 `PUT` 携带 `base_version`，服务端成功写入后 `version` 加一
- 版本不一致返回 `409`，前端不静默覆盖，提示已有更新版本，提供重新加载或导出当前场景
- 只把元素、图片文件、背景/网格等实质内容变化视为“有修改”，选区、缩放、打开面板等不触发保存
- 保存成功后异步生成缩略图；缩略图失败不影响场景保存结果

### 4.3 保存内容

- `elements`
- `files`：含用户在画布中插入的图片，注意 base64 会使体积增大约三分之一
- 精简后的 `appState`：画布背景色、网格显示、网格大小等
- 标题由顶栏单独维护，随保存请求一起更新

不保存选区、弹出面板、协作状态、滚动/缩放以外的临时 UI 状态。首期是否保存视口位置不影响功能，建议只保存背景和网格，打开时自动适应内容。

### 4.4 缩略图

- 场景保存成功后，在空闲时调用 `exportToBlob` 生成最长边约 640px 的 WebP/PNG
- 上传为独立请求，失败可重试；重新打开并保存时再生成
- 空画布不上传缩略图，由服务端标记 `has_thumbnail = false`
- 缩略图是可重建派生数据，丢失不影响绘图内容

## 5. 存储与接口

### 5.1 目录与元数据

绘图跟随公众号隔离，放入对应账号目录：

```text
data/accounts/<account_id>/
├── drawings/
│   ├── <drawing_id>.excalidraw      # 场景文件，内容真相源
│   └── <drawing_id>.thumb.webp      # 可重建缩略图
└── index.db                         # 新增 drawings 元数据表
```

在 `server/internal/store` 的账号 `index.db` 中新增 `drawings` 表（`CREATE TABLE IF NOT EXISTS`，旧账号库打开时自动建表）：

| 字段 | 说明 |
| --- | --- |
| `id` | 服务端生成的绘图 ID |
| `title` | 标题，默认「未命名绘图」 |
| `version` | 乐观锁版本号，从 1 开始 |
| `element_count` | 最近一次保存的元素数量，用于列表展示 |
| `size_bytes` | 最近一次保存的场景文件大小 |
| `has_thumbnail` | 是否存在缩略图 |
| `created_at` | 创建时间 |
| `updated_at` | 更新时间 |

存储取舍：

- 场景文件是内容真相源；SQLite 保存列表元数据、版本和缩略图状态
- 不把整份场景 JSON 存进数据库，避免大场景和内嵌图片撑大索引库
- 场景写入使用“临时文件 + `rename`”原子落盘，沿用现有文章文件写入模式
- 删除时同时清理场景文件、缩略图和元数据；失败场景需要返回明确错误
- 账号归档/删除时整个账号目录移动，`drawings/` 自动跟随，无需特殊迁移

### 5.2 REST 接口

全部放入现有 `requireAuth` + `withAccount` 路由组，通过 `X-Account-Id` 解析当前公众号：

| 方法与路径 | 用途 | 说明 |
| --- | --- | --- |
| `GET /api/drawings` | 列表 | 支持 `q`、`limit`、`offset`；返回元数据与 `total` |
| `POST /api/drawings` | 新建/导入创建 | 接收标题和可选场景 JSON；返回完整详情 |
| `GET /api/drawings/{id}` | 读取详情 | 返回元数据与场景 JSON |
| `PUT /api/drawings/{id}` | 保存 | 接收 `title`、`scene`、`base_version`；冲突返回 `409` |
| `PATCH /api/drawings/{id}` | 重命名 | 只改标题并递增版本，不读取/重写场景文件 |
| `DELETE /api/drawings/{id}` | 删除 | 删除文件、缩略图和元数据 |
| `POST /api/drawings/{id}/duplicate` | 复制 | 新 ID、标题追加「副本」、`version = 1` |
| `GET /api/drawings/{id}/thumbnail` | 读取缩略图 | 认证后返回图片字节 |
| `PUT /api/drawings/{id}/thumbnail` | 更新缩略图 | 独立上传图片字节 |

约定：

- 所有接口都要求登录，不提供公开的 `/drawings/*` 静态目录
- 缩略图不能用普通 `<img src>` 直接访问，因为无法安全携带 `X-Account-Id`；前端通过 `apiFetch` 获取 Blob，再用 `URL.createObjectURL` 展示，并在卸载时 `revokeObjectURL`
- 绘图接口单独限制请求体，建议场景 JSON 上限 32 MiB；超限返回明确错误
- 标题限制建议 1–100 个字符；ID 必须通过严格格式校验，防止路径穿越
- 服务端只做基础 JSON 结构校验并存储，不解析、不渲染其中的 HTML/SVG

### 5.3 服务端关键实现点

- `server/internal/store`：新增 `drawings.go`，负责建表、列表、读取、原子保存、版本递增、复制、删除和缩略图读写
- `server/internal/httpapi`：新增 `drawings.go`，注册路由、解析参数、限制请求体、映射错误码
- `server/internal/httpapi/router.go`：注册 `/api/drawings*` 路由；不改 CSP 放行范围
- `server/internal/httpapi/backup.go`：打包/恢复绘图（见第 6 节）
- `server/internal/store/store.go`：初始化 `drawings` 表；不要用 `ALTER TABLE` 补列，直接使用幂等建表

## 6. 备份、账号与安全

### 6.1 备份与恢复

绘图必须进入现有备份包，避免形成数据缺口。

建议备份包结构：

```text
articles/*.md
drawings/<id>.excalidraw
drawings/index.json          # 绘图元数据清单：标题、时间、版本等
snapshot.json
```

- 缩略图不进备份，导入后重新生成
- 导入时恢复元数据和场景文件；包内已有的同名绘图覆盖，包外现有绘图保留，与文章“同名覆盖 + 包外保留”语义一致
- 导入前的安全快照必须包含绘图
- 备份格式版本升级为 `moge/2`，导入同时兼容 `moge/1`
- 旧版本程序导入新版备份会忽略绘图条目，发布说明中要写明兼容边界
- 继续保持单文件 64 MiB、整包 512 MiB、条目数 5000 的限制；需要评估多个大场景是否触顶，并在错误信息中说明
- 备份往返测试需覆盖：纯绘图、文章 + 绘图、旧版无绘图备份、安全快照、损坏或超限场景

### 6.2 安全与输入校验

- 外部 `.excalidraw` 文件属于不可信输入：前端限制大小，使用 `restoreElements` / `restoreAppState` 恢复后再进入编辑器
- 关闭 iframe/embeddable 元素
- 图片元素只允许 `data:`、`blob:` 或本站地址，避免打开绘图时自动请求外部图片
- 绘图场景和缩略图接口都校验账号归属；不通过 ID 猜测访问其它公众号数据
- 错误信息不要回显服务端绝对路径

## 7. 实施拆分与文件影响

### Phase 0：技术冒烟

- [x] `web` 固定安装 `@excalidraw/excalidraw@0.18.1`
- [x] 增加字体复制脚本并配置 `predev` / `prebuild`，字体目录加入 `.gitignore`
- [x] 在打包代码中设置 `EXCALIDRAW_ASSET_PATH`
- [x] 验证 Vite 8 生产构建、`tsc --noEmit`、单二进制内嵌
- [x] 在生产 CSP + 断网条件下渲染空白编辑器，确认无 CDN 请求
- [x] 验证中文界面、浅色/深色主题、图片插入、PNG/SVG 导出
- [x] 记录并评估 pnpm peer 警告；不直接强制 override

### Phase 1：后端存储与接口

- [x] `store` 新增 `drawings` 表与 `drawings.go`
- [x] 实现列表、创建、读取、保存、删除、复制、缩略图读写
- [x] 原子写场景文件、`version` 递增、`409` 冲突、请求体上限、ID/标题校验
- [x] `httpapi/drawings.go` 与路由注册
- [x] 后端单测：CRUD、账号隔离、版本冲突、非法 ID/标题、复制、删除清理、缩略图
- [x] 后端单测：请求体超过 32 MiB 返回 413
- [x] 备份打包/恢复绘图，升级 `moge/2` 并兼容 `moge/1`
- [x] 备份测试：旧包、新包往返、安全快照、无清单导入、损坏清单、非法场景、单文件超限

### Phase 2：前端管理页与编辑器

- [x] `web/src/lib/api.ts` 增加绘图类型与 API 封装，支持显式账号头
- [x] `App.tsx` 增加 `/drawings` 和 `/drawings/:id/edit` 懒加载路由
- [x] `AppShell.tsx` 增加「绘图」菜单与标题
- [x] `pages/Drawings.tsx`：卡片列表、搜索、分页、新建、导入、重命名、复制、删除、空状态
- [x] 缩略图通过 Blob URL 展示并在卸载时释放
- [x] `pages/DrawingEditor.tsx` + `components/drawings/*`：全屏编辑器、顶栏、主题、中文、导出
- [x] 保存状态机：自动保存、`Ctrl/Cmd + S`、单请求串行、失败重试、离开提示
- [x] 409 冲突提示与重新加载/导出当前场景
- [x] 保存成功后异步生成并上传缩略图
- [x] 导入 `.excalidraw` 的校验与恢复

### Phase 3：集成、文档与验收

- [x] 更新 README 功能特性、数据目录说明
- [x] 验证 `make build` 或 `bash scripts/build.sh` 后单二进制包含字体和编辑器代码
- [x] 跑通 `pnpm -C web typecheck`、`pnpm -C web build`、`cd server && go test ./...`
- [x] 浏览器验收：CSP 无报错、无外部网络请求、重新打开后场景完整（已做矩形 + 中文文字实测）
- [x] 浏览器验收：自动保存、双标签版本冲突与重新加载、浏览器后退先保存再离开、深色主题
- [x] 浏览器验收：损坏 `.excalidraw` 导入被拒绝；合法导入后自动补缩略图；SVG 导出
- [x] 浏览器验收：备份通过页面导入恢复后自动重建缩略图
- [x] 浏览器验收：账号 A/B 通过 UI 切换后绘图列表互不可见并正确刷新
- [ ] 浏览器验收：刷新页面后场景完整、插入图片并重开不丢失（待直接验证）
- [ ] 浏览器验收：手动保存按钮、`Ctrl/Cmd+S`、关闭前提示（待直接自动验证）
- [ ] 浏览器验收：双标签页一边编辑一边切换公众号仍写入原账号（代码审查 + 后端隔离测试通过，待双标签实测）
- [x] 更新路线图状态并勾选本文清单（初审后校正，复审后按新证据更新）

### 预计文件影响

前端：

- `web/package.json`、`web/pnpm-lock.yaml`
- `web/src/App.tsx`
- `web/src/components/layout/AppShell.tsx`
- `web/src/lib/api.ts`
- 新增 `web/src/pages/Drawings.tsx`
- 新增 `web/src/pages/DrawingEditor.tsx`
- 新增 `web/src/components/drawings/*`
- 新增 `web/src/lib/excalidrawAssets.ts`（FontFace 兜底源过滤）
- 新增 `web/src/lib/excalidrawScene.ts`（导入校验/规范化与缩略图重建）
- 新增 `scripts/e2e/drawings_mvp.py`（核心浏览器回归脚本）
- 新增字体复制脚本，生成 `web/public/excalidraw-assets/`（不入库）

后端：

- `server/internal/store/store.go`
- 新增 `server/internal/store/drawings.go` 及测试
- 新增 `server/internal/httpapi/drawings.go` 及测试
- `server/internal/httpapi/router.go`
- `server/internal/httpapi/backup.go` 及测试

文档：

- 本方案
- `docs/ROADMAP.md`
- `README.md`

## 8. 验收清单

### 功能

- 侧边栏可见「绘图」，点击进入当前公众号的绘图管理页
- 可新建空白绘图、导入 `.excalidraw`、重命名、复制、删除、搜索、分页
- 管理页卡片显示缩略图；无缩略图时显示占位图
- 进入编辑器后画布铺满剩余高度，不出现外层滚动条
- 可绘制图形、输入中文、插入图片；保存后重新打开内容完整
- `Ctrl/Cmd + S` 和顶栏保存按钮均可保存；停止操作后自动保存
- 刷新/关闭页面时未保存内容有提示；保存失败可重试且状态不误报
- 两个标签页同时保存同一绘图时，后保存方收到冲突提示而不是静默覆盖
- 可导出 PNG、SVG、`.excalidraw`

### 数据与安全

- 绘图存储在 `data/accounts/<account_id>/drawings/`，不同公众号数据互不可见
- 账号切换、另一个标签页切换公众号后，正在编辑的绘图不会被保存到错误账号
- 未登录访问绘图接口返回未授权；缩略图不能匿名直接访问
- 场景超过上限、非法 ID、非法标题被拒绝
- 导入恶意或损坏的 `.excalidraw` 不会执行脚本；iframe 嵌入不可用
- 备份包包含绘图和元数据；导入可恢复；导入前安全快照包含绘图
- 旧版无绘图备份仍可正常导入

### 构建与离线

- 生产 CSP 下浏览器控制台无 CSP 报错
- 断网后打开编辑器，画布和字体正常，Network 中没有发往 CDN 的请求
- 编辑器代码和字体不进入首屏包；只有进入编辑器路由才加载
- `pnpm -C web typecheck`、`pnpm -C web build`、`cd server && go test ./...` 全部通过
- `bash scripts/build.sh` 产出的单二进制可独立运行绘图功能

## 9. 风险与应对

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| 字体默认走 CDN | 离线或生产 CSP 下字体、文本渲染异常 | 自托管字体，模块代码设置资源路径，构建脚本复制 |
| 场景内嵌图片过大 | 保存慢、请求超限、内存升高 | 32 MiB 上限、自动保存防抖、场景与缩略图分离、明确报错 |
| 多标签页覆盖 | 后保存内容覆盖前者 | `version` 乐观锁，冲突返回 409 |
| 跨标签页切换公众号 | 保存被发到错误账号 | 编辑器进入时固定账号 ID，请求显式携带账号头 |
| 样式/主题互相影响 | 编辑器或主界面样式异常 | 编辑器独立全屏路由并懒加载 CSS，浅色/深色均做视觉验证 |
| 依赖 peer 警告 | 严格 CI 下安装失败 | 固定版本、锁文件、先做安装和构建验证，不盲目覆盖依赖 |
| 备份体积增大 | 导入包接近 512 MiB 或单文件上限 | 继续使用现有上限并清晰报错；缩略图不备份；测试超限场景 |
| 误删绘图 | 无法恢复 | 一期二次确认；需求明确后二期接入回收站 |
| Excalidraw 升级破坏 | 类型路径或 API 变更 | 固定 `0.18.1`，升级单独评估并回归 |
| 移动端体验有限 | 小屏难以编辑 | 一期以桌面端为主，管理页可浏览，编辑器不做完整手机适配 |

## 10. 工作量与后续

一期 MVP 预计 **5–7 人日**（不含文章内直接插入绘图、绘图回收站改造），拆分大致为：

- 技术冒烟与构建接入：0.5–1 人日
- 后端存储/接口/备份：1.5–2 人日
- 前端管理页/编辑器/保存与冲突：2.5–3 人日
- 集成验收与文档：0.5–1 人日

二期候选：

- 绘图导出到图片库，或从文章编辑器直接插入绘图
- 绘图回收站、历史版本
- 绘图模板、MCP 工具
- 多人协作和实时同步

## 11. 二期开发计划（2026-12-30 排期）

### 11.1 目标与原则

- **P0 先打通「绘图 → 图片库 → 文章」闭环**：这是绘图对公众号排版产生直接价值的最小路径，复用现有图片库与文章复制/导出链路（`/uploads/...` 会在复制时转 data URL）。
- **P1 补齐数据安全**：回收站防止误删，历史版本支持回退；与文章回收站/备份口径保持一致（回收站与历史版本不进入备份）。
- **P2 提升效率**：绘图模板降低空白画布门槛，MCP 工具让 Agent 可管理绘图。
- 不做：多人实时协作、云端账号登录、移动端完整编辑适配。
- 每个里程碑都必须保持：公众号隔离、固定 `accountIdRef`、CSP 不放宽（`script-src 'self'`、无 `unsafe-eval`）、iframe/embeddable 禁用、场景请求上限 32MiB、`.excalidraw` 导入必须经 `lib/excalidrawScene.ts` 的 `restore` 校验。

### 11.2 里程碑总览

| 里程碑 | 优先级 | 内容 | 预估 | 依赖 |
| --- | --- | --- | --- | --- |
| M1 | P0 | 收口一期遗留验证 + 绘图导出到图片库 | 1.5–2 人日 | 无 |
| M2 | P0 | 文章编辑器内直接插入绘图 | 2–3 人日 | M1 |
| M3 | P1 | 绘图回收站 | 1.5–2 人日 | 无 |
| M4 | P1 | 绘图历史版本 | 2–3 人日 | M3（共用删除/写入路径经验） |
| M5 | P2 | 绘图模板 | 1.5–2 人日 | 无 |
| M6 | P2 | MCP 绘图工具与独立权限 | 2–3 人日 | M5（模板可选复用） |
| 持续 | — | 扩展 `scripts/e2e/drawings_mvp.py` 与文档 | 各里程碑内计入，另留 1–2 人日 | — |

合计约 **10–16 人日**，单开发者约 4 周；顺序建议 M1 → M2 → M3 → M4 → M5 → M6。

### 11.3 M1 收口与导出到图片库

**范围**

- 补齐一期未直接自动验证的 E2E：插入图片后刷新重开不丢失、手动保存按钮与 `Ctrl/Cmd+S`、关闭标签页 `beforeunload` 提示（Playwright 处理 dialog）、双标签页一边编辑一边切换公众号仍写入原账号。
- 绘图编辑器「导出」菜单增加「保存到图片库」（或在顶栏增加独立入口），点击后弹出小表单：名称（默认绘图标题）、分组（可选）、关键字（默认含「绘图」）。
- 生成图片：复用 `exportToBlob` 导出 PNG（`maxWidthOrHeight: 2400`，必要时压缩/降清晰度控制在图片库 10MB 上限内）；空画布拒绝并提示。
- 上传复用现有 `POST /api/uploads`（`media.Save` 校验 MIME 与大小），不新增后端接口；`apiUploadImage` 增加可选 `accountId` 参数并显式传编辑器固定的 `accountIdRef`，避免跨标签切换公众号串写。
- 成功后提示并给出「查看图片库」/复制 Markdown 引用；失败（超 10MB、格式不支持）明确报错，不影响场景保存。

**验收**

- 绘图导出图片出现在当前公众号图片库，名称/分组/关键字正确，`/uploads/<account>/<name>` 可插入文章并随复制转 data URL。
- 另一标签页切换公众号后，正在编辑的绘图导出仍写入原公众号。
- 导出超过 10MB 时提示并引导降低尺寸/导出 PNG 到本地，不产生半成品。

**完成记录（2026-12-30）**

- 已实现：编辑器「导出 → 保存到图片库」弹窗（名称/分组/关键字）、PNG 快照导出（2400/1600/1000 逐级压缩至 ≤10MB）、复用 `POST /api/uploads`（显式携带编辑器固定 `accountId`）、成功态预览/复制 Markdown/查看图片库；`apiUploadImage`、`apiListUploadGroups` 增加可选 `accountId`。
- 自动化验证：`scripts/e2e/drawings_mvp.py` 已覆盖图片插入后刷新重开、手动保存与 `Ctrl+S`、`beforeunload` 关闭提示、保存到图片库（分组/关键字/账号头）、双标签切换公众号后保存与导出仍写入原账号；`DRAWINGS E2E PASS`。
- 说明：导出超 10MB 的强制失败路径在当前画布规模下未单独构造 E2E 样本，由逐级压缩与上限判断逻辑保证，后续可在 E2E 中补充大画布样本。

### 11.4 M2 文章编辑器内直接插入绘图

**范围**

- 文章编辑器工具栏新增「插入绘图」按钮（`Shapes` 图标），打开 `DrawingPickerModal`：按当前公众号搜索/分页展示绘图卡片（复用 `DrawingThumbnail`），支持选择后插入。
- 插入链路：选择绘图 → 动态 import 导出辅助模块（`@excalidraw/excalidraw` 的 `exportToBlob`，仅在用户触发时加载，不进入编辑器首屏包、不影响生产 CSP）→ 拉取场景（显式携带当前公众号头）→ 生成 PNG（长边约 1600–2000px，控制在 10MB 内）→ 上传当前公众号图片库（关键字「绘图」）→ 在光标处插入 `![标题](/uploads/<account>/<name>)`。
- 明确快照语义：插入的是图片快照；后续修改绘图不会自动更新文章图片，需重新插入。编辑器提示中写明。
- 若绘图为空画布或生成失败，给出明确提示，不插入占位内容。

**验收**

- 选择器只展示当前公众号绘图；切换公众号后列表正确刷新。
- 插入后在预览/复制到公众号/导出 HTML 中图片正常，复制时自动内联 data URL。
- 打开文章编辑器首屏不加载 Excalidraw 大 chunk（构建产物与 Network 验证）。
- E2E 覆盖：插入绘图到文章、刷新后正文与服务端已保存一致。

**完成记录（2026-12-30）**

- 入口落在文章编辑器顶部「插入」菜单的「插入绘图」（与「图片库」「表格」「推荐阅读」并列），打开 `components/editor/DrawingPickerModal.tsx`；支持搜索、分页、缩略图卡片与空画布拒绝提示。
- 新增 `lib/excalidrawSnapshot.ts` 动态加载 `@excalidraw/excalidraw` 渲染 PNG 快照（2000/1400/1000 逐级压至 ≤10MB），不进入文章编辑器首屏，不加载 Excalidraw CSS。
- 快照复用 `apiUploadImage` 上传当前公众号图片库（关键字「绘图」，显式账号头），随后 `insertAtCursor` 插入 `![名称](/uploads/...)`；弹窗文案明确快照语义。
- 自动化验证：`scripts/e2e/drawings_mvp.py` 覆盖第二账号绘图不出现在选择器、空画布绘图拒绝插入、PNG 快照上传账号头/命名/关键字、Markdown 落库与预览显示、刷新后一致、首屏无 Excalidraw chunk 且插入后才动态加载 JS、不加载 Excalidraw CSS；`DRAWINGS E2E PASS`。

### 11.5 M3 绘图回收站

**范围**

- `DELETE /api/drawings/{id}` 改为移入绘图回收站（场景文件与缩略图移入当前账号回收站目录，元数据标记删除时间），不再物理删除。
- 新增接口（均走 `requireAuth` + `withAccount`）：
  - `GET /api/drawings/trash`：回收站列表（`limit`/`offset`，返回 `total`）
  - `POST /api/drawings/{id}/restore`：恢复绘图，返回恢复后的元数据
  - `DELETE /api/drawings/{id}/purge`：彻底删除单个绘图
  - `POST /api/drawings/trash/clear`：清空回收站
- 管理页增加「回收站」入口/标签页：恢复、彻底删除、清空；删除文案改为「移入回收站」。
- 存储与重建：`index.db` 增加回收站元数据（`deleted_at` 列或独立 `drawings_trash` 表，旧库幂等迁移）；`Reindex()` 可从目录重建；恢复时若 ID 冲突（正常不会出现）返回明确冲突错误。
- 回收站绘图不出现在列表/搜索/选择器中；备份 `moge/2` 与安全快照不包含回收站绘图（与文章一致）；账号删除归档目录整体保留。
- 回收站保留策略：默认手动清理，可选后续增加 30 天自动清理（本期不做定时任务）。

**验收**

- 单测：删除后列表不可见、回收站可见、恢复后内容/版本完整、彻底删除清理场景/缩略图、跨公众号 404、备份不包含回收站、旧库迁移与 Reindex。
- E2E：删除 → 回收站恢复 → 打开内容完整；彻底删除后不可恢复；账号 A/B 回收站隔离。

**完成记录（2026-12-30）**

- 存储：`index.db` 新增 `drawings_trash` 表（`CREATE TABLE IF NOT EXISTS` 幂等建表）；当前账号目录新增 `drawings-trash/<id>.excalidraw`、`<id>.thumb.webp`、`<id>.meta.json`；`Reindex()` 扫描 `*.meta.json` 校验场景并重建回收站索引，自动清理孤儿行。
- 接口：`DELETE /api/drawings/{id}` 改为移入回收站（204）；新增 `GET /api/drawings/trash?q=&limit=&offset=`、`POST /api/drawings/{id}/restore`、`DELETE /api/drawings/{id}/purge`、`POST /api/drawings/trash/clear`；恢复同 ID 冲突返回 409；`ExportDrawings` 只导出活动绘图，备份/安全快照不包含回收站。
- 前端：绘图管理页增加「全部绘图 / 回收站」标签；回收站视图支持搜索、分页、恢复、彻底删除、清空回收站；删除确认与菜单文案改为「移入回收站」，成功提示可直接跳转回收站。
- 验证：store/httpapi 单测覆盖移入、搜索、Reindex 重建、恢复保留版本/场景/缩略图、冲突 409、彻底删除、清空、跨账号 404 与备份排除；`scripts/e2e/drawings_mvp.py` 新增 M3 流程（API 全链路 + 界面移入/恢复/彻底删除/清空 + 账号隔离），`DRAWINGS E2E PASS`。

### 11.6 M4 绘图历史版本

**范围**

- 保存路径改造：`SaveDrawing` 在原子替换场景文件前，将旧版本场景写入当前账号 `drawings/.history/<id>/<version>.excalidraw`；同一版本只保留一份，标题/场景/时间/体积/元素数记录在 `drawing_versions` 表或 `*.meta.json`（以 `index.db` 为可重建索引）。
- 保留策略：每个绘图默认保留最近 20 个版本（超出按时间清理最旧）；历史文件不进入备份，避免备份体积膨胀；账号删除随目录归档。
- 新增接口：
  - `GET /api/drawings/{id}/versions`：版本列表（version、title、saved_at、size_bytes、element_count）
  - `GET /api/drawings/{id}/versions/{version}`：读取历史场景
  - `POST /api/drawings/{id}/versions/{version}/restore`：以历史版本创建新版本（携带 `base_version`，冲突返回 409），成功后 `version+1`
  - 可选 `GET /api/drawings/{id}/versions/{version}/download` 或复用读取接口下载
- 编辑器顶栏增加「历史版本」入口：对话框列出元数据，可下载 `.excalidraw`、可预览（动态加载导出/渲染辅助，避免进入首屏包）并恢复；恢复前二次确认，冲突按现有 409 流程提示。
- 重命名（`PATCH`）不产生内容历史版本，仅在最新版本元数据中体现。

**验收**

- 单测：连续保存生成旧版本、保留上限清理、隔离（跨账号 404）、恢复递增版本且内容一致、`base_version` 冲突 409、历史文件损坏/缺失时的错误处理、备份不打包历史、Reindex 可重建元数据。
- E2E：编辑并保存两次 → 历史列表出现旧版本 → 恢复后画布回到旧内容且产生新版本。

**完成记录（2026-12-30）**

- 存储：`index.db` 新增 `drawing_versions` 表；保存前将旧场景写入 `drawings/.history/<id>/<version>.excalidraw` 与 `<version>.meta.json`；每个绘图保留最近 20 个版本（超出按版本从旧到新清理文件与索引）；`Reindex()` 扫描 `.history/*/*.meta.json` 校验场景并重建索引；彻底删除绘图清理历史目录与索引；移入回收站保留历史，恢复后历史仍在。
- 接口：`GET /api/drawings/{id}/versions`、`GET /api/drawings/{id}/versions/{version}`、`POST /api/drawings/{id}/versions/{version}/restore`（`{base_version}`，冲突 409，成功后生成新版本并保留当前内容到历史）；跨账号 404；`ExportDrawings` 不包含历史版本。
- 前端：绘图编辑器顶栏新增「历史版本」按钮，`DrawingVersionDialog` 展示版本列表、保存时间/元素数/大小，支持 PNG 预览（动态加载导出辅助）、下载 `.excalidraw`、恢复（先保存当前未保存修改并携带最新 `base_version`，二次确认；409 进入现有版本冲突提示）。
- 验证：store/httpapi 单测覆盖归档、列表/详情、恢复与冲突、Reindex 重建、20 版裁剪、回收站保留与彻底删除清理、跨账号 404；`scripts/e2e/drawings_mvp.py` 新增 M4 API 全链路与弹窗预览/下载/恢复/外部更新 409 流程，`DRAWINGS E2E PASS`。

### 11.7 M5 绘图模板

**范围**

- 内置 6 套模板（流程图、系统架构图、对比矩阵、时间线、组织架构、发布流程），模板以静态 Excalidraw 场景 JSON 或构建函数形式放在前端 `web/src/settings/drawingTemplates/`，不依赖外部图片与网络资源。
- 绘图管理页「新建绘图」改为下拉/模板选择弹窗：空白画布 + 模板画廊（名称、说明、缩略预览）；选中后前端校验规范化并通过现有 `POST /api/drawings` 创建后进入编辑器。
- 模板创建与普通新建一致遵守公众号隔离与标题规则；模板数量与 `llms.txt`/文档同步。
- 不做：用户自定义模板保存（后续可评估）。

**验收**

- 每个模板创建后打开编辑器元素/中文文本渲染正常，CSP 无报错、无外部请求。
- E2E：从模板新建绘图并保存，列表出现该绘图与新缩略图。

**完成记录（2026-12-30）**

- 模板定义位于 `web/src/settings/drawingTemplates/index.ts`：`flowchart`（流程图）、`architecture`（系统架构图）、`comparison`（对比矩阵）、`timeline`（时间线）、`org-chart`（组织架构）、`launch-process`（发布流程），由前端构建函数生成标准 Excalidraw 元素（矩形/椭圆/箭头/中文文本），无外部图片与网络请求。
- 新增 `components/drawings/DrawingTemplateDialog.tsx`：绘图管理页「新建绘图」改为打开模板画廊（空白画布 + 6 套模板），每张卡片用本地 SVG 预览（不加载 Excalidraw 大 chunk），显示名称、说明与元素数；选择模板后动态加载 `normalizeExcalidrawScene` 校验规范化并复用 `POST /api/drawings` 创建，随后进入编辑器。
- 验证：`scripts/e2e/drawings_mvp.py` 新增 M5 流程，依次从 UI 创建 6 套模板绘图，校验元素数与中文文本、自动缩略图，首套模板修改标题并手动保存，返回列表校验 6 张卡片与缩略图；生产 CSP 无报错、无外部网络请求；`DRAWINGS E2E PASS`。

### 11.8 M6 MCP 绘图工具与权限

**范围**

- 新增独立令牌权限 `drawing:read` / `drawing:write`（与 `article:*`、`image:*` 并列；旧令牌默认不含绘图权限，保持最小权限；创建令牌 UI 增加勾选项与说明）。
- MCP 工具：
  - `list_drawings`（`drawing:read`）：按 `account_id`、`q`、`limit`、`offset` 查询绘图元数据
  - `get_drawing`（`drawing:read`）：读取元数据与场景 JSON（限制返回体积，超大场景提示元数据 + 导出/人工处理）
  - `create_drawing`（`drawing:write`）：创建绘图，支持可选 `scene`（经服务端基础结构校验）或 `template_id`（复用 M5 模板定义，需把模板 JSON 下沉到前后端共享的静态数据或内嵌资源）
  - `update_drawing`（`drawing:write`）：携带 `base_version` 保存标题/场景，冲突返回版本冲突错误；不提供删除工具，避免误删
- 评估 MCP 请求体上限：场景 32MiB + JSON 包装需要约 34MiB；为 `drawing:write` 工具单独放宽到 34MiB，其余工具维持现有 20MiB，并补 413 单测；仍按只允许 base64 图片的既有原则，不接受本地路径/远程 URL。
- 更新 MCP 接入页面工具清单、`README.md`、`docs/mcp.md`、`docs/api.md`、内置 Skill 说明；令牌鉴权测试覆盖权限缺失、账号隔离、冲突、超限。

**验收**

- 未勾选 `drawing:read/write` 的令牌调用绘图工具返回明确权限错误；`account_ids` 隔离与现有 MCP 一致。
- `create_drawing` + `update_drawing` 版本冲突行为与 REST 一致；MCP 请求超限返回明确错误。
- `go test ./...`、`go vet ./...`、`pnpm -C web typecheck`、`pnpm -C web build` 与绘图 E2E 全部通过。

### 11.9 节奏与风险

建议节奏（单开发者）：

- 第 1 周：M1（收口 E2E、导出到图片库）
- 第 2 周：M2（文章内插入绘图）
- 第 3 周：M3 + M4（回收站、历史版本）
- 第 4 周：M5 + M6（模板、MCP 工具）与回归发布

| 风险 | 应对 |
| --- | --- |
| 图片快照与绘图后续修改不同步 | UI 明确提示「插入的是快照」；后续评估替换/关联机制 |
| 文章编辑器动态加载 Excalidraw chunk | 仅在选择绘图后动态 import，不进入首屏；构建体积与 Network 验证 |
| 历史版本占用磁盘 | 保留最近 20 版并清理，历史不入备份；文档说明存储位置 |
| 回收站/历史与备份口径混淆 | 明确写入 `data-model.md` 与备份说明，补单测 |
| MCP 大场景 JSON 占模型上下文 | 限制返回体积、优先返回元数据/模板，超限明确报错 |
| 模板内容漂移 | 模板静态 JSON 纳入版本管理，E2E 校验每个模板可创建打开 |

### 11.10 完成定义（每个里程碑）

- 通过 `cd server && go test ./... && go vet ./...`、`pnpm -C web typecheck && pnpm -C web build`。
- 扩展 `scripts/e2e/drawings_mvp.py` 覆盖该里程碑新增关键路径，输出 `DRAWINGS E2E PASS`。
- 同步更新 `docs/api.md`、`docs/data-model.md`、`docs/frontend.md`、`docs/worklog.md`；涉及新安全边界时更新 `AGENTS.md` 与 `docs/security.md`。
