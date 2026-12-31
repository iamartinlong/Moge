# 编辑器新组件开发指南

> 面向需要在排版工作台新增 Markdown 排版组件的开发者。
> 相关文档：[editor-design.md](./editor-design.md)、[editor-component-extension-plan.md](./editor-component-extension-plan.md)、[frontend.md](./frontend.md)。

## 1. 机制总览

编辑器组件以「Markdown 围栏代码块」形式存在文章中，渲染为带内联样式的 HTML 片段：

```text
文章 .md 中的围栏
    │
    ▼
web/src/utils/markdown/renderer.ts  code() 渲染器
    │  取围栏首个 token 作为 Key，按注册表精确匹配（区分大小写）
    ▼
web/src/packages/registry.ts  findFenceComponent(key)
    │  传入 FenceRenderContext：text / style() / parseMarkdown() 等
    ▼
组件 render(ctx) 返回 HTML 字符串
    │
    ▼
web/src/lib/markdownEngine.ts  renderMarkdown()
    │  marked 解析 → 脚注/附加样式 → DOMPurify 净化
    ▼
预览 / 复制到公众号 / 导出 HTML 共用
```

- **唯一注册表**：`web/src/packages/registry.ts` 汇总各分类组件，供渲染器、`ComponentPanel`、`llms.txt` 生成脚本共用。
- **无需改渲染器**：新增组件只需在 `packages/components/` 下新增定义并在分类 `index.ts` 中登记；`renderer.ts` 通过注册表查表，不再硬编码前缀。
- **两类组件**：
  - `FenceComponent`（`fence: true`）：围栏组件，拥有 `styles` 与 `render(ctx)`，是新增排版组件的主要形态。
  - `SnippetComponent`（`fence: false`）：仅插入 Markdown 片段，不参与围栏渲染。`h1`–`h6` 与 Mermaid 示例属于此类（Mermaid 由 `renderer.ts` 特判并走占位水合）。
- **安全边界**：组件只返回 HTML 片段，最终必须经过 `renderMarkdown()` 的 DOMPurify 净化；组件内部对纯文本字段仍应使用 `escapeHtml()` 做纵深防御，对需要解析 Markdown 的正文使用 `ctx.parseMarkdown()`。

## 2. 新增围栏组件（同分类，最常见）

以在「小组件 / 卡片」分类新增 `Card11` 为例。

### 第 1 步：新建组件目录与定义

路径：`web/src/packages/components/Decorates/Cards/Card11/index.ts`

```ts
import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { escapeHtml, field, restFromLine } from '@/packages/helpers'

export const Card11Config: FenceComponent = {
  fence: true,
  key: 'Card11',
  title: '卡片-11',
  category: ChatCategoryEnum.CARD,
  categoryName: ChatCategoryEnumName.CARD,
  package: PackagesCategoryEnum.DECORATES,
  keywords: ['卡片', '引用', 'card'],
  // 面板点击后插入的示例，同时会被写入 llms.txt 作为 AI 示例
  insert: '```Card11\n标题\n正文内容\n```',
  styles: {
    card: {
      margin: '20px 0',
      border: '1px solid var(--md-primary-color)',
      'border-radius': '8px',
      padding: '12px',
    },
    title: {
      color: 'var(--md-primary-color)',
      'font-weight': 'bold',
    },
  },
  render({ text, key, style, parseMarkdown }: FenceRenderContext) {
    const lines = text.split('\n')
    const title = field(lines, 0)
    const body = restFromLine(lines, 1)
    return `
      <section data-name="${key}" style="${style('card')}">
        <section style="${style('title')}">${escapeHtml(title)}</section>
        <section>${parseMarkdown(body)}</section>
      </section>
    `
  },
}
```

字段说明：

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `fence` | 是 | 固定 `true`，表示这是围栏组件 |
| `key` | 是 | 围栏 Key，**全局唯一、区分大小写**；不能与 highlight.js 语言名冲突，不能以 `mermaid` 开头（`test:editor` 会校验） |
| `title` | 是 | 面板与 `llms.txt` 展示名称 |
| `category` / `categoryName` | 是 | 分类枚举与展示名，来自 `web/src/packages/components/index.d.ts` 或分类目录的 `index.d.ts` |
| `package` | 是 | 所属面板大类：`Decorates` / `Headings` / `Charts` / `Collection` |
| `insert` | 是 | 插入示例，`test:editor` 会直接渲染它并断言非空、含内联样式且未回退为代码块 |
| `keywords` | 否 | 面板搜索关键词 |
| `diagramType` | 否 | 图表类型展示（主要用于 Charts 分类） |
| `styles` | 是 | 样式表，键为样式组名，值为 CSS 属性对象；**必须使用 `var(--md-primary-color)` 等主题变量，不要硬编码主题色** |
| `render(ctx)` | 是 | 返回非空 HTML 字符串；抛异常或返回空串时渲染器会回退为代码块 |

`FenceRenderContext` 提供：

- `text`：围栏内原始文本（已去掉首尾围栏行）。
- `key`：组件 Key。
- `baseStyle`：当前主题/样式方案的基础样式。
- `style(...names)`：合并 `baseStyle` 与 `styles` 中指定样式组，返回内联 `style` 字符串。
- `parseMarkdown(markdown)`：解析 Markdown 并套用当前样式（引用/脚注模式下会注册脚注，不要绕过）。

`packages/helpers.ts` 提供的工具：

- `field(lines, index)`：取第 N 行并 `trim()`，缺省为空串。
- `restFromLine(lines, start)`：取从第 N 行起的剩余文本（保留换行）。
- `escapeHtml(text)`：转义 `& < > " '`。
- `mergeStyles(baseStyle, ...styles)`：合并样式对象。

### 第 2 步：在分类 `index.ts` 中登记

`web/src/packages/components/Decorates/Cards/index.ts`：

```ts
import { Card11Config } from './Card11/index'

export default [
  // ...已有组件
  Card11Config,
]
```

`registry.ts` 会自动把它纳入 `packagesList`、`packagesComponentList`、`findFenceComponent` 与 `componentCount`，渲染器、组件面板和 `llms.txt` 无需单独修改。

### 第 3 步：更新测试中的组件总数

`web/scripts/test-editor-components.mjs` 断言了当前组件总数（目前为 `49`）：

```js
await test('registry keys are unique and cover current 49 components', () => {
  const list = registry.packagesComponentList
  assert.equal(list.length, 49)
  assert.equal(registry.componentCount, 49)
  ...
})
```

新增或删除组件后同步修改该数字与测试名称；测试还会自动校验 Key 唯一性、围栏 Key 不与 highlight.js/Mermaid 冲突、全部组件示例可渲染、恶意 HTML 被净化、缓存行为与 `llms.txt` 一致性。

### 第 4 步：重新生成 `llms.txt`

```bash
pnpm -C web llms:generate   # 重新生成 web/public/llms.txt
pnpm -C web llms:check      # 校验与注册表一致（CI 会跑）
```

`web/public/llms.txt` 会作为 MCP「编辑器组件」标签内容提供给 AI Agent，因此 `insert` 示例要能直接复制成正确排版。

### 第 5 步：运行检查并手工验证

```bash
pnpm -C web typecheck
pnpm -C web lint
pnpm -C web format:check
pnpm -C web test:editor
pnpm -C web llms:check
pnpm -C web build
```

在 `http://localhost:5174` 排版工作台中手工确认：

1. 组件面板「小组件」分类能看到新组件，搜索标题/关键词可命中，点击插入示例围栏。
2. 预览区按当前主题主色与样式方案正确渲染；切换主题/主色/字号后样式跟随。
3. 复制到公众号与导出 HTML 结果一致。
4. 输入 `<img src=x onerror=alert(1)>`、`<script>` 等恶意内容不执行，且组件自身字段被转义。

## 3. 新增组件分类或新前缀

### 新前缀但复用已有分类

只要 `key` 与已有 Key 不冲突，直接在分类 `index.ts` 登记即可；`renderer.ts` 不需要改动，未注册的 Key 仍回退为普通代码块。

### 新增分类

1. 在对应 `packages/components/<大类>/index.d.ts` 的 `ChatCategoryEnum` / `ChatCategoryEnumName` 中新增枚举与中文展示名（如需要）。
2. 新建分类目录与 `index.ts`，在分类列表（如 `Decorates/index.ts`）中展开合并。
3. 如果是全新面板大类（当前 `PANEL_CATEGORIES` 只有标题/小组件/图表）：
   - 在 `web/src/packages/index.d.ts` 的 `PackagesCategoryEnum`、`PackagesType` 中增加枚举与字段；
   - 在 `web/src/packages/registry.ts` 的 `packagesList`、`packagesComponentList`、`PANEL_CATEGORIES` 中登记；
   - 按需更新 `llmsExport.ts` 的分节标题与 `ComponentPanel.tsx` 的展示逻辑。

## 4. 新增仅插入片段（Snippet）

不需要围栏渲染、只需向编辑器插入一段 Markdown 时，使用 `SnippetComponent`：

```ts
import { PackagesCategoryEnum, type SnippetComponent } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'

export const H1Config: SnippetComponent = {
  fence: false,
  key: 'h1',
  title: '标题-H1',
  category: ChatCategoryEnum.COMMON,
  categoryName: ChatCategoryEnumName.COMMON,
  package: PackagesCategoryEnum.HEADINGS,
  insert: `# 这是一级标题`,
}
```

注意：`SnippetComponent` 没有 `render`，同 `key` 的围栏代码块不会命中组件，会按普通代码块展示。`test:editor` 对 `fence: false` 的组件会按 `insert` 是否为 `h1`–`h6` 或 Mermaid 占位分别断言。

## 5. 需要 DOM 后处理 / 异步渲染的组件

静态 HTML 无法完成渲染的组件（如 Mermaid、未来需要测量 DOM 或异步绘制的图表）走占位水合协议：

1. 组件 `render()` 输出带 `data-component="<type>"` 的占位节点，并在节点内保留原始源码（参考 `renderer.ts` 中 Mermaid 的 `<pre class="mermaid" data-component="mermaid" data-mermaid-pending="true">`）。
2. 在 `web/src/lib/componentRuntime.ts` 中通过 `registerComponentHydrator({ type, hydrate })` 注册水合器：`type` 与占位节点的 `data-component` 对应，`hydrate(root, options)` 返回处理的节点数。
3. 预览 effect 与复制/导出链路已统一调用 `hydrateComponents()`，无需在 `Editor.tsx` 或导出函数中逐个加特例；水合器依赖的重型库请使用动态 `import()` 懒加载，避免拖大首屏包体。
4. 水合器必须遵守 `options.signal` 取消语义与 `showErrors` 展示约定；未水合时占位节点应保留源码可读。

> 当前 Mermaid 在 `renderer.ts` 有显式特例（因为 `Mermaid01`–`Mermaid17` 在面板中是 `SnippetComponent`，实际文章里写 ```` ```mermaid ````），新增组件不需要照搬特例，直接走占位 + hydrator 即可。

## 6. 样式与安全约定

- **主题变量**：样式只使用 `var(--md-primary-color)` 等主题 CSS 变量；复制到公众号时由 `toWeChatHtml` 替换为实际颜色，禁止硬编码与主题冲突的颜色。
- **内联样式**：微信公众号要求内联样式，组件输出统一通过 `ctx.style()` 生成 `style` 属性，不要把样式放进 `<style>` 标签或依赖 class。
- **转义**：用户输入的纯文本字段（标题、标签等）使用 `escapeHtml()`；允许 Markdown 的正文使用 `parseMarkdown()`。不要直接拼接未转义的用户文本到 HTML。
- **不要绕过净化**：组件返回的 HTML 只能经 `renderMarkdown()` 输出；不要在 React 组件里直接 `dangerouslySetInnerHTML` 组件 `render()` 结果。
- **CSP**：组件不得引入内联 `<script>`、事件处理属性或外部脚本；不依赖 `unsafe-eval`。
- **纯函数与缓存**：`render(ctx)` 应为纯函数（相同 `text`/样式得到相同 HTML），渲染器会按 `key + text + 样式签名` 缓存结果（最多 200 条）；引用/脚注模式（`citeStatus`）会跳过缓存以保证 `parseMarkdown()` 的脚注副作用每次执行。不要依赖模块级可变状态。
- **内容兼容**：不要重命名已有组件的 `key`，否则历史文章围栏会失效；如需别名只允许新增 Key。

## 7. 文档同步清单

新增组件后按需更新：

- [ ] `web/scripts/test-editor-components.mjs` 中的组件总数
- [ ] `pnpm -C web llms:generate` 生成的 `web/public/llms.txt`（必须提交）
- [ ] `docs/frontend.md`、`docs/architecture.md`、`docs/editor-design.md`、`docs/handover.md` 中的组件数量/分类描述
- [ ] 面向用户的文档站：`site-docs/guide/templates.md`、`site-docs/guide/mcp.md`、`site-docs/index.md` 中的组件数量与分类说明
- [ ] `docs/worklog.md` 记录新增组件与验证结果

## 8. 排查

| 现象 | 排查 |
| --- | --- |
| 预览里组件围栏变成了代码块 | Key 拼写/大小写不一致、未在分类 `index.ts` 登记，或 `key` 与 highlight.js 语言名冲突；`test:editor` 会拦截 |
| 面板能看到但预览不渲染 | 检查 `package` 是否与所在大类一致、`fence` 是否为 `true`、`render` 是否返回非空字符串 |
| 切换主题/主色后组件颜色不变 | 样式是否使用了 `var(--md-primary-color)` 而非硬编码颜色 |
| 修改组件后预览仍是旧样式 | 渲染缓存 key 包含样式签名；确认修改的是 `styles` 且样式来自当前方案，必要时刷新页面 |
| 复制到公众号样式丢失 | 检查是否用了 class/`<style>` 而非 `ctx.style()` 生成的内联样式 |
| 组件内 Markdown 不生效 | 正文是否经过 `ctx.parseMarkdown()` 解析 |
| `llms:check` 失败 | 运行 `pnpm -C web llms:generate` 后提交 `web/public/llms.txt` |
| `test:editor` 总数断言失败 | 同步更新 `web/scripts/test-editor-components.mjs` 中的组件数量 |
