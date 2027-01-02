import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../index.d'

type CardItem = { tag: string; title: string; desc: string; accent: boolean }

function parseCards(text: string) {
  let title = ''
  let columns = 2
  const items: CardItem[] = []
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
      if (parts.length >= 4) {
        items.push({
          tag: parts[0],
          title: parts[1],
          desc: parts[2],
          accent: /accent|强调|主色/i.test(parts[3] || ''),
        })
      } else if (parts.length === 3) {
        items.push({ tag: parts[0], title: parts[1], desc: parts[2], accent: false })
      } else {
        items.push({ tag: '', title: parts[0] || '', desc: parts[1] || '', accent: false })
      }
      continue
    }
    items.push({ tag: '', title: line, desc: '', accent: false })
  }
  return { title, columns, items }
}

export const Cards01Config: FenceComponent = {
  fence: true,
  key: 'Cards01',
  title: '模块卡片',
  category: ChatCategoryEnum.CONTENT,
  categoryName: ChatCategoryEnumName.CONTENT,
  package: PackagesCategoryEnum.LAYOUT,
  keywords: ['卡片', '模块', 'card', '列表', '要点', 'grid'],
  insert:
    '```Cards01\ntitle: 核心模块\ncolumns: 2\nPART 01 | 开场模块 | 先交代判断和阅读入口 | accent\nPART 02 | 信息卡模块 | 先把一句判断放大成视觉摘要 | default\nPART 03 | 证据模块 | 用数据、对比、步骤支撑结论 | default\n```',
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
    tag: {
      display: 'inline-block',
      padding: '2px 8px',
      'border-radius': '999px',
      'font-size': '11px',
      'line-height': '1.6',
      'font-weight': '600',
      'background-color': '#eef5f2',
      color: '#5f746e',
    },
    tagAccent: {
      'background-color': 'var(--md-primary-color)',
      color: '#ffffff',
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
    const { title, columns, items } = parseCards(text)
    if (!items.length) {
      return `<section data-name="${key}" style="${style('wrap')}">模块卡片：请按「标签 | 标题 | 说明 | accent」格式填写</section>`
    }
    const width = `${100 / columns}%`
    const cards = items
      .map((item) => {
        const tag = item.tag
          ? `<span style="${style('tag')};${item.accent ? style('tagAccent') : ''}">${escapeHtml(item.tag)}</span>`
          : ''
        const desc = item.desc ? `<p style="${style('desc')}">${escapeHtml(item.desc)}</p>` : ''
        return `<section style="${style('cell')};flex:0 0 ${width};max-width:${width};"><section style="${style('card')};${item.accent ? style('cardAccent') : ''}">${tag}<div style="${style('title')}">${escapeHtml(item.title)}</div>${desc}</section></section>`
      })
      .join('')
    const heading = title
      ? `<section style="${style('heading')}">${escapeHtml(title)}</section>`
      : ''
    return `<section data-name="${key}" style="${style('wrap')}">${heading}<section style="${style('grid')}">${cards}</section></section>`
  },
}
