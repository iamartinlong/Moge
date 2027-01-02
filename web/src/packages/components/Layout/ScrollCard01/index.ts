import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../index.d'

type ScrollCardData = {
  eyebrow: string
  title: string
  subtitle: string
  height: number
  tags: string[]
  footer: string
  body: string
}

function parseScrollCard(text: string): ScrollCardData {
  let eyebrow = ''
  let title = ''
  let subtitle = ''
  let height = 180
  let footer = ''
  const tags: string[] = []
  const bodyLines: string[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    const eyebrowMatch = /^eyebrow\s*[:：]\s*(.+)$/i.exec(line)
    if (!title && eyebrowMatch) {
      eyebrow = eyebrowMatch[1].trim()
      continue
    }
    const titleMatch = /^title\s*[:：]\s*(.+)$/i.exec(line)
    if (!title && titleMatch) {
      title = titleMatch[1].trim()
      continue
    }
    const subtitleMatch = /^(?:subtitle|description|desc)\s*[:：]\s*(.+)$/i.exec(line)
    if (!subtitle && subtitleMatch) {
      subtitle = subtitleMatch[1].trim()
      continue
    }
    const heightMatch = /^height\s*[:：]\s*(\d{1,5})$/i.exec(line)
    if (heightMatch) {
      height = Math.min(480, Math.max(80, Number(heightMatch[1])))
      continue
    }
    const tagsMatch = /^tags\s*[:：]\s*(.+)$/i.exec(line)
    if (tagsMatch) {
      tags.push(
        ...tagsMatch[1]
          .split(/\s*[|｜]\s*/)
          .map((tag) => tag.trim())
          .filter(Boolean)
      )
      continue
    }
    const tagMatch = /^tag\s*[:：]\s*(.+)$/i.exec(line)
    if (tagMatch) {
      tags.push(tagMatch[1].trim())
      continue
    }
    const footerMatch = /^footer\s*[:：]\s*(.+)$/i.exec(line)
    if (footerMatch) {
      footer = footerMatch[1].trim()
      continue
    }
    bodyLines.push(raw)
  }
  return { eyebrow, title, subtitle, height, tags, footer, body: bodyLines.join('\n').trim() }
}

export const ScrollCard01Config: FenceComponent = {
  fence: true,
  key: 'ScrollCard01',
  title: '滚动内容卡片',
  category: ChatCategoryEnum.CONTENT,
  categoryName: ChatCategoryEnumName.CONTENT,
  package: PackagesCategoryEnum.LAYOUT,
  keywords: ['滚动', '卡片', '条款', '协议', 'scroll', 'card', '内容'],
  insert:
    '```ScrollCard01\ntitle: 服务条款\nsubtitle: 接受前请阅读以下条款\nheight: 180\ntags: 协议 | 条款 | 说明\nfooter: 更新于 2027-01-01\n这些条款适用于你对工作区的使用，包括对共享文档、项目文件和协作工具的访问。\n\n你需要对上传的内容负责，并确保团队拥有查看或编辑这些内容的相应权限。\n```',
  styles: {
    wrap: {
      margin: '20px 0',
      'border-radius': '12px',
      'background-color': '#ffffff',
      border: '1px solid #e5ece9',
      'box-sizing': 'border-box',
      overflow: 'hidden',
    },
    header: {
      padding: '14px 16px 10px',
      'border-bottom': '1px solid #eef3f1',
      'box-sizing': 'border-box',
    },
    eyebrow: {
      display: 'inline-block',
      margin: '0 0 6px',
      padding: '2px 8px',
      'border-radius': '999px',
      'font-size': '11px',
      'font-weight': '600',
      'line-height': '1.6',
      'background-color': '#f2f7f5',
      color: 'var(--md-primary-color)',
    },
    title: {
      margin: '0',
      'font-size': '15px',
      'font-weight': '700',
      'line-height': '1.5',
      color: '#1f2d29',
    },
    subtitle: {
      margin: '4px 0 0',
      'font-size': '12px',
      'line-height': '1.7',
      color: '#7c8a86',
    },
    body: {
      'max-height': '180px',
      'overflow-y': 'auto',
      '-webkit-overflow-scrolling': 'touch',
      'scrollbar-width': 'thin',
      padding: '12px 16px',
      'box-sizing': 'border-box',
      'font-size': '13px',
      'line-height': '1.8',
      color: '#35433f',
      'word-break': 'break-word',
      'overflow-wrap': 'anywhere',
    },
    footer: {
      padding: '10px 16px',
      'border-top': '1px solid #eef3f1',
      'box-sizing': 'border-box',
      display: 'flex',
      'flex-wrap': 'wrap',
      'align-items': 'center',
      'justify-content': 'space-between',
    },
    tags: {
      'line-height': '2',
      'margin-right': '8px',
    },
    tag: {
      display: 'inline-block',
      margin: '0 6px 6px 0',
      padding: '2px 9px',
      'border-radius': '999px',
      'font-size': '11px',
      'line-height': '1.7',
      'background-color': '#f5faf8',
      border: '1px solid #dcebe5',
      color: '#36524a',
    },
    footerText: {
      'font-size': '11px',
      'line-height': '1.7',
      color: '#7c8a86',
    },
  },
  render({ text, key, style, parseMarkdown }: FenceRenderContext) {
    const data = parseScrollCard(text)
    const headerParts: string[] = []
    if (data.eyebrow) {
      headerParts.push(`<span style="${style('eyebrow')}">${escapeHtml(data.eyebrow)}</span>`)
    }
    if (data.title) {
      headerParts.push(`<div style="${style('title')}">${escapeHtml(data.title)}</div>`)
    }
    if (data.subtitle) {
      headerParts.push(`<p style="${style('subtitle')}">${escapeHtml(data.subtitle)}</p>`)
    }
    const header =
      headerParts.length > 0
        ? `<section style="${style('header')}">${headerParts.join('')}</section>`
        : ''
    const body = parseMarkdown(data.body || '&nbsp;')
    const tagHtml = data.tags
      .map((tag) => `<span style="${style('tag')}">${escapeHtml(tag)}</span>`)
      .join('')
    const footerContent = [
      tagHtml ? `<section style="${style('tags')}">${tagHtml}</section>` : '',
      data.footer ? `<span style="${style('footerText')}">${escapeHtml(data.footer)}</span>` : '',
    ].join('')
    const footer = footerContent
      ? `<section style="${style('footer')}">${footerContent}</section>`
      : ''
    return `<section data-name="${key}" style="${style('wrap')}">${header}<section style="${style('body')};max-height:${data.height}px;">${body}</section>${footer}</section>`
  },
}
