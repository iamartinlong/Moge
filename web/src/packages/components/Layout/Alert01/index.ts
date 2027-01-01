import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../index.d'

const ALERT_TYPES: Record<
  string,
  { label: string; icon: string; background: string; border: string; iconBg: string }
> = {
  default: {
    label: 'Default 类型',
    icon: '·',
    background: '#f4f4f5',
    border: '#e9e9eb',
    iconBg: '#909399',
  },
  info: {
    label: 'Info 类型',
    icon: 'i',
    background: '#e8f3ff',
    border: '#cfe4ff',
    iconBg: '#409eff',
  },
  success: {
    label: 'Success 类型',
    icon: '✓',
    background: '#f0f9eb',
    border: '#e1f3d8',
    iconBg: '#67c23a',
  },
  warning: {
    label: 'Warning 类型',
    icon: '!',
    background: '#fdf6ec',
    border: '#faecd8',
    iconBg: '#e6a23c',
  },
  error: {
    label: 'Error 类型',
    icon: '×',
    background: '#fef0f0',
    border: '#fde2e2',
    iconBg: '#f56c6c',
  },
}

function parseAlert(text: string) {
  let type = 'info'
  let title = ''
  const bodyLines: string[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    const typeMatch = /^type\s*[:：]\s*(default|info|success|warning|error)$/i.exec(line)
    if (typeMatch) {
      type = typeMatch[1].toLowerCase()
      continue
    }
    const titleMatch = /^title\s*[:：]\s*(.+)$/i.exec(line)
    if (titleMatch) {
      title = titleMatch[1].trim()
      continue
    }
    if (line) bodyLines.push(raw)
  }
  return { type, title, body: bodyLines.join('\n').trim() }
}

export const Alert01Config: FenceComponent = {
  fence: true,
  key: 'Alert01',
  title: '提示条',
  category: ChatCategoryEnum.CONTENT,
  categoryName: ChatCategoryEnumName.CONTENT,
  package: PackagesCategoryEnum.LAYOUT,
  keywords: ['提示', 'alert', 'info', 'success', 'warning', 'error', '通知'],
  insert: "```Alert01\ntype: info\ntitle: Info 类型\nGee it's good to be back home\n```",
  styles: {
    wrap: {
      display: 'flex',
      'align-items': 'flex-start',
      margin: '12px 0',
      padding: '10px 12px',
      'border-radius': '6px',
      'box-sizing': 'border-box',
    },
    icon: {
      display: 'flex',
      'align-items': 'center',
      'justify-content': 'center',
      flex: '0 0 20px',
      width: '20px',
      height: '20px',
      'border-radius': '50%',
      color: '#ffffff',
      'font-size': '12px',
      'font-weight': '700',
      'line-height': '1',
      'box-sizing': 'border-box',
    },
    content: {
      flex: '1 1 0',
      'min-width': '0',
      'padding-left': '10px',
    },
    title: {
      margin: '0',
      'font-size': '13px',
      'font-weight': '700',
      'line-height': '1.6',
      color: '#303133',
    },
    body: {
      margin: '2px 0 0',
      'font-size': '12px',
      'line-height': '1.7',
      color: '#606266',
    },
  },
  render({ text, key, style }: FenceRenderContext) {
    const { type, title, body } = parseAlert(text)
    const meta = ALERT_TYPES[type] || ALERT_TYPES.info
    const wrap = `${style('wrap')};background-color:${meta.background};border:1px solid ${meta.border};`
    const titleText = title || meta.label
    const bodyHtml = body
      ? `<p style="${style('body')}">${escapeHtml(body).replace(/\n/g, '<br>')}</p>`
      : ''
    return `<section data-name="${key}" style="${wrap}"><span style="${style('icon')};background-color:${meta.iconBg};">${meta.icon}</span><section style="${style('content')}"><p style="${style('title')}">${escapeHtml(titleText)}</p>${bodyHtml}</section></section>`
  },
}
