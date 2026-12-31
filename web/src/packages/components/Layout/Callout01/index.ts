import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../index.d'

const CALLOUT_TYPES: Record<
  string,
  { label: string; border: string; background: string; titleColor: string }
> = {
  info: {
    label: '说明',
    border: 'var(--md-primary-color)',
    background: '#f6faf9',
    titleColor: 'var(--md-primary-color)',
  },
  tip: {
    label: '提示',
    border: 'var(--md-primary-color)',
    background: '#f6faf9',
    titleColor: 'var(--md-primary-color)',
  },
  warning: { label: '注意', border: '#d98b2b', background: '#fff8ec', titleColor: '#b45309' },
  success: { label: '完成', border: '#16a34a', background: '#f0fdf4', titleColor: '#15803d' },
}

function parseCallout(text: string) {
  let type = 'tip'
  let title = ''
  const bodyLines: string[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    const typeMatch = /^type\s*[:：]\s*(info|tip|warning|success)$/i.exec(line)
    if (typeMatch) {
      type = typeMatch[1].toLowerCase()
      continue
    }
    const titleMatch = /^title\s*[:：]\s*(.+)$/i.exec(line)
    if (titleMatch) {
      title = titleMatch[1].trim()
      continue
    }
    bodyLines.push(raw)
  }
  return { type, title, body: bodyLines.join('\n').trim() }
}

export const Callout01Config: FenceComponent = {
  fence: true,
  key: 'Callout01',
  title: '提示框',
  category: ChatCategoryEnum.CONTENT,
  categoryName: ChatCategoryEnumName.CONTENT,
  package: PackagesCategoryEnum.LAYOUT,
  keywords: ['提示', '注意', '警告', 'callout', 'tip', '说明'],
  insert: '```Callout01\ntype: tip\ntitle: 小提示\n这里是提示内容，支持 Markdown。\n```',
  styles: {
    wrap: {
      margin: '20px 0',
      padding: '12px 14px',
      'border-left': '4px solid var(--md-primary-color)',
      'border-radius': '6px',
      'box-sizing': 'border-box',
    },
    title: {
      margin: '0 0 6px',
      'font-size': '13px',
      'font-weight': '700',
      'line-height': '1.5',
    },
  },
  render({ text, key, style, parseMarkdown }: FenceRenderContext) {
    const data = parseCallout(text)
    const meta = CALLOUT_TYPES[data.type] || CALLOUT_TYPES.tip
    const wrap = `${style('wrap')};border-left-color:${meta.border};background-color:${meta.background};`
    const title = data.title || meta.label
    return `<section data-name="${key}" style="${wrap}"><section style="${style('title')};color:${meta.titleColor};">${escapeHtml(title)}</section>${parseMarkdown(data.body || '&nbsp;')}</section>`
  },
}
