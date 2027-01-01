import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../index.d'

type MetricItem = { label: string; value: string; desc: string; accent: boolean }

function parseMetrics(text: string) {
  let title = ''
  let columns = 2
  const items: MetricItem[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const titleMatch = /^title\s*[:：]\s*(.+)$/i.exec(line)
    if (titleMatch) {
      title = titleMatch[1].trim()
      continue
    }
    const columnsMatch = /^columns\s*[:：]\s*(\d)$/i.exec(line)
    if (columnsMatch) {
      columns = Math.min(3, Math.max(2, Number(columnsMatch[1])))
      continue
    }
    if (line.includes('|')) {
      const parts = line.split('|').map((part) => part.trim())
      const [label, value, desc, style] = parts
      if (parts.length >= 3) {
        items.push({
          label: label || '',
          value: value || '',
          desc: desc || '',
          accent: /accent|强调|主色/i.test(style || ''),
        })
      } else {
        items.push({ label: '', value: label || '', desc: value || '', accent: false })
      }
      continue
    }
    items.push({ label: '', value: line, desc: '', accent: false })
  }
  return { title, columns, items }
}

export const Metrics01Config: FenceComponent = {
  fence: true,
  key: 'Metrics01',
  title: '关键指标',
  category: ChatCategoryEnum.CONTENT,
  categoryName: ChatCategoryEnumName.CONTENT,
  package: PackagesCategoryEnum.LAYOUT,
  keywords: ['指标', '数据', 'metrics', '关键结果', '数字', '卡片'],
  insert:
    '```Metrics01\ntitle: 关键结果\ncolumns: 2\n结构复用 | 56 个主要模块 | 同一篇内容可切到不同主题 | accent\n制作负担 | -42% | 固定骨架后，不再反复重搭版式 | default\n```',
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
    grid: {
      display: 'flex',
      'flex-wrap': 'wrap',
      width: '100%',
      'box-sizing': 'border-box',
    },
    cell: {
      'box-sizing': 'border-box',
      padding: '5px',
    },
    card: {
      height: '100%',
      padding: '12px',
      'border-radius': '10px',
      'box-sizing': 'border-box',
      'background-color': '#fbfdfc',
      border: '1px solid #e5ece9',
    },
    cardAccent: {
      'background-color': '#f5faf8',
      border: '1.5px solid var(--md-primary-color)',
    },
    label: {
      display: 'inline-block',
      padding: '2px 8px',
      'border-radius': '999px',
      'font-size': '11px',
      'line-height': '1.6',
      'font-weight': '600',
      'background-color': '#eef5f2',
      color: '#5f746e',
    },
    labelAccent: {
      'background-color': 'var(--md-primary-color)',
      color: '#ffffff',
    },
    value: {
      display: 'block',
      margin: '8px 0 4px',
      'font-size': '24px',
      'font-weight': '700',
      'line-height': '1.3',
      color: '#1f2d29',
    },
    valueAccent: {
      color: 'var(--md-primary-color)',
    },
    desc: {
      margin: '0',
      'font-size': '12px',
      'line-height': '1.7',
      color: '#62736d',
    },
  },
  render({ text, key, style }: FenceRenderContext) {
    const { title, columns, items } = parseMetrics(text)
    if (!items.length) {
      return `<section data-name="${key}" style="${style('wrap')}">关键指标：请按「指标 | 数值 | 说明 | accent」格式填写</section>`
    }
    const width = `${100 / columns}%`
    const cards = items
      .map((item) => {
        const label = item.label
          ? `<span style="${style('label')};${item.accent ? style('labelAccent') : ''}">${escapeHtml(item.label)}</span>`
          : ''
        const desc = item.desc ? `<p style="${style('desc')}">${escapeHtml(item.desc)}</p>` : ''
        return `<section style="${style('cell')};flex:0 0 ${width};max-width:${width};"><section style="${style('card')};${item.accent ? style('cardAccent') : ''}">${label}<span style="${style('value')};${item.accent ? style('valueAccent') : ''}">${escapeHtml(item.value)}</span>${desc}</section></section>`
      })
      .join('')
    const heading = title
      ? `<section style="${style('heading')}">${escapeHtml(title)}</section>`
      : ''
    return `<section data-name="${key}" style="${style('wrap')}">${heading}<section style="${style('grid')}">${cards}</section></section>`
  },
}
