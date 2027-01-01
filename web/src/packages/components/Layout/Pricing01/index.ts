import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../index.d'
import { parseSection } from '../sectionHelpers'

export const Pricing01Config: FenceComponent = {
  fence: true,
  key: 'Pricing01',
  title: '方案组合',
  category: ChatCategoryEnum.CONTENT,
  categoryName: ChatCategoryEnumName.CONTENT,
  package: PackagesCategoryEnum.LAYOUT,
  keywords: ['方案', '价格', '套餐', 'pricing', '报价', '组合'],
  insert:
    '```Pricing01\ntitle: 方案组合\n轻量版 | ¥199 | 主题排版 / 基础模块 / 日常内容 | default\n专业版 | ¥599 | 高级模块 / 商业稿结构 / 更强展示力 | accent\n```',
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
    plan: {
      'font-size': '12px',
      'font-weight': '700',
      'line-height': '1.5',
      color: '#5f746e',
    },
    price: {
      display: 'block',
      margin: '4px 0 6px',
      'font-size': '22px',
      'font-weight': '700',
      'line-height': '1.3',
      color: '#1f2d29',
    },
    priceAccent: {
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
    const { title, columns, rows } = parseSection(text)
    if (!rows.length) {
      return `<section data-name="${key}" style="${style('wrap')}">方案组合：请按「方案名 | 价格 | 内容说明 | accent」格式填写</section>`
    }
    const width = `${100 / columns}%`
    const cards = rows
      .map(({ parts, accent }) => {
        const plan = parts[0] || ''
        const price = parts[1] || ''
        const desc = parts[2] || ''
        return `<section style="${style('cell')};flex:0 0 ${width};max-width:${width};"><section style="${style('card')};${accent ? style('cardAccent') : ''}"><div style="${style('plan')}">${escapeHtml(plan)}</div>${price ? `<span style="${style('price')};${accent ? style('priceAccent') : ''}">${escapeHtml(price)}</span>` : ''}${desc ? `<p style="${style('desc')}">${escapeHtml(desc)}</p>` : ''}</section></section>`
      })
      .join('')
    const heading = title
      ? `<section style="${style('heading')}">${escapeHtml(title)}</section>`
      : ''
    return `<section data-name="${key}" style="${style('wrap')}">${heading}<section style="${style('grid')}">${cards}</section></section>`
  },
}
