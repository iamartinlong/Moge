# 编辑器自定义组件扩展机制评估与改进方案

> 评审日期：2026-12-30
> 范围：`web/src/packages/`（组件定义与面板数据）、`web/src/utils/markdown/renderer.ts`（围栏分发与 marked 渲染器）、`web/src/lib/markdownEngine.ts`（渲染入口与净化）、`web/src/components/editor/ComponentPanel.tsx`、`web/public/llms.txt`
> 目标：保留“Markdown 围栏代码块 = 排版组件”的语法，收敛注册、分发、类型契约与渲染状态，让后续新增组件成为低心智负担的常规操作。
> 面向开发者的操作步骤见 [editor-component-guide.md](./editor-component-guide.md)。

## 1. 结论

- **语法层方向合理，继续保留**：围栏代码块 + 纯函数输出内联样式 HTML，与“文章 `.md` 是真相源、MCP/AI 可直接写文章、微信公众号需要内联 CSS”的定位契合。
- **实现层需要收敛**：当前只适合按模板复制同类组件；新增新前缀/新类别/交互型组件时容易出现静默失败、多处手工同步和全局渲染状态问题。
- 评分（10 分制）：语法与产品契合度 8；新增同类组件便利度 6；新类型/交互组件扩展性 4；类型契约 4；测试与文档同步保障 2。

## 2. 当前机制与优点

```text
组件定义：web/src/packages/components/<分类>/<组件>/index.ts
  ConfigType { key, title, category, option.content, styles, render(text, baseStyle) }
  ↓ 分类 index.ts 手工汇总
web/src/packages/index.ts
  packagesList（面板数据，含 Charts）
  packagesComponentList（仅 DecorateList + HeadingList，不含 Charts）
  findComponent(key) 线性查找
  ↓
web/src/utils/markdown/renderer.ts code() 渲染器
  lang.startsWith('mermaid' | 'scroll' | 'Border' | 'Heading' | 'Card' | 'Timeline') 分流
  → findComponent(lang).render(text, styleMapping.base)
  ↓
web/src/lib/markdownEngine.ts
  marked.parse → 脚注/附加样式 → DOMPurify 净化
  ↓
预览 / 复制到公众号（toWeChatHtml）/ 导出 HTML 共用
```

做得好的地方：

1. 组件以围栏代码块存在于 `.md` 中，纯文本、可读、可迁移，备份/MCP/搜索无额外成本；AI 只需按 `llms.txt` 输出围栏即可排版。
2. 组件是同步纯字符串渲染，不依赖 React/iframe/脚本，产物适合直接内联为公众号 HTML。
3. 组件样式使用 `var(--md-primary-color)`，预览由外层 CSS 变量驱动，复制/导出由 `toWeChatHtml` 替换为实际主色，主题联动成立。
4. 预览、模板预览、复制、导出统一走 `renderMarkdown` → DOMPurify → `solveForWeChat`，安全与公众号后处理链路集中。
5. 已有组件面板搜索插入与 `llms.txt` Agent 文档入口。

## 3. 问题清单

### P0-1 围栏分发硬编码前缀，未命中时静默吞内容

- `renderer.ts:172-205` 为 `scroll/Border/Heading/Card/Timeline` 写了 5 段重复分支；新增前缀/新类别必须记得改这里，漏改时退化为普通代码高亮，无报错且无测试拦截。
- `lang.startsWith(...)` 与 `findComponent(lang)` 精确匹配不一致：`marked` 的 `token.lang` 是完整 info string。Key 前缀命中但查找失败（如 ```` ```Card01 说明 ````、`Card99`、`scrollable`）时 `res?.render` 返回 `undefined`，被 marked 包装器转为空字符串，**该块在预览和导出中直接消失**。
- `packagesComponentList`（`web/src/packages/index.ts:13`）漏掉 `ChartList`，与面板使用的 `packagesList` 不一致；Mermaid 因特例未暴露，未来非 Mermaid 图表组件会“面板能插入、预览不渲染”。
- `ConfigType` 混用“插入片段”（`h1`–`h6`，`render` 返回空串，见 `Heading/Common/H1/index.ts:20-25`）与“围栏组件”，列表无字段区分；因此不能简单改成统一 `findComponent` 查找，否则 ```` ```h1 ```` 会命中空 render 消失。

### P0-2 全局 `marked` 单例随预览不断累积扩展，脚注状态未重置

- `markdownEngine.ts:19, 73-78` 使用模块级单例 renderer，每次 `renderMarkdown`（几乎每次输入刷新预览）都调用 `setOptions`。
- `renderer.ts:132-136` 的 `setOptions` 内执行 `marked.use(markedAlert({ styles }))`。marked v18 的 `use()` 会把 `walkTokens` 与 extension renderer 包装在旧实现之上，只增不减：每次预览刷新叠加一层闭包链，长时间编辑存在内存累积与 walkTokens 递归加深问题。
- `initRenderer` 的 `footnotes` 数组只在 `reset()` 清空（`renderer.ts:105-136`），但 `reset` 从未被调用；开启脚注/引用模式后每次预览都会继续追加，脚注编号与列表跨渲染重复；组件内 `parseMarkdown` 的内嵌链接也进入同一数组。
- `TemplateModal.tsx:32-39` 通过临时修改全局主题并在关闭时 `refreshPreview()` 恢复，说明全局可变渲染状态已造成跨界面污染，后续并行预览/对比预览难以实现。

### P1-1 组件契约弱、类型全为 `any`，新组件靠复制粘贴

- `ConfigType`（`web/src/packages/index.d.ts:8-22`）：`option?: any`、`render?: any`、`styles?: any`、`[key: string]: any`；`render` 可选且无输入输出契约，组件依赖隐式 `this.styles` / `this.key`（`Card01/index.ts:56-88`），解构方法即失效；`baseStyle` 为 `any`。
- 输入为“按行位置约定”的裸文本，每个组件自己 `split('\n')` / `trim()`，无校验与缺字段兜底，已出现行为分叉：`Card06/index.ts:46` 注释掉了 `parseMarkdown(rows)`，正文不解析 Markdown，与 `llms.txt` 统一描述不一致；`Card09`/`Timeline01` 解析整段、`Card10` 取前三行后解析，字段约定不统一。
- `image` 指向的 `card01.png` 等资源不存在且面板未使用；`chartKey`、`conKey`、`chartFrame`、`package`、`FetchComFlagType` 等旧字段只写不读，增加新组件认知噪音。
- “组件返回信任 HTML、最终由 `renderMarkdown` 净化”只是隐式约定，组件内 `${title}` 直接拼接；所有出口目前都经过 DOMPurify，但缺少注释/类型约束，复用 `render()` 到别处会绕过净化。

### P1-2 元数据与文档多处手工同步，无组件测试

- 分类在 `packages/index.d.ts`、`packages/index.ts`、`ComponentPanel.tsx:9-13` 与各分类 index 多处维护。
- 新增组件需手改静态文件 `web/public/llms.txt`；`EditorComponentsDoc.tsx:85` 写死“49 个组件”；`keywords`、`diagramType` 未在 `ConfigType` 声明，仅靠 index signature 供 `ComponentPanel.tsx:31-40` 搜索使用。
- 全仓没有组件渲染单测、快照测试或 e2e，49 个字符串拼接组件回归完全依赖人工看预览。

### P2-1 异步/交互型组件无统一扩展协议

- Mermaid 需要 DOM 后处理，但未纳入组件机制闭环：`renderer.ts:175-177` 输出 `data-mermaid-pending` 占位，`Editor.tsx:401-427` 预览 effect 调用 `mermaidRuntime`，复制/导出链路再单独渲染。后续嵌入绘图、画廊、需测量 DOM 的组件将没有标准挂载点，只能继续在 Editor、store、复制/导出中堆特例。

## 4. 目标设计

### 4.1 统一围栏解析与注册表

- `renderer.ts` 只保留一个入口：`const fence = (lang || '').trim().split(/\s+/)[0]`，通过 `Map` 精确查找已注册围栏组件；未注册回退为普通代码块或明确错误占位，**不允许静默空白**。
- 保留 Mermaid 显式分支，后续迁入占位水合协议。
- 新增 `packages/registry.ts` 作为唯一真相源，导出：`allComponents`、`fenceComponentMap`、`panelGroups`、`searchIndex`、组件总数。渲染器、`ComponentPanel`、`llms.txt` 生成脚本、文档计数全部从这里派生。
- 分类 `index.ts` 仍保留显式导入（可读性优先），后续可选升级为 `import.meta.glob` 自动发现；新增组件收敛为“建目录 + 注册一行”。

### 4.2 显式区分配置类型，去掉 `any`

```ts
type ComponentBase = {
  key: string
  title: string
  category: string
  keywords?: string[]
  insert: string          // 面板插入的 Markdown 片段（h1-h6 归入这里）
}

type FenceComponent = ComponentBase & {
  fence: true
  styles: Record<string, Record<string, string>>
  render(ctx: {
    text: string
    baseStyle: Record<string, string>
    parseMarkdown: (md: string) => string
    field: (lines: string[], index: number) => string
  }): string
}
```

- `h1`–`h6` 不再伪装为围栏组件（`fence: false` 或独立 `SnippetConfig`）。
- `render` 改用显式 `ctx` 参数而非 `this`，可在组件外测试与复用。
- 清理无用旧字段，保留项需写注释说明用途。
- 统一字段解析与转义 helper；是否解析 Markdown 变为显式选项（解决 `Card06` 类分叉）。
- 明确安全契约：组件只返回 HTML 片段，必须由 `renderMarkdown` 末尾 DOMPurify 净化；组件内用户文本仍建议 `escapeHtml` 做纵深防御。

### 4.3 修复全局渲染状态

- `markedAlert` 只注册一次，样式通过闭包读取当前 `styleMapping`；或在 `renderMarkdown` 内使用独立 `Marked` 实例（推荐，彻底隔离模板预览与编辑器预览）。
- 每次渲染前重置脚注状态；组件不得通过全局隐式状态读写脚注。
- 渲染配置按需缓存 CSS 解析结果，避免每次击键重复 `css2json`。

### 4.4 面板与 AI 文档自动同步

- 脚本从 `registry.ts` 生成 `web/public/llms.txt`，CI/测试校验仓库内文件与生成结果一致。
- `EditorComponentsDoc` 的组件数量改为读取注册表或动态接口。
- 面板缩略图改用 `option.content` 现场渲染小样，不再依赖不存在的 `image` 字段。

### 4.5 异步组件占位水合协议（P2）

- 需要 DOM 后处理的组件 `render` 只输出带 `data-component` 与源码的统一占位节点；预览 effect 与复制/导出链路共用 runtime 注册表，Mermaid 作为第一个实现迁入。
- 导出时未水合的占位有明确降级（保留源码或错误卡片），不影响其他静态组件。

## 5. 分阶段实施清单

### M1（P0）正确性与静默失败收口

- [x] `renderer.ts` 用统一 `Map` 精确查找替代 5 段 `startsWith` 分支，保留 Mermaid 特例；未命中不再输出空内容
- [x] 修正 `packagesComponentList` 与 `packagesList` 的不一致，登记表收敛到 `registry.ts`
- [x] 修复 `setOptions` 重复 `marked.use(markedAlert)` 累积；`renderMarkdown` 前重置脚注（改为每次渲染独立 `Marked` 实例）
- [x] 新增注册表校验与渲染测试：Key 唯一、围栏 Key 不与 hljs 语言/`mermaid` 冲突、`render(insert)` 返回非空字符串、`Card99`/大小写/带 info meta 的围栏回退行为、脚注跨渲染不重复、恶意 HTML 净化断言
- 验收：`pnpm -C web typecheck`、`pnpm -C web build`、`pnpm -C web test:editor` 通过；复制/导出结果与预览一致

### M2（P1）类型契约、注册表与文档同步

- [x] 拆分 `SnippetComponent` / `FenceComponent`，去掉 `ConfigType` 的 `any` 与隐式 `this`，render 改为 `ctx` 参数
- [x] 增加字段解析/转义 helper（`packages/helpers.ts`），统一各组件的字段约定与 Markdown 解析开关（修复 `Card06` 行为分叉、`Card04` 非法 `content: ''` 样式）
- [x] `ComponentPanel` 改读 `registry.ts`；`llms.txt` 改为脚本生成并加一致性校验；`EditorComponentsDoc` 计数动态化
- [x] 清理旧字段（`chartKey`/`conKey`/`image`/`chartFrame` 等）
- 验收：新增一个同前缀组件只需新建组件文件 + 分类 index 一行；新增一个新前缀组件无需改 `renderer.ts`；`llms.txt` 与注册表自动一致；全部组件渲染测试通过

### M3（P2）异步组件水合与性能

- [x] 定义占位 + runtime 注册表协议，Mermaid 迁入，预览与复制/导出共用（`lib/componentRuntime.ts` 的 `hydrateComponents` / `registerComponentHydrator`，占位节点带 `data-component="mermaid"`）
- [x] 组件渲染结果按 `key + text + 样式版本` 缓存或防抖，避免每次击键重复解析组件内 Markdown（注意引用/脚注模式下缓存需避免跳过后处理副作用）
- 验收：Mermaid 预览/切换主题/复制导出现有行为不回归；新增需要 DOM 后处理的组件无需修改 `Editor.tsx` 特例

## 6. 兼容性与约束

- **不破坏既有文章数据**：现有围栏 Key（`Card01`–`Card10`、`Border01`、`Timeline01`、`scroll`、`scroll-200`、`Heading*`、`HeadingR01/R02`、`mermaid`）与 `h1`–`h6` 插入片段语义保持不变；如需规范化命名只允许新增别名，不重命名旧 Key。
- **安全底线不变**：预览与导出必须继续经过 DOMPurify，组件不得绕过 `renderMarkdown` 直接渲染；新增组件测试需覆盖 `<img onerror>` 等注入不执行。
- **CSP 不变**：不向 `index.html` 添加内联脚本，不引入 `unsafe-eval`。
- **性能与包体**：水合 runtime 仅按需动态加载（遵循 Mermaid/Excalidraw 现有懒加载模式）。
- 相关现状文档：`editor-design.md` 第 2、7、8 节；工作日志与待办见 `worklog.md`。

## 7. 实施记录

- 2026-12-30：完成 M1、M2 与 M3 的占位水合协议部分。
  - 新增 `web/src/packages/registry.ts`、`helpers.ts`、`llmsExport.ts`；`packages/index.ts` 保留兼容 re-export。
  - `web/src/packages/index.d.ts` 以 `FenceComponent` / `SnippetComponent` / `FenceRenderContext` 取代 `any` 配置；32 个静态组件迁移到 `render({ text, key, style, parseMarkdown })`，`h1`–`h6` 与 Mermaid 配置改为仅插入片段，`Card06` 恢复 Markdown 正文解析。
  - `renderer.ts` 改为按围栏首个 token 精确查表，未注册/小写/片段围栏回退普通代码块；`markdownEngine.ts` 每次渲染创建独立 `Marked` 实例并缓存 CSS 解析结果，移除全局 `marked.use` 累积与脚注跨渲染残留。
  - 新增 `web/scripts/generate-llms-txt.mjs`（`llms:generate` / `llms:check`）生成 `public/llms.txt`；新增 `web/scripts/test-editor-components.mjs`（`test:editor`，依赖 `jsdom`）覆盖注册表、全部组件示例渲染、围栏回退、脚注稳定性、XSS 净化与 llms.txt 一致性；CI 前端任务增加 `pnpm test:editor`。
  - M3 占位水合：新增 `web/src/lib/componentRuntime.ts`，Mermaid 作为首个 hydrator 注册，`Editor.tsx` 预览与复制/导出统一走 `hydrateComponents`。
  - 未完成部分：组件渲染结果缓存/预览防抖（M3 第二项）留待后续性能专项。
- 2026-12-31：完成 M3 第二项。
  - `web/src/utils/markdown/renderer.ts` 增加组件渲染缓存（最多 200 条 LRU），key 包含组件 key、围栏文本与样式签名（含 `legend` 等影响 `parseMarkdown` 的选项）；引用/脚注模式下跳过缓存，避免组件内 `parseMarkdown` 的脚注副作用被跳过。
  - `web/src/stores/editor.ts` 的输入预览刷新改为 120ms 防抖（`schedulePreviewRefresh`），复制/导出/样式切换等显式 `refreshPreview()` 会立即刷新并取消防抖定时器。
  - `web/scripts/test-editor-components.mjs` 新增缓存命中、样式变更失效、文本变更失效与引用模式绕过缓存测试。
