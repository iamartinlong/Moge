# 排版工作台（编辑器）设计

## 1. 整体布局

- 独立全屏路由 `/design`、`/design/:id`，不套 AppShell
- 顶栏：返回文章库、标题输入（最多 64 字）、当前公众号指示、元信息按钮、保存状态按钮、预览/代码切换、手机/PC 预览、复制、导出、更多菜单
- 主体可拖拽分栏（默认 48%，范围 28%-72%，持久化 `moge-editor-split`）：
  - 左侧：CodeMirror 5 Markdown 编辑器（工具栏、组件面板、Markdown 编辑器）
  - 右侧：实时预览区（手机预览宽度可选 320/360/375/390/414/430/480，默认 375，持久化 `moge-mobile-width`；PC 预览铺满）
- 右侧样式面板（`StylePanel`）：精选风格预设、主题、主色、字体/字号、图注、引用、代码块主题、背景色/背景纹理/背景图、文末作者介绍、推荐阅读、自定义 CSS 方案等
- 顶栏「发布前检查」：`lib/preflight.ts` 检查图片地址（本地/base64/防盗链图床/不稳定域名）、宽表格、外链与背景图风险，`PreflightDialog` 提供继续复制/导出 HTML/复制外链图片地址清单
- 顶栏快捷命令面板：`Ctrl/⌘ + Shift + P` 打开 `CommandPalette`，聚合发布前检查、保存、复制、导出、插入模板/图片库/图片画廊/绘图/表格/推荐阅读、切换面板/预览、格式化与样式重置等动作
- 复制失败兜底：Clipboard 失败时打开 `ManualCopyDialog` 自动选中渲染结果供手动复制
- 富文本粘贴：`lib/pasteMarkdown.ts` 将飞书/Notion 等 HTML 转为 Markdown（标题、加粗、列表、链接、图片、表格、代码块等），已在 Markdown 纯文本时保持原样
- 插入图片画廊：`Gallery01` 围栏组件支持左右滑动（`mode: swipe`）与竖排（`mode: vertical`），插入弹窗从当前公众号图片库选择至少两张图片
- 布局组件（`packages/components/Layout/`，独立「布局」面板大类）：`Spacer01` 空白间隔、`Divider01` 分割线、`Columns01` 左右布局、`ImageText01` 图文混排（配套「插入 → 图文混排」弹窗）、`LayoutBox01` 通用容器、`Callout01` 提示框、`Steps01` 步骤条、`Compare01` 对比卡片、`StatGrid01` 数据指标组、`Cards01` 模块卡片、`Metrics01` 关键指标、`Thesis01` 观点信息卡、`Audience01` 适合人群、`Verdict01` 最终判断、`People01` 核心角色、`Cases01` 案例精选、`Pricing01` 方案组合、`Faq01` 常见问题、`Steps02` 操作步骤卡片、`Chat01` 对话记录、`Profile01` 作者名片、`Cta01` 关注引导、`Alert01` 提示条、`MetricCards01` 数据卡片（一行最多 1-2 个）、`Calendar01` 日历（月份/周起始/语言/高亮/范围/相邻月显示；支持节气 `show_terms`、节日 `show_festivals`、法定节假日休/班 `show_holidays`、自定义 `mark`、底部图例 `legend`，数据由 `scripts/generate-calendar-data.mjs` 生成到 `settings/calendarData.ts`）、`ScrollCard01` 滚动内容卡片（标题/副标题/固定高度滚动正文/标签与 footer 文本，不渲染按钮）；均使用内联样式，复制/导出经 `solveForWeChat` 处理

## 2. 渲染管线

```text
Markdown (CodeMirror)
  └─ marked.parse + MDKatex + markedAlert + 自定义 renderer
       ├─ 主题/CSS：css2json → customCssWithTemplate → buildTheme
       ├─ 代码块：highlight.js（代码主题通过 <link id="hljs"> 切换）
       ├─ Mermaid：只输出 `<pre class="mermaid" data-mermaid-pending>` 占位源码，不在此处调用 Mermaid
       ├─ 排版组件：packages 中 76 个纯函数 render（Card/Heading/Border/Timeline/Mermaid 等）
       └─ 脚注/附加 <style>
  └─ DOMPurify 净化（允许 style 标签与安全 SVG/MathML，清理脚本/事件/危险样式）
  └─ 包装为 <section data-tools="stylelish-editor">... 写入 store.output
  └─ 预览区 dangerouslySetInnerHTML（仅接收净化后 HTML）
  └─ 预览 effect 调用 lib/mermaidRuntime.renderMermaidInElement：动态 import('mermaid')，
     buildMermaidConfig 按 theme/primaryColor/fontFamily/fontSize 生成配置，逐个替换占位节点为 SVG
```

安全要求：

- 正文可能来自 MCP 或导入备份，**禁止移除 DOMPurify 净化**
- 如新增允许的 HTML 标签/属性，须评估 XSS 风险并同步安全文档
- 不要在 `index.html` 增加内联脚本（会被 CSP 拦截）；新增全局配置脚本应放 `web/public/assets/` 并外链

## 3. 状态与自动保存（`web/src/stores/editor.ts`）

- 当前文章 `current: ArticleDetail | null`、正文 `editorContent`（CodeMirror 实时同步）、预览输出 `output`
- 样式状态：`primaryColor/theme/fontSize/fontFamily/isUseIndent/legend/isCiteStatus/isMacCodeBlock/codeBlockTheme/background/readmore`
- 样式方案：`presets`、`activePresetId`、`cssConfig`（各方案 CSS 标签页）；`loadPresets` 首次加载全局方案，若为空自动创建「默认方案」；编辑 CSS 防抖保存
- `setEditorContent`：更新正文 → `refreshPreview()` → `scheduleSave()`（防抖自动保存）
- `updateMeta` / 样式修改同样触发防抖保存；空的新稿（无标题/正文）不落库
- `saveNow(final?, skipRouteRewrite?)`：
  - 常规路径走 `apiCreateArticle` / `apiSaveArticle`（`apiFetch` 自动带 `X-Account-Id`）
  - `final=true` 走原生 `fetch(..., keepalive: true)` 用于 `beforeunload`，**必须手动带 `X-Account-Id`**
  - 新稿创建后把 URL 改为 `/design/<id>`（`routeRewriteFn`，`skipRouteRewrite` 可抑制）
- 切篇/离开保护：`flushBeforeSwitch()` 保存上一次文章；`goBack()` 保存失败时二次确认；`beforeunload` 触发最终保存
- 状态：`saveState`（idle/dirty/saving/saved/error）、`lastSavedAt`、`lastError`、`offline`
- 文章加载：`open(id)` 先保存旧稿再读取新稿，使用 `suspendSeq` 挂起序号避免切换竞态；`startDraft(template?)` 初始化空白草稿
- 已知技术债：模块级可变状态（`saveTimer`、`presetsLoaded`、`suspendSeq` 等）不易单元测试；后续应封装为可重置的编辑器会话对象

## 4. 复制到公众号 / 导出

`utils/markdown/index.ts`：

- `toWeChatHtml`：`juice` 内联 CSS、处理 li 嵌套列表、适配微信不支持的 position/变量/节点
- `solveForWeChat`：图片宽高内联 → `toWeChatHtml` → 顶部补零高度空段（纯 SVG 内容复制兼容）→ Mermaid `.nodeLabel` 外层补 xmlns
- Mermaid 渲染统一由 `lib/mermaidRuntime.ts` 负责：预览与复制/导出共用 `renderMermaidInElement`，按当前样式生成 `theme: 'base' + themeVariables` 配置，并设置 `output.cssVariables = false` 让导出的 SVG 颜色为字面量；单个图表语法错误显示错误卡片
- 复制流程（`Editor.tsx`）：`refreshPreview` → 在隐藏容器写入 output → `renderMermaidInElement` 生成当前主题 SVG → `inlineLocalImages` 把 `/uploads/...` 图片转 data URL → `solveForWeChat` → `document.execCommand('copy')`
- 导出 HTML 使用同一 `renderMermaidInElement` + `solveForWeChat` 链路，保证粘贴/导出结果一致且包含渲染后的 SVG
- 导出 Markdown 直接下载正文；导出 HTML 下载完整文档
- `inlineLocalImages` 对 `/uploads/` 开头的图片执行同源 `fetch`；图片路径已包含账号 ID，天然隔离

## 5. 样式方案

- 全局共享，存 `app.db.presets`；前端 `PresetsPage` 可新建/编辑/删除（内置方案不可删）
- 编辑工作台内可切换方案、编辑 CSS；样式修改防抖写回对应预设
- 预设样式 JSON 记录颜色/字号/字体/主题等；`preset_id` 保存到文章 front matter
- 自定义 CSS 由 `css2json` 解析为渲染器 style 映射；使用 `customCssWithTemplate` 合并主题

## 6. 图片库弹窗

- `ImageLibraryModal` 复用 `ImageLibraryManager`，传入 `onInsert`
- 点击图片：插入 `![alt](url)` 到光标位置后关闭弹窗；alt 取 `display_name` 去掉扩展名
- 搜索/分组/批量操作与图片库页一致；选中浮动条吸底显示
- 插入的本地图片在复制/导出时自动内嵌为 data URL

## 7. 模板与组件

- `ARTICLE_TEMPLATES`（`web/src/lib/articleTemplates.ts`）：6 套场景模板（编辑手记、实战教程、活动预告、人物专访、周报盘点、节日散文），`/templates` 页面可预览与用模板新建
- `packages/`：按分类组织（Charts/Mermaid 17 种图表配置、Decorates/Cards/Borders/Timelines/Scrolls、Heading/Common/Recommand/Mores）；`packages/registry.ts` 是唯一注册表，`findFenceComponent` 按围栏首个 token 精确匹配已注册的 `FenceComponent`，未知/小写/仅插入片段（`h1`–`h6`、Mermaid 配置）回退为普通代码块不丢内容；`h1`–`h6` 与 Mermaid 配置为 `SnippetComponent`（仅提供 `insert` 片段）；组件 `render(ctx)` 使用显式 `text/style/parseMarkdown/key` 上下文，不依赖 `this` / 全局 `marked` 状态；组件面板支持按中文名/英文图表类型/关键字搜索（搜索跨全部分类、高亮关键词、自动展开命中分组），提供「全部 / 收藏 / 最近」视图、收藏星标、最近使用（上限 12）、分类折叠持久化（`componentPanelState.ts` / localStorage `moge-editor-component-panel-v1`）、全部展开/收起与 hover/focus 示例预览浮层（`ComponentPreview.tsx`，复用当前主题样式并经 `renderMarkdown` 净化；Mermaid 实时水合为 SVG 并带 LRU 缓存与串行渲染队列）
- `web/public/llms.txt` 由 `web/scripts/generate-llms-txt.mjs` 根据注册表生成（`pnpm -C web llms:generate` / `llms:check`）；组件注册、渲染与净化回归测试：`pnpm -C web test:editor`
- `TemplateModal` 模板快速插入；`ComponentPanel` 组件面板；`TableModal`、`ReadmoreModal`、`CssEditorModal` 等弹窗
- 模板预览同样通过 `renderMarkdown`（已净化）

## 8. 已知限制与演进方向

- 正文输入触发的预览渲染已做 120ms 防抖；CSS 解析结果有缓存；组件围栏结果按 `key + text + 样式签名` 做 LRU 缓存（引用/脚注模式跳过缓存）；长文仍可进一步评估 Web Worker 等离线渲染优化
- 远端代码高亮主题依赖网络（代码高亮主题 URL）；离线场景需本地化主题资源。Mermaid 13 及其图表插件随前端构建产物打包为本地动态 chunk，不依赖外网 CDN
- 编辑器状态模块级单例，后续可拆分为多实例会话、补充单元测试
- `packages` 与 `utils/markdown` 为迁移自旧版 Vue 编辑器的复用代码，存在 `any` 与旧拼写（如 `babckgroundTexture`），改动时保持兼容并逐步类型化
- 自定义组件扩展机制（围栏分发、注册表、类型契约、marked 全局状态与异步组件协议）的评估与改进方案见 [editor-component-extension-plan.md](./editor-component-extension-plan.md)
- 竞品借鉴 P0–P2 已落地：发布前检查、文末作者介绍、精选风格预设、图片画廊组件、富文本粘贴、剪贴板手动兜底、快捷命令面板、背景纹理预设；仍未实现：标题样式独立预设、自动轮播 SVG、预览点击定位原稿、行高/段间距细粒度控件、AI 风格 spec
