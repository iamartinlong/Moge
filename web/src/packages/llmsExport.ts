import { componentCount, packagesList } from './registry'
import { PackagesCategoryEnum, type ComponentConfig } from './index.d'

const CODE_FENCE = '````'

function cleanInsert(insert: string): string {
  return insert.trim().replace(/[ \t]+$/gm, '')
}

function renderComponentDoc(item: ComponentConfig): string {
  const lines: string[] = [`#### ${item.title}（Key: \`${item.key}\`）`, '']
  if (item.diagramType) {
    lines.push(`- 图表类型：\`${item.diagramType}\``)
  }
  lines.push(`- 分类：${item.categoryName}`, '', '示例：', '', `${CODE_FENCE}markdown`)
  lines.push(cleanInsert(item.insert))
  lines.push(CODE_FENCE)
  return lines.join('\n')
}

function renderSection(title: string, items: ComponentConfig[]): string {
  return [`### ${title}`, ...items.map(renderComponentDoc)].join('\n\n')
}

export function buildLlmsTxt(): string {
  const headings = packagesList[PackagesCategoryEnum.HEADINGS]
  const layout = packagesList[PackagesCategoryEnum.LAYOUT]
  const decorates = packagesList[PackagesCategoryEnum.DECORATES]
  const charts = packagesList[PackagesCategoryEnum.CHARTS]
  const mermaidCount = charts.length

  const parts: string[] = [
    `# 墨格 MOGE 编辑器组件 llms.txt`,
    `> 本文件描述墨格 MOGE 排版工作台支持的 Markdown 与自定义组件语法，供 AI Agent 在通过 MCP 创建文章（create_article）时直接编写可正确排版的正文。`,
    `## 使用方式

- 普通正文使用标准 Markdown：标题、段落、列表、引用、表格、图片、链接、代码块、数学公式等。
- 自定义排版组件使用 Markdown 围栏代码块书写，语法为：

${CODE_FENCE}markdown
\`\`\`组件Key
组件参数 / 正文内容
\`\`\`
${CODE_FENCE}

- \`组件Key\` 必须与下文列出的 Key 完全一致（区分大小写）；组件内部参数一般按「一行一个字段」书写，具体顺序请参考各组件示例。
- 组件样式由文章当前的主题风格、主题主色、字体、字号和样式方案统一控制，正文中不要硬编码颜色或字体；如需指定样式方案，先用 MCP 工具 \`list_presets\` 获取真实 \`preset_id\`。
- 组件块之间建议留空行；不要把组件语法放进行内代码或转义字符中。
- 不支持在组件内再嵌套自定义组件；图片请使用 Markdown 图片语法，上传后使用 \`upload_image\` 返回的 \`markdown\` 字段。`,
    `## 通用规范

- 文章标题使用 \`#\`，章节使用 \`##\` / \`###\`；标题层级清晰，正文段落尽量简短。
- 图片独占一行：\`![图片说明](/uploads/<account_id>/<file>)\`，不要在 URL 外再包代码块。
- 需要图表时优先使用 Mermaid 组件（见下方 ${mermaidCount} 种图表示例），并保留完整的 Mermaid 代码块。
- 卡片、边框、时间轴、自定义标题等组件的文本字段支持常规 Markdown（如加粗、链接、行内代码），但不要写 \`<script>\`、\`<iframe>\`、表单等不安全 HTML。
- 创建文章后默认保存为草稿，请在回复中给出文章 ID、标题和排版链接 \`/design/<文章ID>\`。`,
    `## 组件目录（共 ${componentCount} 个组件）`,
    renderSection(`排版组件 / 标题（Headings）`, headings),
    renderSection(`布局组件（Layout）`, layout),
    renderSection(`装饰组件（Decorates）`, decorates),
    renderSection(`图表组件（Charts / Mermaid）`, charts),
    `## 示例：组合一篇文章

${CODE_FENCE}markdown
# 文章标题

引入段落，使用标准 Markdown 写作。

\`\`\`Heading01
章节标题
章节引入正文，可继续写多行。
\`\`\`

\`\`\`Card01
要点标题
要点内容 1
要点内容 2
\`\`\`

\`\`\`Timeline01
2026 年：完成第一版
2027 年：发布正式版本
\`\`\`

\`\`\`mermaid
graph LR
  A[开始] --> B[完成]
\`\`\`
${CODE_FENCE}`,
    `## 提示

- 本文件可通过 MCP 接入页面中的「编辑器组件」标签在线查看、复制或下载。
- 需要 MCP 操作说明时，请同时阅读内置 Skill：\`/skills/moge-wechat-publisher/SKILL.md\`。`,
  ]

  return `${parts.join('\n\n')}\n`
}
