import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../index.d'

type ChatMessage = { role: 'user' | 'assistant'; text: string }

function parseChat(text: string) {
  let title = ''
  let border = false
  const messages: ChatMessage[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const titleMatch = /^title\s*[:：]\s*(.+)$/i.exec(line)
    if (titleMatch) {
      title = titleMatch[1].trim()
      continue
    }
    // border 为可选开关：保留 border: true 时整体加边框，去掉或设为 false/none/off 时不显示
    const borderMatch = /^border(?:\s*[:：]\s*(.*))?$/i.exec(line)
    if (borderMatch) {
      const value = (borderMatch[1] || '').trim().toLowerCase()
      border = !/^(false|off|no|0|none|无|关闭)$/.test(value)
      continue
    }
    const match = /^(user|assistant|ai|me|用户|助手)\s*[:：|]\s*(.+)$/i.exec(line)
    if (!match) continue
    const role: ChatMessage['role'] = /^(user|me|用户)$/i.test(match[1]) ? 'user' : 'assistant'
    messages.push({ role, text: match[2].trim() })
  }
  return { title, border, messages }
}

export const Chat01Config: FenceComponent = {
  fence: true,
  key: 'Chat01',
  title: '对话记录',
  category: ChatCategoryEnum.CONTENT,
  categoryName: ChatCategoryEnumName.CONTENT,
  package: PackagesCategoryEnum.LAYOUT,
  keywords: ['对话', '聊天', 'chat', 'AI', '面试', '问答'],
  insert:
    '```Chat01\ntitle: AI助手与用户的对话\nborder: true\nuser | 你好！这个 Markdown 编辑器看起来很不错，能介绍一下主要功能吗？\nassistant | 您好！很高兴为您介绍。这是一款专为微信公众号设计的 Markdown 编辑器。\nuser | 那这个对话功能是新增的吗？支持哪些使用场景？\nassistant | 是的！对话功能适合展示访谈、教程问答与产品演示。\n```',
  styles: {
    wrap: {
      margin: '20px 0',
    },
    heading: {
      margin: '0 0 14px',
      padding: '0 0 10px',
      'border-bottom': '1px solid #f0e2da',
      'font-size': '14px',
      'font-weight': '700',
      'line-height': '1.6',
      'text-align': 'center',
      color: 'var(--md-primary-color)',
    },
    message: {
      display: 'flex',
      'align-items': 'flex-start',
      margin: '0 0 12px',
    },
    avatar: {
      display: 'flex',
      'align-items': 'center',
      'justify-content': 'center',
      flex: '0 0 26px',
      width: '26px',
      height: '26px',
      'border-radius': '50%',
      'font-size': '11px',
      'font-weight': '700',
      'line-height': '1',
      color: '#ffffff',
      'box-sizing': 'border-box',
    },
    avatarUser: {
      'background-color': 'var(--md-primary-color)',
    },
    avatarAssistant: {
      'background-color': '#8f9b97',
    },
    bubble: {
      flex: '1 1 0',
      'min-width': '0',
      padding: '9px 12px',
      'border-radius': '10px',
      'font-size': '13px',
      'line-height': '1.8',
      'box-sizing': 'border-box',
      'word-break': 'break-word',
    },
    bubbleUser: {
      margin: '0 8px 0 0',
      'background-color': '#fbf4f0',
      border: '1px solid #efd7ca',
      color: '#35433f',
    },
    bubbleAssistant: {
      margin: '0 0 0 8px',
      'background-color': '#ffffff',
      border: '1px solid #e5ece9',
      color: '#35433f',
    },
  },
  render({ text, key, style }: FenceRenderContext) {
    const { title, border, messages } = parseChat(text)
    const wrapStyle = border
      ? `${style('wrap')};padding:14px 12px;border:1px solid #e5ece9;border-radius:12px;background-color:#ffffff;box-sizing:border-box;`
      : style('wrap')
    if (!messages.length) {
      return `<section data-name="${key}" style="${wrapStyle}">对话记录：请按「user | 内容」或「assistant | 内容」格式填写</section>`
    }
    const heading = title
      ? `<section style="${style('heading')}">${escapeHtml(title)}</section>`
      : ''
    const rows = messages
      .map((message) => {
        const isUser = message.role === 'user'
        const avatarStyle = `${style('avatar')};${isUser ? style('avatarUser') : style('avatarAssistant')}`
        const bubbleStyle = `${style('bubble')};${isUser ? style('bubbleUser') : style('bubbleAssistant')}`
        const content = escapeHtml(message.text).replace(/\n/g, '<br>')
        const avatar = `<span style="${avatarStyle}">${isUser ? '用' : 'A'}</span>`
        const bubble = `<section style="${bubbleStyle}">${content}</section>`
        // 微信对话式布局：用户消息靠右（气泡在左、头像在右），助手消息靠左（头像在左、气泡在右）
        return `<section style="${style('message')}">${isUser ? `${bubble}${avatar}` : `${avatar}${bubble}`}</section>`
      })
      .join('')
    return `<section data-name="${key}" style="${wrapStyle}">${heading}${rows}</section>`
  },
}
