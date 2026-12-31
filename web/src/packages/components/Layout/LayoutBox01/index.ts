import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../index.d'

function parseBox(text: string) {
  let variant = 'card'
  let padding = 16
  let radius = 8
  const bodyLines: string[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    const variantMatch = /^(?:variant|style)\s*[:：]\s*(plain|card|tint|dashed)$/i.exec(line)
    if (variantMatch) {
      variant = variantMatch[1].toLowerCase()
      continue
    }
    const paddingMatch = /^padding\s*[:：]\s*(\d{1,3})$/i.exec(line)
    if (paddingMatch) {
      padding = Math.min(48, Math.max(0, Number(paddingMatch[1])))
      continue
    }
    const radiusMatch = /^radius\s*[:：]\s*(\d{1,3})$/i.exec(line)
    if (radiusMatch) {
      radius = Math.min(32, Math.max(0, Number(radiusMatch[1])))
      continue
    }
    bodyLines.push(raw)
  }
  return { variant, padding, radius, body: bodyLines.join('\n').trim() }
}

export const LayoutBox01Config: FenceComponent = {
  fence: true,
  key: 'LayoutBox01',
  title: '通用容器',
  category: ChatCategoryEnum.CONTAINER,
  categoryName: ChatCategoryEnumName.CONTAINER,
  package: PackagesCategoryEnum.LAYOUT,
  keywords: ['容器', '盒子', 'box', 'layout', '内边距'],
  insert:
    '```LayoutBox01\nvariant: card\npadding: 16\nradius: 8\n这里是容器内容，支持 Markdown。\n```',
  styles: {
    base: {
      margin: '20px 0',
      'box-sizing': 'border-box',
    },
    card: {
      border: '1px solid var(--md-primary-color)',
      'background-color': '#ffffff',
    },
    plain: {
      border: '0',
    },
    tint: {
      'border-left': '4px solid var(--md-primary-color)',
      'background-color': '#f7faf9',
    },
    dashed: {
      border: '1px dashed var(--md-primary-color)',
    },
  },
  render({ text, key, style, parseMarkdown }: FenceRenderContext) {
    const data = parseBox(text)
    const variantStyle = style(data.variant)
    const wrap = `${style('base')};padding:${data.padding}px;border-radius:${data.radius}px;${variantStyle}`
    return `<section data-name="${key}" style="${wrap}">${parseMarkdown(data.body || '&nbsp;')}</section>`
  },
}
