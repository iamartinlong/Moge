# 前端架构与交互设计

## 1. 技术栈与目录

- React 19 + TypeScript（strict）+ Vite 8 + Tailwind CSS v4
- UI：Radix UI primitives + 自研 shadcn 风格封装（`web/src/components/ui/`）
- 状态管理：Zustand（`web/src/stores/`）
- 路由：React Router 7 data router（`createBrowserRouter`，`web/src/App.tsx`，页面全部 `React.lazy` 懒加载；绘图编辑器使用 `useBlocker` 拦截浏览器后退等离开导航）
- 图标：lucide-react；提示：sonner；日期/时间：自定义 `formatTime` / `formatDateTime` / `formatTimeAgo`

关键目录：

```text
web/src/
├── App.tsx                 # 路由表、ProtectedRoute、账号初始化门禁、lazy 页面
├── main.tsx                # 入口、CodeMirror 基础样式
├── index.css               # Tailwind v4 + 主题 CSS 变量 + 全局动画/滚动条/预览样式
├── components/
│   ├── ui/                 # shadcn 风格基础组件：button/card/dialog/dropdown-menu/input/select/primitives
│   ├── account/            # AccountAvatar、AccountDialog
│   ├── layout/AppShell.tsx # 侧边栏、账号切换器、顶栏、Outlet key 重挂载
│   ├── common/ConfirmDialog.tsx
│   ├── drawings/           # DrawingThumbnail（Blob URL 缩略图）
│   └── editor/             # EditorToolbar、MarkdownEditor、StylePanel、ComponentPanel（全部/收藏/最近视图、收藏与最近使用、示例预览）、ComponentPreview（含 Mermaid 实时预览与 LRU 缓存）、componentPanelState（localStorage 偏好校验）、ImageLibraryModal（薄封装）、DrawingPickerModal、各类弹窗；image-library/（useImageLibrary + 管理/卡片/预览/编辑/分组弹窗）
├── pages/                  # Login、Dashboard、Articles、Templates、Images、Drawings、Presets、Trash、Backup、McpAccess、Settings、Accounts、Editor、DrawingEditor
├── stores/                 # auth.ts、account.ts、editor.ts、theme.ts
├── lib/                    # api.ts、markdownEngine.ts、articleTemplates.ts、cm.ts、utils.ts、excalidrawAssets.ts、excalidrawScene.ts、excalidrawSnapshot.ts
├── packages/               # 76 个排版组件（17 种 Mermaid 图表 + 卡片、边框、标题、装饰等，纯 TS 渲染函数；registry.ts 注册表、helpers.ts 样式/字段/转义工具）
├── settings/markdown/      # theme.ts、style.ts（字体、颜色、代码主题预设）
├── settings/drawingTemplates/ # 6 套内置绘图模板静态场景
└── utils/markdown/         # renderer.ts、MDAlert.ts、MDKatex.js、index.ts（复制/导出/格式化）
```

## 2. 路由与布局

| 路由 | 布局 | 说明 |
| --- | --- | --- |
| `/login` | 独立全屏双栏 | 首次初始化管理员密码 / 登录 |
| `/dashboard` | AppShell | 概览 |
| `/articles` | AppShell | 文章库 |
| `/templates` | AppShell | 文章模板 |
| `/images` | AppShell | 图片库 |
| `/drawings` | AppShell | 绘图管理：搜索、从模板/空白新建、导入 `.excalidraw`、重命名、复制、移入回收站；「回收站」标签页支持恢复、彻底删除、清空 |
| `/presets` | AppShell | 全局样式方案 |
| `/trash` | AppShell | 回收站 |
| `/backup` | AppShell | 导入与备份 |
| `/mcp-access` | AppShell | MCP 接入与访问令牌 |
| `/settings` | AppShell | 账号安全、外观、系统状态 |
| `/accounts` | AppShell | 公众号管理 |
| `/design`、`/design/:id` | 独立全屏 | 排版工作台（不展示侧边栏） |
| `/drawings/:id/edit` | 独立全屏 | Excalidraw 绘图编辑器（不展示侧边栏） |

页面懒加载 + `Suspense` 兜底 loading；`/` 重定向 `/dashboard`，未知路径回退 `/dashboard`。

### 2.1 绘图编辑器（Excalidraw）

- 依赖固定 `@excalidraw/excalidraw@0.18.1`，只由 `/drawings/:id/edit` 路由懒加载；管理页不加载编辑器代码。
- 字体自托管：`scripts/copy-excalidraw-assets.mjs` 在 `dev/build` 前复制到 `web/public/excalidraw-assets/fonts`（不入库）；`main.tsx` 设置 `window.EXCALIDRAW_ASSET_PATH = '/excalidraw-assets/'`。
- CSP 适配：`lib/excalidrawAssets.ts` 的 `installExcalidrawFontGuard()` 仅剔除 `FontFace` 源列表中的 `https://esm.sh/@excalidraw/...` 兜底项；生产 CSP 无 `unsafe-eval` 时 SVG 导出使用 `skipInliningFonts: true`（保留字体名、不内嵌字体）。
- 保存：自动保存（约 1.8s 防抖）+ `Ctrl/Cmd+S` + 顶栏保存；`version` 乐观锁冲突后显示冲突条并允许导出当前场景/重新加载。浏览器后退/前进通过 `useBlocker` 先保存再放行，`beforeunload` 覆盖保存中状态。
- 缩略图：保存成功后由 `exportToBlob` 生成 WebP 上传；无缩略图的历史/恢复绘图在打开后首次渲染自动补生成；备份页导入后按 `imported_drawing_ids` 后台重建。读取走认证 API + Blob URL。
- 保存到图片库：导出菜单打开弹窗（名称/分组/关键字），将当前画布导出为 PNG 快照（逐级压缩至 ≤10MB）并调用 `POST /api/uploads` 写入当前公众号图片库；请求显式携带编辑器进入时固定的账号 ID。成功后展示预览、Markdown 引用复制与图片库入口；插入的是快照，后续修改绘图不自动更新。
- 导入：`.excalidraw` 先经过 `lib/excalidrawScene.ts` 的 `restore` 校验/规范化，损坏或恢复后无元素的文件拒绝建库；iframe/embeddable 关闭。
- 历史版本：编辑器顶栏「历史版本」打开 `components/drawings/DrawingVersionDialog.tsx`，列出最近 20 个归档版本，支持 PNG 预览（动态加载 `lib/excalidrawSnapshot.ts`）、下载 `.excalidraw`、二次确认恢复；恢复前会先保存当前未保存修改并携带最新 `base_version`，409 进入现有版本冲突提示。
- 模板：「新建绘图」打开 `components/drawings/DrawingTemplateDialog.tsx`，提供空白画布与 6 套内置静态模板（`web/src/settings/drawingTemplates/index.ts`：流程图、系统架构图、对比矩阵、时间线、组织架构、发布流程）；卡片用本地 SVG 缩略预览，选择后经 `normalizeExcalidrawScene` 规范化并通过 `POST /api/drawings` 创建。
- 回收站：管理页「全部绘图 / 回收站」标签切换；移入回收站后可在回收站搜索、恢复、彻底删除或清空，恢复保留版本与缩略图；备份不包含回收站。
- 回归：`scripts/e2e/drawings_mvp.py` 启动全新临时实例验证浏览器后退保存、损坏导入、缩略图、SVG 导出、备份恢复、账号切换、回收站、未登录重定向与 CSP 外部请求。

### 2.2 文章编辑器插入绘图

- 文章编辑器顶部「插入 → 插入绘图」打开 `DrawingPickerModal`：按当前公众号搜索/分页展示绘图缩略图，显式携带当前账号头。
- 选择绘图后动态加载 `lib/excalidrawSnapshot.ts`（按需加载 `@excalidraw/excalidraw`，不进入文章编辑器首屏、不引入 Excalidraw CSS），用 `restore` 恢复场景并 `exportToBlob` 导出 PNG 快照（长边 2000/1400/1000 逐级控制在 10MB 内）。
- 快照复用 `apiUploadImage` 上传当前公众号图片库（关键字「绘图」），再通过 `insertAtCursor` 插入 `![名称](/uploads/...)`；空画布或损坏场景提示失败且不插入。插入的是快照，绘图后续修改需重新插入。
- 复制到公众号/导出 HTML 仍复用正文的 `/uploads/` 自动转 data URL 链路。

## 3. 状态管理

### 3.1 `useAuthStore`

- `bootstrap()`：`/api/auth/status` → 若已初始化再 `/api/auth/me` 恢复会话
- `setup/login/logout/changePassword`；`handleUnauthorized()` 响应全局 `moge:unauthorized` 事件
- 退出或 401 时同时 `useAccountStore.getState().reset()`

### 3.2 `useAccountStore`

- 状态：`accounts`、`activeAccountId`、`activeAccount`、`ready/loading/error`
- 当前账号持久化：`localStorage["moge-account-id"]`，每次变更调用 `setApiAccountId()` 同步到 `apiFetch`
- `ensureLoaded()` 登录后按需加载账号列表；`switchAccount(id)` 切换；`createAccount/updateAccount/removeAccount` 自动维护列表与当前账号
- `syncFromStorage()` 配合 `storage` 事件实现多标签页账号同步
- 新建/编辑弹窗：`components/account/AccountDialog.tsx`（名称、简介、颜色色板、自定义颜色、头像上传/移除）；新建后自动切换到新公众号

### 3.3 `useThemeStore`

- `light/dark` 主题，持久化 `localStorage`，切换 `document.documentElement.classList` 的 `dark` 类

### 3.4 `useEditorStore`

见 [editor-design.md](./editor-design.md)。

## 4. API 封装（`web/src/lib/api.ts`）

- `apiFetch<T>(url, options)` 统一处理：
  - 非 FormData 自动设置 `Content-Type: application/json`
  - 自动注入 `X-Account-Id`（当前账号存在时；跳过 `/api/auth/*`、`/api/accounts*`、`/api/health`）
  - `credentials: 'same-origin'` 带 HttpOnly Cookie
  - 401 时派发 `moge:unauthorized` 事件（登录/初始化请求可跳过）
  - 非 2xx 解析 JSON `error` 抛出 `ApiError`；204 返回 `undefined`；非 JSON 返回 Blob（备份下载）
- 所有接口返回值有 TS 类型（User、Account、ArticleMeta/Detail、Preset、DashboardData、McpToken、TrashItem、UploadItem、UploadGroup、HealthInfo 等）
- 特殊：编辑器关闭前最终保存（`saveNow(true)`）使用原生 `fetch(..., keepalive: true)`，但同样手动注入 `X-Account-Id` 请求头

## 5. 侧边栏与视觉规范

### 5.1 AppShell

- 展开宽度 260px / 收起 64px，收起状态持久化 `moge-sidebar-collapsed`
- 左上角品牌区：
  - 展开：品牌 Mark + 公众号名称 + 「公众号工作区」副标题 + `ChevronsUpDown` 上下箭头；**不显示账号头像**（避免与 Logo 重复）
  - 收起：只显示当前公众号头像按钮（点击展开账号下拉）
  - 下拉：切换公众号（头像/名称/文章数/当前勾选）、新建公众号、公众号管理
- 「新建文章」主按钮使用 `CirclePlus` 圆圈加号图标；头部区域无底部分隔线
- 顶栏面包屑：`墨格 MOGE / 当前公众号 / 页面标题`
- 用户菜单在侧边栏底部（账号与设置、退出登录）
- `<Outlet key={activeAccountId} />`：切换公众号时强制页面重新挂载并拉取新账号数据

### 5.2 设计系统

- 主题 token 在 `web/src/index.css`：浅色背景 `#f6f8f7`、主色 `#0f766e`、深色模式完整变量覆盖
- 组件圆角：`--radius: 0.625rem`；卡片 `rounded-xl border bg-card shadow-xs`
- 图标默认 `size-4`；紧凑工具栏图标 `size-3.5`；纯图标按钮需 `title` 与 `aria-label`
- 下拉框统一使用 `components/ui/select.tsx`（Radix Select），禁止恢复原生 `<select>`
- 主题色按钮/徽标使用 `bg-primary text-primary-foreground`

## 6. 图片库交互设计

组件：`components/editor/ImageLibraryModal.tsx` 中的 `ImageLibraryManager`（图片库页与编辑器插入弹窗复用）与 `ImageLibraryModal`。

### 6.1 上传

- 上传入口是图片网格**第一格卡片**，与图片卡片等高（图片卡片总高度），空库时保持正方形
- 支持点击选择 / 拖入整个网格上传；选中自定义分组时上传自动归入该分组
- 支持 PNG / JPG / GIF / WEBP，单张 ≤10MB

### 6.2 分组与搜索

- 分组标签栏：`全部图片`、`未分组`、自定义分组 + 数量；右侧「新建」「管理」
- 管理分组弹窗：重命名（内联输入）、删除（行内二次确认；删除后图片回到未分组）
- 「全部素材」标题旁默认仅显示一个搜索图标；点击后**同一个容器原地向右展开为输入框**（32px → 256px，带边框/阴影渐显），图标始终在输入框内部左侧
- 搜索支持名称、原始文件名、关键字，空格分词 AND 匹配，跟随当前分组范围
- 失焦规则：有搜索内容时点击外部不收起、不清空；空内容时点击外部收起；`Esc` / 图标 / 清除后空载失焦可收起并清空

### 6.3 图片卡片

- 图片区：点击预览（编辑器弹窗内点击为「插入正文」）；悬浮显示操作提示；左上角复选框用于多选；「全部图片」视图下显示分组徽标
- 底部信息区固定布局，避免状态切换导致高度跳动：
  - 名称独占一行，点击名称变为内联输入框（`h-6` 固定高度，`Enter`/失焦保存，`Esc` 取消）
  - 第二行：`文件大小 · timeago 时间`，右侧操作按钮垂直居中
  - 默认只显示三个点（`MoreHorizontal`）；悬浮卡片时显示复制、编辑、删除按钮；支持触屏点击展开，移出卡片自动收起
- 预览弹窗：大图、名称、分组/大小/时间/实际尺寸、关键字；操作：复制地址、编辑名称与分组、关闭

### 6.4 选中浮动条

- 选中图片后在图片库卡片**顶部居中**出现悬浮胶囊条（`selection-bar-in` 220ms 从上到下淡入动画），不占用页面布局高度
- 内容：取消选择圆形按钮、分隔线、主题色数字徽标 +「张图片已选」、分隔线、全选当前分组、移动到分组、红色删除所选
- 按钮尺寸 24px，条内 `gap-2`、`px-3 py-2`
- 编辑器图片库弹窗内使用吸底紧凑布局，避免遮挡弹窗底部

### 6.5 编辑图片弹窗

- 显示名称（1-100 字）、关键字（≤200 字，逗号/空格分隔，用于搜索）、所属分组
- 保存调用 `PUT /api/uploads/{name}`，只改元数据，物理 URL 不变

## 7. 其他页面约定

- **Backup**：导入卡片提供「同时恢复备份中的全局样式方案与设置」复选框，默认不勾选；确认弹窗文案随勾选状态动态说明；成功 toast 标明是否恢复全局配置与安全快照文件名
- **McpAccess**：令牌列表展示公众号授权范围（全部公众号 / 名称列表）；创建令牌弹窗支持「全部公众号」或多选具体公众号；展示 5 个 MCP 工具说明
- **Accounts**：卡片网格展示头像、名称、简介、文章数、创建时间；支持切换、编辑、归档删除（至少保留一个）
- **Dashboard / Images / Backup / MCP / Editor** 均显示当前公众号上下文
- **文章库**：搜索防抖 300ms、状态标签页、文章分组筛选（全部/未分组/自定义分组）与分组管理/移动弹窗、分页条数 Radix Select（20/50/100）、Markdown 导入、发布状态切换、移入回收站确认、标题复制图标（`copyText`）
- **排版工作台新增**：精选风格预设（`settings/markdown/stylePresets.ts`）、文末作者介绍（`utils/markdown/authorIntro.ts`，随文章 style 保存）、背景纹理预设（`lib/backgroundPatterns.ts`）、发布前检查（`lib/preflight.ts` + `PreflightDialog`）、图片画廊组件 `Gallery01` 与插入弹窗（`GalleryInsertDialog`）、布局组件大类 `Layout`（Spacer01/Divider01/Columns01/ImageText01/LayoutBox01/Callout01/Steps01/Compare01/StatGrid01）与图文混排插入弹窗（`ImageTextInsertDialog`）、富文本粘贴转 Markdown（`lib/pasteMarkdown.ts`）、快捷命令面板（`CommandPalette`，`Ctrl/⌘+Shift+P`）、复制失败手动复制弹窗（`ManualCopyDialog`）

## 8. 构建与分包

- 页面组件全部 `React.lazy`；主入口 JS 约 700KB（未压缩）
- Mermaid 在 `lib/mermaidRuntime.ts` 中按需动态 `import('mermaid')`，由 `lib/mermaidTheme.ts` 按文章主题/主色/字体/字号生成 5 套视觉变体；`renderer.ts` 只输出占位节点；Prettier 在 `formatDoc` 中动态加载插件；避免进入首屏主包
- 编辑器/模板页加载独立的 `markdownEngine` chunk（约 1.4MB，含 highlight.js 等）
- Go 服务启用 gzip 压缩；静态资源长缓存 `immutable`
- `index.html` 中 MathJax 配置必须保持外置文件（CSP `script-src 'self'`）
