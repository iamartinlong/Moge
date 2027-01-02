import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../index.d'

function parseCta(text: string) {
  const data = { eyebrow: '', title: '', body: '', primary: '', secondary: '', footer: '' }
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const match = /^(eyebrow|title|body|primary|secondary|footer)\s*[:：]\s*(.*)$/i.exec(line)
    if (!match) continue
    const key = match[1].toLowerCase() as keyof typeof data
    data[key] = match[2].trim()
  }
  return data
}

export const Cta01Config: FenceComponent = {
  fence: true,
  key: 'Cta01',
  title: '关注引导',
  category: ChatCategoryEnum.CONTENT,
  categoryName: ChatCategoryEnumName.CONTENT,
  package: PackagesCategoryEnum.LAYOUT,
  keywords: ['关注', '引导', '订阅', 'cta', '转发', '文末'],
  insert:
    '```Cta01\neyebrow: 持续更新\ntitle: 如果这篇对你有帮助，可以把这个系列收藏起来\nbody: 我会持续更新公众号排版、AI 内容工作流和产品化复盘。\nprimary: 关注公众号\nsecondary: 转发给正在写长文的人\nfooter: 下一篇继续拆个人品牌模块\n```',
  styles: {
    wrap: {
      margin: '24px 0',
      padding: '16px',
      'border-radius': '12px',
      'background-color': '#fbf7f4',
      border: '1px solid #eedfd6',
      'box-sizing': 'border-box',
    },
    eyebrow: {
      display: 'inline-block',
      padding: '3px 10px',
      'border-radius': '999px',
      'font-size': '11px',
      'font-weight': '700',
      'line-height': '1.7',
      'background-color': '#ffffff',
      color: 'var(--md-primary-color)',
      border: '1px solid #eedfd6',
    },
    title: {
      margin: '10px 0 6px',
      'font-size': '16px',
      'font-weight': '700',
      'line-height': '1.55',
      color: '#1f2d29',
    },
    body: {
      margin: '0',
      'font-size': '13px',
      'line-height': '1.8',
      color: '#4f625b',
    },
    actions: {
      display: 'flex',
      'flex-wrap': 'wrap',
      margin: '14px 0 0',
    },
    primary: {
      display: 'inline-block',
      padding: '8px 16px',
      'border-radius': '8px',
      'font-size': '13px',
      'font-weight': '700',
      'line-height': '1.6',
      'background-color': 'var(--md-primary-color)',
      color: '#ffffff',
      margin: '0 8px 8px 0',
    },
    secondary: {
      display: 'inline-block',
      padding: '8px 16px',
      'border-radius': '8px',
      'font-size': '13px',
      'font-weight': '600',
      'line-height': '1.6',
      'background-color': '#ffffff',
      border: '1px solid #e5d6cc',
      color: '#35433f',
      margin: '0 8px 8px 0',
    },
    footer: {
      margin: '12px 0 0',
      padding: '10px 0 0',
      'border-top': '1px solid #efe0d6',
      'font-size': '12px',
      'line-height': '1.7',
      color: '#62736d',
    },
  },
  render({ text, key, style }: FenceRenderContext) {
    const data = parseCta(text)
    if (!data.title && !data.body) {
      return `<section data-name="${key}" style="${style('wrap')}">关注引导：请填写 eyebrow / title / body / primary / secondary / footer</section>`
    }
    const eyebrow = data.eyebrow
      ? `<span style="${style('eyebrow')}">${escapeHtml(data.eyebrow)}</span>`
      : ''
    const title = data.title ? `<div style="${style('title')}">${escapeHtml(data.title)}</div>` : ''
    const body = data.body ? `<p style="${style('body')}">${escapeHtml(data.body)}</p>` : ''
    const buttons = [
      data.primary ? `<span style="${style('primary')}">${escapeHtml(data.primary)}</span>` : '',
      data.secondary
        ? `<span style="${style('secondary')}">${escapeHtml(data.secondary)}</span>`
        : '',
    ].join('')
    const actions = buttons ? `<section style="${style('actions')}">${buttons}</section>` : ''
    const footer = data.footer ? `<p style="${style('footer')}">${escapeHtml(data.footer)}</p>` : ''
    return `<section data-name="${key}" style="${style('wrap')}">${eyebrow}${title}${body}${actions}${footer}</section>`
  },
}
