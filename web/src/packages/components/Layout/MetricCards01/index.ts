import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../index.d'

type MetricCard = {
  label: string
  value: string
  trend: string
  status: string
  desc: string
  direction: 'up' | 'down'
}

function parseMetricCards(text: string) {
  let title = ''
  let columns = 2
  const cards: MetricCard[] = []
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
      // 一行最多显示 1-2 个数据卡片
      columns = Math.min(2, Math.max(1, Number(columnsMatch[1])))
      continue
    }
    if (!line.includes('|')) {
      cards.push({
        label: line,
        value: '',
        trend: '',
        status: '',
        desc: '',
        direction: 'up',
      })
      continue
    }
    const parts = line.split('|').map((part) => part.trim())
    let direction: 'up' | 'down' | '' = ''
    const last = parts[parts.length - 1] || ''
    if (/^(up|down|rise|fall|升|降|上升|下降)$/i.test(last)) {
      direction = /^(down|fall|降|下降)$/i.test(last) ? 'down' : 'up'
      parts.pop()
    }
    const [label, value, trend, status, desc] = parts
    const resolvedDirection: 'up' | 'down' =
      direction || (/^[-−]|下降|↓|^down/i.test(`${trend || ''} ${status || ''}`) ? 'down' : 'up')
    cards.push({
      label: label || '',
      value: value || '',
      trend: trend || '',
      status: status || '',
      desc: desc || '',
      direction: resolvedDirection,
    })
  }
  return { title, columns, cards }
}

export const MetricCards01Config: FenceComponent = {
  fence: true,
  key: 'MetricCards01',
  title: '数据卡片',
  category: ChatCategoryEnum.CONTENT,
  categoryName: ChatCategoryEnumName.CONTENT,
  package: PackagesCategoryEnum.LAYOUT,
  keywords: ['数据卡片', '指标卡片', 'datacard', 'metric', 'stat', '数据', 'KPI'],
  insert:
    '```MetricCards01\ntitle: 数据概览\ncolumns: 2\nTotal Revenue | $1,250.00 | +12.5% | Trending up this month | Visitors for the last 6 months | up\nNew Customers | 1,234 | -20% | Down 20% this period | Acquisition needs attention | down\nActive Accounts | 45,678 | +12.5% | Strong user retention | Engagement exceed targets | up\nGrowth Rate | 4.5% | +4.5% | Steady performance increase | Meets growth projections | up\n```',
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
      padding: '14px',
      'border-radius': '12px',
      'box-sizing': 'border-box',
      'background-color': '#f8faf9',
      border: '1px solid #e5ece9',
    },
    top: {
      display: 'flex',
      'align-items': 'flex-start',
      'justify-content': 'space-between',
    },
    label: {
      'font-size': '12px',
      'line-height': '1.5',
      color: '#62736d',
    },
    pill: {
      display: 'inline-block',
      padding: '1px 7px',
      'border-radius': '999px',
      border: '1px solid #dfe8e4',
      'background-color': '#ffffff',
      'font-size': '11px',
      'font-weight': '600',
      'line-height': '1.6',
      color: '#36524a',
      'white-space': 'nowrap',
    },
    pillDown: {
      color: '#b45309',
    },
    value: {
      margin: '8px 0 12px',
      'font-size': '26px',
      'font-weight': '700',
      'line-height': '1.2',
      'letter-spacing': '-0.5px',
      color: '#1f2d29',
      'word-break': 'break-word',
    },
    statusRow: {
      display: 'flex',
      'align-items': 'center',
      'justify-content': 'space-between',
      gap: '6px',
    },
    status: {
      'font-size': '12px',
      'font-weight': '600',
      'line-height': '1.6',
      color: '#1f2d29',
    },
    arrow: {
      'font-size': '12px',
      'line-height': '1.6',
      color: '#7c8a86',
      'white-space': 'nowrap',
    },
    desc: {
      margin: '4px 0 0',
      'font-size': '11px',
      'line-height': '1.7',
      color: '#7c8a86',
    },
  },
  render({ text, key, style }: FenceRenderContext) {
    const { title, columns, cards } = parseMetricCards(text)
    if (!cards.length) {
      return `<section data-name="${key}" style="${style('wrap')}">数据卡片：请按「指标 | 数值 | 趋势 | 状态说明 | 补充说明 | up/down」格式填写</section>`
    }
    const width = `${100 / columns}%`
    const items = cards
      .map((card) => {
        const arrow = card.direction === 'down' ? '↘' : '↗'
        const trend = card.trend
          ? `<span style="${style('pill')};${card.direction === 'down' ? style('pillDown') : ''}">${arrow} ${escapeHtml(card.trend)}</span>`
          : ''
        const statusRow = card.status
          ? `<div style="${style('statusRow')}"><span style="${style('status')}">${escapeHtml(card.status)}</span><span style="${style('arrow')}">${arrow}</span></div>`
          : ''
        const desc = card.desc ? `<p style="${style('desc')}">${escapeHtml(card.desc)}</p>` : ''
        return `<section style="${style('cell')};flex:0 0 ${width};max-width:${width};"><section style="${style('card')}"><div style="${style('top')}"><span style="${style('label')}">${escapeHtml(card.label)}</span>${trend}</div>${card.value ? `<div style="${style('value')}">${escapeHtml(card.value)}</div>` : ''}${statusRow}${desc}</section></section>`
      })
      .join('')
    const heading = title
      ? `<section style="${style('heading')}">${escapeHtml(title)}</section>`
      : ''
    return `<section data-name="${key}" style="${style('wrap')}">${heading}<section style="${style('grid')}">${items}</section></section>`
  },
}
