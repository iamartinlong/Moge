import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../index.d'

function parseFaq(text: string) {
  let title = ''
  const items: Array<{ question: string; answer: string }> = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const titleMatch = /^title\s*[:：]\s*(.+)$/i.exec(line)
    if (titleMatch) {
      title = titleMatch[1].trim()
      continue
    }
    const parts = line.split('|').map((part) => part.trim())
    items.push({ question: parts[0] || '', answer: parts.slice(1).join(' | ') })
  }
  return { title, items }
}

export const Faq01Config: FenceComponent = {
  fence: true,
  key: 'Faq01',
  title: '常见问题',
  category: ChatCategoryEnum.CONTENT,
  categoryName: ChatCategoryEnumName.CONTENT,
  package: PackagesCategoryEnum.LAYOUT,
  keywords: ['FAQ', '常见问题', '问答', 'faq', '问题'],
  insert:
    '```Faq01\ntitle: 常见问题\n可以自定义组件吗？ | 可以，通过围栏代码块使用内置组件。\n支持导出吗？ | 支持导出 Markdown 与 HTML。\n```',
  styles: {
    wrap: {
      margin: '20px 0',
    },
    heading: {
      margin: '0 0 10px',
      'font-size': '14px',
      'font-weight': '700',
      'line-height': '1.6',
      color: 'var(--md-primary-color)',
    },
    item: {
      padding: '10px 0',
      'border-bottom': '1px dashed #dfe8e4',
    },
    question: {
      margin: '0',
      'font-size': '13px',
      'font-weight': '700',
      'line-height': '1.7',
      color: '#1f2d29',
    },
    answer: {
      margin: '4px 0 0',
      'font-size': '12px',
      'line-height': '1.8',
      color: '#62736d',
    },
  },
  render({ text, key, style }: FenceRenderContext) {
    const { title, items } = parseFaq(text)
    if (!items.length) {
      return `<section data-name="${key}" style="${style('wrap')}">常见问题：请按「问题 | 回答」格式填写</section>`
    }
    const list = items
      .map(
        (item) =>
          `<section style="${style('item')}"><p style="${style('question')}">${escapeHtml(item.question)}</p>${item.answer ? `<p style="${style('answer')}">${escapeHtml(item.answer)}</p>` : ''}</section>`
      )
      .join('')
    const heading = title
      ? `<section style="${style('heading')}">${escapeHtml(title)}</section>`
      : ''
    return `<section data-name="${key}" style="${style('wrap')}">${heading}${list}</section>`
  },
}
