import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../index.d'
import { parseSection } from '../sectionHelpers'

export const People01Config: FenceComponent = {
  fence: true,
  key: 'People01',
  title: '核心角色',
  category: ChatCategoryEnum.CONTENT,
  categoryName: ChatCategoryEnumName.CONTENT,
  package: PackagesCategoryEnum.LAYOUT,
  keywords: ['角色', '团队', 'people', '成员', '人物', '分工'],
  insert:
    '```People01\ntitle: 核心角色\n内容负责人 | 内容策略 | 负责把文章重点和节奏定下来 | accent\n设计负责人 | 视觉把关 | 负责保证气质和细节不掉价 | default\n```',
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
    head: {
      display: 'flex',
      'align-items': 'center',
    },
    avatar: {
      display: 'flex',
      'align-items': 'center',
      'justify-content': 'center',
      flex: '0 0 36px',
      width: '36px',
      height: '36px',
      'border-radius': '50%',
      'background-color': '#eef5f2',
      color: '#36524a',
      'font-size': '12px',
      'font-weight': '700',
      'line-height': '1',
      'box-sizing': 'border-box',
    },
    avatarAccent: {
      'background-color': 'var(--md-primary-color)',
      color: '#ffffff',
    },
    name: {
      'font-size': '14px',
      'font-weight': '700',
      'line-height': '1.5',
      color: '#1f2d29',
    },
    role: {
      margin: '2px 0 0',
      'font-size': '11px',
      'line-height': '1.5',
      color: '#7c8a86',
    },
    desc: {
      margin: '10px 0 0',
      'font-size': '12px',
      'line-height': '1.7',
      color: '#62736d',
    },
  },
  render({ text, key, style }: FenceRenderContext) {
    const { title, columns, rows } = parseSection(text)
    if (!rows.length) {
      return `<section data-name="${key}" style="${style('wrap')}">核心角色：请按「姓名 | 职责标签 | 说明 | accent」格式填写</section>`
    }
    const width = `${100 / columns}%`
    const cards = rows
      .map(({ parts, accent }) => {
        const name = parts[0] || ''
        const role = parts[1] || ''
        const desc = parts[2] || ''
        const avatarText = Array.from(name).slice(0, 2).join('')
        return `<section style="${style('cell')};flex:0 0 ${width};max-width:${width};"><section style="${style('card')};${accent ? style('cardAccent') : ''}"><div style="${style('head')}"><span style="${style('avatar')};${accent ? style('avatarAccent') : ''}">${escapeHtml(avatarText)}</span><div style="min-width:0;padding-left:10px;"><div style="${style('name')}">${escapeHtml(name)}</div>${role ? `<p style="${style('role')}">${escapeHtml(role)}</p>` : ''}</div></div>${desc ? `<p style="${style('desc')}">${escapeHtml(desc)}</p>` : ''}</section></section>`
      })
      .join('')
    const heading = title
      ? `<section style="${style('heading')}">${escapeHtml(title)}</section>`
      : ''
    return `<section data-name="${key}" style="${style('wrap')}">${heading}<section style="${style('grid')}">${cards}</section></section>`
  },
}
