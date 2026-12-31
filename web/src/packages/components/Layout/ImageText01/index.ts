import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../index.d'

type ImageTextData = {
  image: string
  alt: string
  position: 'left' | 'right'
  ratio: number
  title: string
  body: string
}

function parseImageText(text: string): ImageTextData {
  let image = ''
  let alt = ''
  let position: 'left' | 'right' = 'left'
  let ratio = 35
  let title = ''
  const bodyLines: string[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!image && /^(?:image|src)\s*[:：]\s*(.+)$/i.test(line)) {
      image = line
        .replace(/^(?:image|src)\s*[:：]\s*/i, '')
        .trim()
        .replace(/^<|>$/g, '')
      continue
    }
    if (!alt && /^alt\s*[:：]\s*(.*)$/i.test(line)) {
      alt = line.replace(/^alt\s*[:：]\s*/i, '').trim()
      continue
    }
    if (!title && /^title\s*[:：]\s*(.+)$/i.test(line)) {
      title = line.replace(/^title\s*[:：]\s*/i, '').trim()
      continue
    }
    const posMatch = /^position\s*[:：]\s*(left|right|左|右)$/i.exec(line)
    if (posMatch) {
      position = /right|右/i.test(posMatch[1]) ? 'right' : 'left'
      continue
    }
    const ratioMatch = /^ratio\s*[:：]\s*(\d{1,3})$/i.exec(line)
    if (ratioMatch) {
      ratio = Math.min(50, Math.max(25, Number(ratioMatch[1])))
      continue
    }
    bodyLines.push(raw)
  }
  return { image, alt, position, ratio, title, body: bodyLines.join('\n').trim() }
}

export const ImageText01Config: FenceComponent = {
  fence: true,
  key: 'ImageText01',
  title: '图文混排',
  category: ChatCategoryEnum.COLUMN,
  categoryName: ChatCategoryEnumName.COLUMN,
  package: PackagesCategoryEnum.LAYOUT,
  keywords: ['左图右文', '右图左文', '图文', 'image-text', '混排'],
  insert:
    '```ImageText01\nimage: /uploads/example/image-text.jpg\nalt: 产品截图\nposition: left\nratio: 35\ntitle: 标题或要点\n这里写说明文字，支持 Markdown。\n```',
  styles: {
    wrap: {
      display: 'flex',
      'align-items': 'flex-start',
      margin: '20px 0',
      width: '100%',
      'box-sizing': 'border-box',
    },
    imageCol: {
      flex: '0 0 35%',
      'min-width': '0',
      'box-sizing': 'border-box',
    },
    textCol: {
      flex: '1 1 0',
      'min-width': '0',
      'box-sizing': 'border-box',
      'word-break': 'break-word',
      'overflow-wrap': 'anywhere',
    },
    img: {
      width: '100%',
      height: 'auto',
      display: 'block',
      'border-radius': '6px',
      'box-sizing': 'border-box',
    },
    title: {
      margin: '0 0 4px',
      'font-size': '15px',
      'font-weight': '700',
      'line-height': '1.6',
    },
    empty: {
      margin: '16px 0',
      padding: '12px',
      border: '1px dashed var(--md-primary-color)',
      'border-radius': '6px',
      color: '#7c8a86',
      'font-size': '13px',
      'text-align': 'center',
    },
  },
  render({ text, key, style, parseMarkdown }: FenceRenderContext) {
    const data = parseImageText(text)
    if (!/^(https?:\/\/|\/uploads\/)/i.test(data.image)) {
      return `<section data-name="${key}" style="${style('empty')}">图文混排：请填写 image: 图片地址（/uploads/... 或 https://...）</section>`
    }
    const imageCol = `<section style="${style('imageCol')};flex-basis:${data.ratio}%;padding-${data.position === 'left' ? 'right' : 'left'}:12px;"><img src="${escapeHtml(data.image)}" alt="${escapeHtml(data.alt)}" style="${style('img')}" /></section>`
    const titleHtml = data.title
      ? `<section style="${style('title')}">${escapeHtml(data.title)}</section>`
      : ''
    const textCol = `<section style="${style('textCol')};padding-${data.position === 'left' ? 'left' : 'right'}:12px;">${titleHtml}${parseMarkdown(data.body || '&nbsp;')}</section>`
    const inner = data.position === 'right' ? `${textCol}${imageCol}` : `${imageCol}${textCol}`
    return `<section data-name="${key}" style="${style('wrap')}">${inner}</section>`
  },
}
