import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../index.d'
import { parseSection } from '../sectionHelpers'

export const Cases01Config: FenceComponent = {
  fence: true,
  key: 'Cases01',
  title: '案例精选',
  category: ChatCategoryEnum.CONTENT,
  categoryName: ChatCategoryEnumName.CONTENT,
  package: PackagesCategoryEnum.LAYOUT,
  keywords: ['案例', '精选', 'cases', '成果', '指标'],
  insert:
    '```Cases01\ntitle: 案例精选\n品牌发布稿 | 阅读完成率 +38% | 用封面卡和数据卡更容易把重点讲清楚 | accent\n销售方案稿 | 理解效率更高 | 用对比卡和步骤流减少解释成本 | default\n```',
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
      'background-color': '#fbf7f4',
      border: '1.5px solid var(--md-primary-color)',
    },
    metric: {
      display: 'inline-block',
      padding: '2px 8px',
      'border-radius': '999px',
      'font-size': '11px',
      'line-height': '1.6',
      'font-weight': '600',
      'background-color': '#eef5f2',
      color: '#5f746e',
    },
    metricAccent: {
      'background-color': '#f6f0ec',
      color: 'var(--md-primary-color)',
    },
    title: {
      margin: '8px 0 4px',
      'font-size': '15px',
      'font-weight': '700',
      'line-height': '1.5',
      color: '#1f2d29',
    },
    desc: {
      margin: '0',
      'font-size': '12px',
      'line-height': '1.7',
      color: '#62736d',
    },
  },
  render({ text, key, style }: FenceRenderContext) {
    const { title, columns, rows } = parseSection(text)
    if (!rows.length) {
      return `<section data-name="${key}" style="${style('wrap')}">案例精选：请按「案例标题 | 指标 | 说明 | accent」格式填写</section>`
    }
    const width = `${100 / columns}%`
    const cards = rows
      .map(({ parts, accent }) => {
        const cardTitle = parts[0] || ''
        const metric = parts[1] || ''
        const desc = parts[2] || ''
        return `<section style="${style('cell')};flex:0 0 ${width};max-width:${width};"><section style="${style('card')};${accent ? style('cardAccent') : ''}">${metric ? `<span style="${style('metric')};${accent ? style('metricAccent') : ''}">${escapeHtml(metric)}</span>` : ''}<div style="${style('title')}">${escapeHtml(cardTitle)}</div>${desc ? `<p style="${style('desc')}">${escapeHtml(desc)}</p>` : ''}</section></section>`
      })
      .join('')
    const heading = title
      ? `<section style="${style('heading')}">${escapeHtml(title)}</section>`
      : ''
    return `<section data-name="${key}" style="${style('wrap')}">${heading}<section style="${style('grid')}">${cards}</section></section>`
  },
}
