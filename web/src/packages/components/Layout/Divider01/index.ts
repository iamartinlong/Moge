import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../index.d'

function parseDivider(text: string) {
  let lineStyle = 'solid'
  let label = ''
  let margin = 24
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const styleMatch = /^(?:style\s*[:：]\s*)?(solid|dashed|dotted|gradient)$/i.exec(line)
    if (styleMatch) {
      lineStyle = styleMatch[1].toLowerCase()
      continue
    }
    const textMatch = /^(?:text|label)\s*[:：]\s*(.+)$/i.exec(line)
    if (textMatch) {
      label = textMatch[1].trim()
      continue
    }
    const marginMatch = /^margin\s*[:：]\s*(\d{1,3})$/i.exec(line)
    if (marginMatch) {
      margin = Math.min(80, Math.max(4, Number(marginMatch[1])))
      continue
    }
    if (!label) label = line
  }
  return { lineStyle, label, margin }
}

export const Divider01Config: FenceComponent = {
  fence: true,
  key: 'Divider01',
  title: '分割线',
  category: ChatCategoryEnum.SPACING,
  categoryName: ChatCategoryEnumName.SPACING,
  package: PackagesCategoryEnum.LAYOUT,
  keywords: ['分割线', '分隔', 'divider', '横线', '章节'],
  insert: '```Divider01\nstyle: solid\ntext: 下一章\n```',
  styles: {
    wrap: {
      margin: '24px 0',
    },
    line: {
      border: '0',
      'border-top': '1px solid var(--md-primary-color)',
      margin: '0',
      height: '0',
    },
    row: {
      display: 'flex',
      'align-items': 'center',
      gap: '0',
    },
    side: {
      flex: '1 1 0',
      height: '0',
      'border-top': '1px solid var(--md-primary-color)',
    },
    label: {
      padding: '0 12px',
      'font-size': '12px',
      'line-height': '1.6',
      color: '#8a8094',
      'white-space': 'nowrap',
    },
  },
  render({ text, key, style }: FenceRenderContext) {
    const { lineStyle, label, margin } = parseDivider(text)
    if (label) {
      const border = lineStyle === 'gradient' ? 'solid' : lineStyle
      const sideStyle = `${style('side')};border-top-style:${border};`
      return `<section data-name="${key}" style="${style('wrap')};margin:${margin}px 0;"><section style="${style('row')}"><section style="${sideStyle}"></section><span style="${style('label')}">${escapeHtml(label)}</span><section style="${sideStyle}"></section></section></section>`
    }
    if (lineStyle === 'gradient') {
      return `<section data-name="${key}" style="${style('wrap')};margin:${margin}px 0;"><section style="height:1px;background:linear-gradient(90deg,transparent,var(--md-primary-color),transparent);"></section></section>`
    }
    return `<section data-name="${key}" style="${style('wrap')};margin:${margin}px 0;"><section style="${style('line')};border-top-style:${lineStyle};"></section></section>`
  },
}
