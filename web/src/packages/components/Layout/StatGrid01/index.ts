import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../index.d'

function parseStatGrid(text: string) {
  let columns = 2
  const items: Array<{ value: string; label: string }> = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const colMatch = /^columns\s*[:：]\s*(\d)$/i.exec(line)
    if (colMatch) {
      columns = Math.min(3, Math.max(2, Number(colMatch[1])))
      continue
    }
    const parts = line.split('|').map((part) => part.trim())
    if (parts.length >= 2) {
      items.push({ value: parts[0], label: parts.slice(1).join(' | ') })
    } else {
      items.push({ value: line, label: '' })
    }
  }
  return { columns, items }
}

export const StatGrid01Config: FenceComponent = {
  fence: true,
  key: 'StatGrid01',
  title: '数据指标组',
  category: ChatCategoryEnum.CONTENT,
  categoryName: ChatCategoryEnumName.CONTENT,
  package: PackagesCategoryEnum.LAYOUT,
  keywords: ['数据', '指标', '统计', 'stat', '数字', '复盘'],
  insert: '```StatGrid01\ncolumns: 2\n42 | 篇文章\n98% | 满意度\n```',
  styles: {
    wrap: {
      display: 'flex',
      'flex-wrap': 'wrap',
      margin: '16px 0',
      width: '100%',
      'box-sizing': 'border-box',
    },
    item: {
      'box-sizing': 'border-box',
      padding: '8px 6px',
      'text-align': 'center',
    },
    value: {
      display: 'block',
      'font-size': '22px',
      'font-weight': '700',
      'line-height': '1.3',
      color: 'var(--md-primary-color)',
    },
    label: {
      display: 'block',
      margin: '4px 0 0',
      'font-size': '12px',
      'line-height': '1.6',
      color: '#7c8a86',
    },
  },
  render({ text, key, style }: FenceRenderContext) {
    const { columns, items } = parseStatGrid(text)
    if (!items.length) {
      return `<section data-name="${key}" style="${style('wrap')}">数据指标组：请按「数值 | 说明」格式填写</section>`
    }
    const width = `${100 / columns}%`
    const cells = items
      .map(
        (item) =>
          `<section style="${style('item')};flex:0 0 ${width};max-width:${width};"><span style="${style('value')}">${escapeHtml(item.value)}</span><span style="${style('label')}">${escapeHtml(item.label)}</span></section>`
      )
      .join('')
    return `<section data-name="${key}" style="${style('wrap')}">${cells}</section>`
  },
}
