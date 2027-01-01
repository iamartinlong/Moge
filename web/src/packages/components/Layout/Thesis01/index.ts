import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../index.d'

function parseThesis(text: string) {
  let eyebrow = ''
  let title = ''
  let subtitle = ''
  let note = ''
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const match = /^(eyebrow|kicker|title|subtitle|note)\s*[:：]\s*(.*)$/i.exec(line)
    if (!match) continue
    const key = match[1].toLowerCase()
    const value = match[2].trim()
    if (key === 'eyebrow' || key === 'kicker') eyebrow = value
    else if (key === 'title') title = value
    else if (key === 'subtitle') subtitle = value
    else if (key === 'note') note = value
  }
  return { eyebrow, title, subtitle, note }
}

export const Thesis01Config: FenceComponent = {
  fence: true,
  key: 'Thesis01',
  title: '观点信息卡',
  category: ChatCategoryEnum.CONTENT,
  categoryName: ChatCategoryEnumName.CONTENT,
  package: PackagesCategoryEnum.LAYOUT,
  keywords: ['观点', '信息卡', '金句', 'thesis', '摘要', 'infographic'],
  insert:
    '```Thesis01\neyebrow: 信息卡\ntitle: 让一句判断先被读者看到\nsubtitle: 把最重要的判断排成一张文字视觉摘要\nnote: 一张信息卡只讲一个判断，适合教程、发布和中段转场\n```',
  styles: {
    wrap: {
      margin: '24px 0',
      padding: '18px 16px',
      'border-radius': '10px',
      'background-color': '#f7faf9',
      border: '1px solid #e1ece8',
      'box-sizing': 'border-box',
    },
    eyebrow: {
      display: 'inline-block',
      padding: '2px 8px',
      'border-radius': '999px',
      'font-size': '11px',
      'font-weight': '600',
      'line-height': '1.6',
      'background-color': 'var(--md-primary-color)',
      color: '#ffffff',
      'letter-spacing': '0.5px',
    },
    title: {
      margin: '10px 0 6px',
      'font-size': '20px',
      'font-weight': '700',
      'line-height': '1.45',
      color: '#1f2d29',
      'letter-spacing': '0.2px',
    },
    subtitle: {
      margin: '0',
      'font-size': '13px',
      'line-height': '1.75',
      color: '#4f625b',
    },
    note: {
      margin: '12px 0 0',
      padding: '10px 0 0',
      'border-top': '1px solid #e1ece8',
      'font-size': '12px',
      'line-height': '1.7',
      color: '#7c8a86',
    },
  },
  render({ text, key, style }: FenceRenderContext) {
    const { eyebrow, title, subtitle, note } = parseThesis(text)
    if (!title && !subtitle) {
      return `<section data-name="${key}" style="${style('wrap')}">观点信息卡：请填写 title / subtitle / note</section>`
    }
    const eyebrowHtml = eyebrow
      ? `<span style="${style('eyebrow')}">${escapeHtml(eyebrow)}</span>`
      : ''
    const titleText = title
      ? title
          .split(/\s*[|｜]\s*/)
          .map((part) => escapeHtml(part))
          .join('<br>')
      : ''
    const titleHtml = titleText ? `<div style="${style('title')}">${titleText}</div>` : ''
    const subtitleHtml = subtitle
      ? `<p style="${style('subtitle')}">${escapeHtml(subtitle)}</p>`
      : ''
    const noteHtml = note ? `<p style="${style('note')}">${escapeHtml(note)}</p>` : ''
    return `<section data-name="${key}" style="${style('wrap')}">${eyebrowHtml}${titleHtml}${subtitleHtml}${noteHtml}</section>`
  },
}
