import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../index.d'

function parseAudience(text: string) {
  let title = ''
  const items: string[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const titleMatch = /^title\s*[:：]\s*(.+)$/i.exec(line)
    if (titleMatch) {
      title = titleMatch[1].trim()
      continue
    }
    const fitMatch = /^fit\s*[:：]\s*(.+)$/i.exec(line)
    if (fitMatch) {
      items.push(
        ...fitMatch[1]
          .split('|')
          .map((item) => item.trim())
          .filter(Boolean)
      )
      continue
    }
    items.push(
      ...line
        .split('|')
        .map((item) => item.trim())
        .filter(Boolean)
    )
  }
  return { title, items }
}

export const Audience01Config: FenceComponent = {
  fence: true,
  key: 'Audience01',
  title: '适合人群',
  category: ChatCategoryEnum.CONTENT,
  categoryName: ChatCategoryEnumName.CONTENT,
  package: PackagesCategoryEnum.LAYOUT,
  keywords: ['人群', '适合谁', 'audience', '标签', '读者'],
  insert:
    '```Audience01\ntitle: 这篇适合谁\nfit: 正在写长文的人 | 想建立个人品牌的人 | 需要稳定交付内容的人\n```',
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
    tags: {
      'line-height': '2.2',
    },
    tag: {
      display: 'inline-block',
      margin: '0 8px 8px 0',
      padding: '3px 10px',
      'border-radius': '999px',
      'font-size': '12px',
      'line-height': '1.7',
      'background-color': '#f5faf8',
      border: '1px solid #dcebe5',
      color: '#36524a',
    },
  },
  render({ text, key, style }: FenceRenderContext) {
    const { title, items } = parseAudience(text)
    const heading = title
      ? `<section style="${style('heading')}">${escapeHtml(title)}</section>`
      : ''
    if (!items.length) {
      return `<section data-name="${key}" style="${style('wrap')}">${heading}<section style="${style('tags')}">适合人群：请用 fit: 人群一 | 人群二 填写</section></section>`
    }
    const tags = items
      .map((item) => `<span style="${style('tag')}">${escapeHtml(item)}</span>`)
      .join('')
    return `<section data-name="${key}" style="${style('wrap')}">${heading}<section style="${style('tags')}">${tags}</section></section>`
  },
}
