# 可滚动内容卡片研究规划

> 日期：2027-01-01
> 状态：已实施（见第 6 节实施记录）
> 参考：截图中的 Terms of Service 卡片（标题 + 副标题 + 固定高度滚动正文 + footer 操作区）

## 1. 结论

新增 `ScrollCard01`「滚动内容卡片」，吸收截图中的结构，但**不渲染 footer 按钮**：

- 公众号正文里的 `<button>` / `<a>` 交互不可靠，即使显示成按钮，粘贴后也无法执行点击动作；放置无功能的 Accept/Decline 按钮会误导读者。
- footer 改为可选静态内容：**标签（tags）** 或 **说明文字（footer）**，两者可同时存在。
- 正文区域支持 Markdown，固定 `height` + `overflow-y:auto` 滚动；与现有 `Scroll01` / `Scroll02` 的区别是有卡片容器、标题/副标题、标签与 footer。

## 2. 现有组件分析

- `Scroll01` / `Scroll02`（「滚动条-100/200」）：只有固定高度文本区 + 边框，无标题、副标题、标签、footer，且正文只做 `escapeHtml` 不支持 Markdown。
- `LayoutBox01`：通用容器，无滚动。
- `Callout01` / `Alert01`：提示样式，不是滚动内容容器。
- 因此需要独立的 `ScrollCard01`，不破坏现有 `Scroll01/02` 兼容性。

## 3. 设计

### 语法

````markdown
```ScrollCard01
title: 服务条款
subtitle: 接受前请阅读以下条款
height: 180
tags: 协议 | 条款 | 说明
footer: 更新于 2027-01-01
这些条款适用于你对工作区的使用，包括对共享文档、项目文件和协作工具的访问。

你需要对上传的内容负责，并确保团队拥有查看或编辑这些内容的相应权限。
```
````

### 参数

| 参数 | 说明 |
| --- | --- |
| `title` | 卡片标题（可选） |
| `subtitle` / `description` | 标题下方说明（可选） |
| `eyebrow` | 标题上方的胶囊标签（可选） |
| `height` | 正文滚动区最大高度，80–480px，默认 180px（超出范围自动截断） |
| `tags` | footer 标签，`|` 分隔，例如 `协议 | 条款`；也支持重复 `tag:` 行 |
| `footer` | footer 右侧/下方的说明文字（可选） |
| 其余行 | 正文 Markdown（标题、列表、加粗等，经过 `parseMarkdown()` 解析） |

### 渲染结构

```text
section(卡片边框/圆角)
  ├─ section(header：eyebrow + title + subtitle)
  ├─ section(body：max-height + overflow-y:auto + Markdown 正文)
  └─ section(footer：tags 胶囊 + footer 文本，可选)
```

- **不使用 `<button>`**，footer 只使用 `span/section` 静态标签；按钮方案不实现。
- 所有用户文本继续 `escapeHtml`，正文走 `parseMarkdown` + `renderMarkdown` DOMPurify；无脚本/事件/外链 CSS。
- 样式使用现有中性色 + `var(--md-primary-color)`；所有样式内联。
- 滚动区使用 `overflow-y:auto; max-height:<height>px; -webkit-overflow-scrolling:touch; scrollbar-width:thin;`。

## 4. 公众号兼容性与风险

1. **滚动是否生效**：公众号对 `overflow-y:auto` + 固定高度的支持取决于客户端版本；现有 `Scroll01` 已采用相同思路，但仍需真机验证。若某版本不支持滚动，内容会按正常文档流展开（不会丢失内容）。
2. **按钮不可用**：公众号正文会清洗按钮/交互，或粘贴后无法点击；因此明确不提供 footer 按钮，改为标签/说明文字。
3. **复制后的静态样式**：`solveForWeChat` 会内联样式并保留 `max-height/overflow`；需要验证不同手机宽度下的高度与滚动条表现。
4. **嵌套 Markdown 块**：正文解析后的 `<p>` 默认 margin 可能让滚动区首尾留白；组件外层 padding 已预留，后续可做首尾 margin 清理。
5. **高度上限**：限制 80–480px，避免误填超大值导致卡片占用整篇文章；默认 180px 接近截图比例。

## 5. 备选方案（不采用）

- **保留 footer 按钮**：仅视觉像按钮，公众号中无交互；容易误导用户，不采用。
- **footer 做成链接**：公众号正文外链通常不可点击或受限；如需链接应放在正文或通过「推荐阅读」处理。
- **复用 Scroll01 增加参数**：会改变旧组件插入语义；新增 `ScrollCard01` 保持向后兼容。

## 6. 实施记录

- 2027-01-01：新增 `ScrollCard01` 组件，归入「布局」分类；支持 `title/subtitle/eyebrow/height/tags/footer` 与 Markdown 正文；footer 只输出静态标签/说明，不渲染按钮；`height` 限制 80–480px。
- 测试：`test:editor` 增加滚动卡片渲染、Markdown 正文、标签/footer、无 `<button>`、高度上限用例；组件总数 75 → 76；`llms.txt` 自动生成。
