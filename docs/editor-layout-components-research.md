# 编辑器布局组件研究与规划

> 日期：2026-12-31
> 状态：P0–P2 核心组件已实施（见第 9 节实施记录）
> 范围：排版工作台组件体系（`web/src/packages/`）、组件面板分类、公众号复制兼容性；不涉及后端接口与数据模型。

## 1. 现状盘点

当前 50 个排版组件按面板大类分为：

- **标题（Headings）**：`h1`–`h6` 插入片段、`Heading01`–`Heading10`、推荐标题等
- **小组件（Decorates）**：
  - `Card01`–`Card10`：卡片/引用类容器
  - `Border01`：单层边框容器
  - `Timeline01`：时间轴
  - `Scroll01` / `Scroll02`：固定高度滚动区
  - `Gallery01`：图片画廊（左右滑动/竖排）
- **图表（Charts）**：17 种 Mermaid 图表

现有组件偏向「装饰性容器」，缺少真正用于组织内容结构的**布局原语**：

- 没有可调高度的空白间隔（用户常说的“中间加高/加间距”）
- 没有左右分栏、左图右文、多列等横向布局
- 没有通用的上下/居中/内边距容器变体
- 没有分割线/章节分隔组件
- 没有提示框、步骤条、对比卡片、数据指标组等常见内容布局
- 组件面板只有「标题 / 小组件 / 图表」分类，布局类组件没有独立归属

## 2. 公众号排版需要哪些布局组件

公众号正文宽度窄（手机约 320–430px），编辑器会过滤 class/外链 CSS/脚本，布局只能依赖**内联样式 + 简单块级结构**。按使用频率与价值，候选布局组件如下：

| 优先级 | 组件 | 典型场景 | 价值 |
| --- | --- | --- | --- |
| P0 | **空白间隔 / Spacer** | 段落之间、图片上下、章节之间增加固定高度 | 最高频；解决“中间加高”刚需；实现最简单 |
| P0 | **分割线 / Divider** | 章节分隔、文末收尾、带文字分隔 | 高频；比单独 `---` 更可控、可带标题 |
| P0 | **左右布局 / Columns** | 左右两栏对比、左右要点、两列清单 | 高频；当前完全缺失 |
| P0 | **左图右文 / ImageText** | 产品图 + 说明、头像 + 简介、图标 + 要点 | 高频；公众号图文混排常见 |
| P1 | **通用容器 / LayoutBox** | 需要统一内边距/浅底/圆角/边框的内容块 | 中高频；可替代部分复杂 Card，便于嵌套组合 |
| P1 | **提示框 / Callout** | 提示、注意、技巧、成功/警告说明 | 高频；教程/测评类文章常用 |
| P1 | **步骤条 / Steps** | 操作步骤、流程说明、教程 | 中高频；比普通有序列表更有层次 |
| P1 | **对比卡片 / Compare** | 优缺点、方案 A/B、前后对比 | 中频；左右两栏的语义化封装 |
| P2 | **数据指标组 / StatGrid** | 2–3 个数字 + 说明（报告/复盘） | 中频；移动端 2 列较稳，3 列需短文本 |
| P2 | **居中/对齐容器** | 图片居中、短句居中、右对齐落款 | 中频；可通过简单容器提供 |
| P2 | **折叠/展开容器** | 附录、长代码、补充阅读 | 低；公众号对 `details`/交互支持不稳定，不建议优先 |
| 不建议 | CSS Grid/三栏以上文本、绝对定位/悬浮、吸顶、动画布局 | — | 公众号清洗风险高、手机宽度不足、兼容性差 |

## 3. 分类设计：建议新增「布局」大类

### 推荐方案：新增独立面板大类 `Layout`

- 面板 Tab 变为：`全部 / 标题 / 布局 / 装饰 / 图表`（5 个 Tab，246px 宽度下每个约 42px，短标签可容纳；需实测 100%–150% 缩放，必要时把计数移到 Tab 下方或省略计数）。
- `PackagesCategoryEnum` 增加 `LAYOUT = 'Layout'`，`PackagesType` 增加对应列表，`registry.ts` 注册 `LayoutList`、`PANEL_CATEGORIES` 增加「布局」。
- 组件面板折叠分组自然多出「布局」；`llms.txt` 自动生成会增加「布局组件（Layout）」分节。
- 组件计数增加后需同步 `test-editor-components.mjs` 与文档中的组件总数。

### 备选方案：放在「小组件」下的子分类

- 改动最小，不改面板 Tab 数量；但布局组件会被卡片/边框/时间轴淹没，发现性差，也不利于后续继续扩展布局体系。
- **结论：推荐独立 `Layout` 大类**；如果希望先低风险验证，可先以 Decorates 子分类实现，稳定后再升级为独立大类。

## 4. 推荐组件规格（MVP 先做 4 个）

所有组件遵循现有 `FenceComponent` 契约：Markdown 围栏代码块、`render(ctx)` 返回内联样式 HTML、经 `renderMarkdown()` DOMPurify 净化、复制/导出走 `solveForWeChat`。

### 4.1 `Spacer01`（空白间隔）

- **用途**：在段落/图片/章节之间插入精确高度的空白，解决“中间加高”。
- **语法**：
  ````markdown
  ```Spacer01
  height: 24
  ```
  ````
- **参数**：`height`（8–120px，默认 24；支持简写 `24` 或 `height: 24`）。
- **渲染**：`<section style="height:24px;line-height:24px;font-size:0;overflow:hidden;">&nbsp;</section>`；用 `&nbsp;` 防止部分客户端折叠空 section。
- **兼容注意**：需在公众号真机验证高度是否被保留；若被折叠可退化为多个空段或 `padding` 容器。
- **面板示例**：`height: 24`。

### 4.2 `Divider01`（分割线）

- **用途**：章节分隔、文末收尾、带文字的分隔标题。
- **语法**：
  ````markdown
  ```Divider01
  style: solid
  text: 下一章
  ```
  ````
- **参数**：
  - `style`：`solid`（默认）/ `dashed` / `dotted` / `gradient`
  - `text`：可选，居中文字；有文字时用「左线 + 文字 + 右线」三段 flex 或 inline-block 实现
  - `margin`：可选上下间距（默认 24px）
- **渲染**：纯 `border-top` 或 `<section>` + 中间文字；颜色使用 `var(--md-primary-color)`，复制时替换为主题主色。
- **兼容注意**：`gradient` 分割线依赖 `linear-gradient`，公众号可能过滤；默认 `solid`，gradient 作为可选并加提示。

### 4.3 `Columns01`（左右布局）

- **用途**：左右两栏对比、左右要点、两列清单。
- **语法**：
  ````markdown
  ```Columns01
  ratio: 1:1
  left:
  左侧内容（支持 Markdown）
  right:
  右侧内容（支持 Markdown）
  ```
  ````
- **参数**：
  - `ratio`：`1:1`（默认）/ `1:2` / `2:1` / `1:1.5` 等简单比例
  - `left:` / `right:`：分隔符行；内容支持段落、列表、图片、加粗等 Markdown
  - `gap`：可选列间距（默认 12px；用 padding/margin 而非 `gap`，兼容性更稳）
- **渲染**：
  - 外层 `<section style="display:flex;align-items:flex-start;margin:20px 0;">`
  - 两列 `flex: <比例> 1 0;min-width:0;box-sizing:border-box;padding-right/left`；用 `word-break:break-word`
  - 每列内容用 `parseMarkdown()` 解析；注意首尾 `<p>` 默认 margin 可能造成两列不齐，组件可在输出后做简单样式清理或提示用户使用短内容
  - 备选兼容方案：`display:inline-block;width:48%;vertical-align:top;`（若真机发现 flex 在旧客户端异常，可切换）
- **限制**：手机端两列内容宽度约 150–170px，只适合短句/短列表；长段落建议用上下结构。组件示例中注明「左右布局适合短内容」。

### 4.4 `ImageText01`（左图右文 / 右图左文）

- **用途**：产品图 + 说明、头像 + 简介、图标 + 要点。
- **语法**：
  ````markdown
  ```ImageText01
  image: /uploads/<account>/<name>.png
  alt: 产品截图
  position: left
  ratio: 35
  标题或要点
  这里写说明文字，支持 Markdown。
  ```
  ````
- **参数**：
  - `image` / `src`：图片地址（图片库 `/uploads/...` 或 https 外链）
  - `alt`：可选
  - `position`：`left`（默认）/ `right`
  - `ratio`：图片宽度百分比（25–50，默认 35；文字占剩余宽度）
  - 其余行作为正文（支持 Markdown，解析后放入文字列）
- **渲染**：外层 flex；图片列固定 `flex:0 0 <ratio>%`，图片 `width:100%;height:auto;display:block;border-radius:6px;`；文字列 `flex:1 1 0;min-width:0;padding-left/right:12px;`。右图模式通过 `flex-direction:row-reverse` 或调整 DOM 顺序（DOM 顺序调整对旧客户端更稳）。
- **插入入口**：建议在编辑器「插入」菜单增加「图文混排」弹窗，从图片库选一张图 + 填写标题/正文，自动生成组件语法（降低手写门槛）；也可以先在组件面板提供示例，用户手动替换 URL。
- **复制兼容**：图片仍由现有 `inlineLocalImages` 把 `/uploads/` 转 data URL，保证粘贴到公众号不丢图。

## 5. 二期候选组件规格

### 5.1 `LayoutBox01`（通用容器）

- 语法：`variant: plain|card|tint|dashed`、`padding: 16`、`radius: 8`，正文为 Markdown。
- 作用：提供统一的内边距/浅底/边框容器，适合作为其他组件的组合基础；与现有 `Border01`/`Card01` 区分：更轻量、无固定装饰。
- 兼容：只用 `background-color`/`border`/`border-radius`/`padding`，公众号支持稳定。

### 5.2 `Callout01`（提示框）

- 语法：
  ````markdown
  ```Callout01
  type: tip
  title: 小提示
  这里是提示内容，支持 Markdown。
  ```
  ````
- `type`：`info` / `tip` / `warning` / `success`；使用主题主色派生浅底 + 左边框，不依赖图标字体（可用纯文字标签或简单符号）。
- 适合教程/测评/操作说明；颜色需避免硬编码，使用 `var(--md-primary-color)` 与中性色。

### 5.3 `Steps01`（步骤条）

- 语法：用分隔行组织步骤，例如：
  ````markdown
  ```Steps01
  ## 1. 准备素材
  说明文字
  ## 2. 上传图片
  说明文字
  ```
  ````
  或每行 `1. 标题 | 内容`；实现前需确定多行正文的解析规则，避免和 Markdown 标题冲突。
- 渲染：左侧序号圆点 + 竖线，右侧标题/正文；用 section 嵌套，不依赖绝对定位。

### 5.4 `Compare01`（对比卡片）

- 在 `Columns01` 基础上加左右标题/标签（如「优点 / 缺点」「方案 A / 方案 B」），并支持不同强调色。
- 本质是 Columns 的语义化封装；可在 Columns 稳定后复用其布局逻辑。

### 5.5 `StatGrid01`（数据指标组）

- 2 列（推荐）或 3 列短数字：大数字 + 说明；每项 `flex:1`，用间距分隔；3 列在 375px 下每列约 105px，只适合短数字/短标签。
- 适合复盘、报告、数据总结；可作为后续组件。

### 5.6 居中/对齐容器

- 可选 `Align01`：`center` / `right` / `left`，支持图片、短句、落款；注意 Moge 工具栏已有 `<center>` 快捷插入，优先级较低。

## 6. 公众号兼容性约束（实现前必须遵守）

1. **只用内联样式**：`solveForWeChat` 会把样式内联并替换主题变量；组件不得依赖 class、外部 CSS、`<style>` 中的布局规则（预览可读但复制会丢）。
2. **避免 CSS Grid**：`display:grid`、`grid-template-columns` 在公众号客户端兼容性差；统一用 `display:flex`（图片画廊已验证可用）或 `display:inline-block`/table 回退。
3. **避免 `gap`**：部分旧客户端不支持 flex `gap`；用子项 `padding`/`margin` 实现间距。
4. **避免绝对定位/悬浮/吸顶/动画**：公众号会清洗或不稳定；布局只用文档流。
5. **宽度与换行**：所有列 `box-sizing:border-box; min-width:0; word-break:break-word; overflow-wrap:anywhere`；图片 `max-width:100%; height:auto`。
6. **移动端宽度优先**：两栏适合短内容；三栏仅用于数字/短标签；长文本用单栏上下结构。
7. **空白与高度**：Spacer 用 `&nbsp;` + 固定高度，避免空 section 被折叠；需要在公众号真机验证。
8. **安全**：所有用户文本 `escapeHtml`；图片 URL 仅允许 `/uploads/` 或 `http(s)`；组件输出仍经 `renderMarkdown()` DOMPurify；不得引入脚本/事件/外链 CSS。
9. **MCP / llms.txt**：新组件需在 `registry.ts` 注册，`llms:generate` 自动生成示例，`test:editor` 校验示例渲染、无代码块回退、XSS 净化与组件总数。
10. **真机验证清单**：预览（手机/PC）→ 复制到公众号 → 手机微信查看：左右列不换行/不溢出、图片不变形、Spacer 高度保留、Divider 颜色跟随主题、复制后样式完整。

## 7. 建议实施顺序

### 阶段 1（P0，建议先做）
- 新增 `Layout` 面板大类与 `Spacer01`、`Divider01`、`Columns01`、`ImageText01`
- 新增「插入 → 图文混排」弹窗（图片库选图 + 标题/正文）
- 更新组件面板分类 Tab、`llms.txt`、组件测试计数与文档
- 真机验证：Spacer 高度、Columns 两栏、ImageText 图片内嵌与排版

### 阶段 2（P1）
- `LayoutBox01`、`Callout01`、`Steps01`、`Compare01`
- 组件面板搜索关键词、示例预览浮层（已有）自动覆盖新组件
- 真机验证：提示框颜色、步骤条竖线、对比卡片

### 阶段 3（P2）
- `StatGrid01`、`Align01`、更多布局预设（如三列指标、图文卡片变体）
- 评估是否在组件面板增加「最近使用/收藏」已有能力之外的「布局模板」组合（例如“左右图文 + 提示框 + 步骤条”一键插入）

## 8. 实施记录

- 2026-12-31：完成独立「布局」面板大类与 9 个布局组件：
  - `Spacer01` 空白间隔（height 8–120px）、`Divider01` 分割线（solid/dashed/dotted/gradient + text + margin）、`Columns01` 左右布局（ratio/left/right/gap）、`ImageText01` 图文混排（image/alt/position/ratio + 正文）
  - `LayoutBox01` 通用容器（plain/card/tint/dashed）、`Callout01` 提示框（info/tip/warning/success）、`Steps01` 步骤条、`Compare01` 对比卡片、`StatGrid01` 数据指标组
  - 新增「插入 → 图文混排」弹窗 `ImageTextInsertDialog`；组件面板新增「布局」Tab；`llms.txt` 自动增加 Layout 分节；组件总数 50 → 59；`test:editor` 覆盖全部组件示例渲染与注册校验
  - 待真机验证：Spacer 高度是否保留、Columns/Compare/ImageText 在手机微信的换行与宽度表现、Steps/Callout 颜色；仍未实现 `Align01` 与折叠容器
  - 2027-01-01 补充：参考信息卡片排版新增 4 个内容布局组件：`Cards01` 模块卡片（标题 + 2/3 列卡片：`标签 | 标题 | 说明 | accent`）、`Metrics01` 关键指标（标题 + 指标卡片：`标签 | 数值 | 说明 | accent`）、`Thesis01` 观点信息卡（eyebrow/title/subtitle/note）、`Audience01` 适合人群（title + fit 标签）；组件总数 59 → 63
  - 2027-01-01 再补充：参考落地页信息块新增 `Verdict01` 最终判断（eyebrow/title/body）、`People01` 核心角色（姓名 | 职责标签 | 说明 | accent）、`Cases01` 案例精选（案例 | 指标 | 说明 | accent）、`Pricing01` 方案组合（方案 | 价格 | 说明 | accent）、`Faq01` 常见问题（问题 | 回答）；组件总数 63 → 68
  - 2027-01-01 三补充：参考内容块新增 `Steps02` 操作步骤卡片（序号 | 标题 | 说明 | 备注）、`Chat01` 对话记录（user/assistant 气泡，支持可选 `border` 整体边框）、`Profile01` 作者名片（name/avatar/role/bio/tags/note/link）、`Cta01` 关注引导（eyebrow/title/body/primary/secondary/footer）、`Alert01` 提示条（default/info/success/warning/error）；组件总数 68 → 73
  - 2027-01-01 四补充：新增 `MetricCards01` 数据卡片（指标 | 数值 | 趋势 | 状态说明 | 补充说明 | up/down；`columns` 限制 1-2，一行最多 2 个）；组件总数 73 → 74
  - 2027-01-01 五补充：新增 `Calendar01` 日历组件（`month: YYYY-MM`、`week_start: sunday/monday`、`locale: zh/en`、`highlight`/`range`、`show_adjacent`、`note`；纯静态 42 格月视图，不依赖 JS/外部库；组件总数 74 → 75

## 9. 待确认决策（已按推荐默认值实施）

1. 是否新增独立「布局」面板大类（推荐），还是先放在「小组件」下？
2. P0 是否包含 `ImageText01` 插入弹窗，还是先提供组件示例手动填 URL？
3. Spacer 高度范围与预设（8/12/16/24/32/48/64px）是否合适？
4. 是否需要「三列」布局（仅建议用于数字/短标签）？
5. `Columns01` 内容是否只支持短 Markdown（推荐），还是需要支持嵌套卡片/图片画廊等复杂组件？（嵌套组件当前 `llms.txt` 明确不支持组件内再嵌套组件，建议保持不嵌套。）
