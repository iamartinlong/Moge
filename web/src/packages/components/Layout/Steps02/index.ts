import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../index.d'
import { parseSection } from '../sectionHelpers'

export const Steps02Config: FenceComponent = {
  fence: true,
  key: 'Steps02',
  title: '操作步骤卡片',
  category: ChatCategoryEnum.CONTENT,
  categoryName: ChatCategoryEnumName.CONTENT,
  package: PackagesCategoryEnum.LAYOUT,
  keywords: ['步骤', '操作步骤', '教程', 'steps', '卡片'],
  insert:
    '```Steps02\ntitle: 操作步骤\n01 | 打开编辑器 | 先确定主题和文章结构，再开始写内容。 | 适合放后台、编辑器或操作截图\n02 | 插入图片模块 | 用图文双栏、对比图或标注图，把截图和解释放在一起。 | 适合教程、产品介绍、案例拆解\n03 | 检查手机阅读 | 最后确认在窄屏里仍然清楚、稳定、不拥挤。 | 适合做发布前核对\n```',
  styles: {
    wrap: {
      margin: '20px 0',
    },
    heading: {
      display: 'inline-block',
      margin: '0 0 10px',
      padding: '4px 10px',
      'border-radius': '999px',
      'font-size': '12px',
      'font-weight': '700',
      'line-height': '1.6',
      'background-color': '#f6f0ec',
      color: 'var(--md-primary-color)',
    },
    card: {
      margin: '0 0 10px',
      padding: '12px 14px',
      'border-radius': '10px',
      'background-color': '#fcfaf8',
      border: '1px solid #efe7e1',
      'box-sizing': 'border-box',
    },
    badge: {
      display: 'inline-block',
      padding: '1px 8px',
      'border-radius': '999px',
      'font-size': '11px',
      'font-weight': '700',
      'line-height': '1.7',
      'background-color': '#f6f0ec',
      color: 'var(--md-primary-color)',
      border: '1px solid #ead8ce',
    },
    title: {
      margin: '6px 0 4px',
      'font-size': '15px',
      'font-weight': '700',
      'line-height': '1.5',
      color: '#1f2d29',
    },
    desc: {
      margin: '0',
      'font-size': '13px',
      'line-height': '1.75',
      color: '#35433f',
    },
    note: {
      margin: '6px 0 0',
      'font-size': '12px',
      'line-height': '1.7',
      color: '#7c8a86',
    },
  },
  render({ text, key, style }: FenceRenderContext) {
    const { title, rows } = parseSection(text)
    if (!rows.length) {
      return `<section data-name="${key}" style="${style('wrap')}">操作步骤卡片：请按「序号 | 标题 | 说明 | 备注」格式填写</section>`
    }
    const cards = rows
      .map(({ parts }, index) => {
        const badge = parts[0] || String(index + 1).padStart(2, '0')
        const cardTitle = parts[1] || ''
        const desc = parts[2] || ''
        const note = parts[3] || ''
        return `<section style="${style('card')}"><span style="${style('badge')}">${escapeHtml(badge)}</span><div style="${style('title')}">${escapeHtml(cardTitle)}</div>${desc ? `<p style="${style('desc')}">${escapeHtml(desc)}</p>` : ''}${note ? `<p style="${style('note')}">${escapeHtml(note)}</p>` : ''}</section>`
      })
      .join('')
    const heading = title
      ? `<section style="${style('heading')}">${escapeHtml(title)}</section>`
      : ''
    return `<section data-name="${key}" style="${style('wrap')}">${heading}${cards}</section>`
  },
}
