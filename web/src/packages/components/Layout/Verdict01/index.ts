import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../index.d'

function parseVerdict(text: string) {
  let eyebrow = '最终判断'
  let title = ''
  let body = ''
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const match = /^(eyebrow|title|body)\s*[:：]\s*(.*)$/i.exec(line)
    if (!match) continue
    const key = match[1].toLowerCase()
    const value = match[2].trim()
    if (key === 'eyebrow') eyebrow = value || eyebrow
    else if (key === 'title') title = value
    else if (key === 'body') body = value
  }
  return { eyebrow, title, body }
}

export const Verdict01Config: FenceComponent = {
  fence: true,
  key: 'Verdict01',
  title: '最终判断',
  category: ChatCategoryEnum.CONTENT,
  categoryName: ChatCategoryEnumName.CONTENT,
  package: PackagesCategoryEnum.LAYOUT,
  keywords: ['判断', '结论', 'verdict', '摘要', '观点', '卡片'],
  insert:
    '```Verdict01\neyebrow: 最终判断\ntitle: 真正的护城河来自品牌表达系统\nbody: 模块必须解决新的阅读任务，否则只是换皮。\n```',
  styles: {
    wrap: {
      margin: '24px 0',
      padding: '16px 18px',
      'border-radius': '10px',
      'background-color': '#fbf7f4',
      border: '1px solid #eedfd6',
      'box-sizing': 'border-box',
    },
    eyebrow: {
      margin: '0 0 10px',
      'font-size': '12px',
      'font-weight': '700',
      'line-height': '1.6',
      color: 'var(--md-primary-color)',
    },
    dot: {
      display: 'inline-block',
      width: '8px',
      height: '8px',
      'border-radius': '50%',
      'background-color': 'var(--md-primary-color)',
      'margin-right': '6px',
      'vertical-align': 'middle',
    },
    title: {
      margin: '0 0 6px',
      'font-size': '16px',
      'font-weight': '700',
      'line-height': '1.55',
      color: '#2c2522',
    },
    body: {
      margin: '0',
      'font-size': '13px',
      'line-height': '1.8',
      color: '#62524b',
    },
  },
  render({ text, key, style }: FenceRenderContext) {
    const { eyebrow, title, body } = parseVerdict(text)
    if (!title && !body) {
      return `<section data-name="${key}" style="${style('wrap')}">最终判断：请填写 title / body</section>`
    }
    return `<section data-name="${key}" style="${style('wrap')}"><div style="${style('eyebrow')}"><span style="${style('dot')}"></span>${escapeHtml(eyebrow)}</div>${title ? `<div style="${style('title')}">${escapeHtml(title)}</div>` : ''}${body ? `<p style="${style('body')}">${escapeHtml(body)}</p>` : ''}</section>`
  },
}
