import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../index.d'

type Step = { title: string; body: string }

function parseSteps(text: string): Step[] {
  const steps: Step[] = []
  let current: Step | null = null
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    const match = /^(\d+)[.、．)]\s*(.+)$/.exec(line)
    if (match) {
      current = { title: match[2].trim(), body: '' }
      steps.push(current)
      continue
    }
    if (!line) continue
    if (current) current.body += `${current.body ? '\n' : ''}${raw}`
    else {
      current = { title: line, body: '' }
      steps.push(current)
    }
  }
  return steps.map((step) => ({ title: step.title, body: step.body.trim() }))
}

export const Steps01Config: FenceComponent = {
  fence: true,
  key: 'Steps01',
  title: '步骤条',
  category: ChatCategoryEnum.CONTENT,
  categoryName: ChatCategoryEnumName.CONTENT,
  package: PackagesCategoryEnum.LAYOUT,
  keywords: ['步骤', '流程', 'steps', '教程', '清单'],
  insert:
    '```Steps01\n1. 准备素材\n先把需要的图片和文字准备好。\n2. 开始排版\n按步骤完成排版并预览。\n```',
  styles: {
    wrap: {
      margin: '20px 0',
    },
    step: {
      display: 'flex',
      'align-items': 'flex-start',
      'margin-bottom': '14px',
    },
    badge: {
      display: 'flex',
      'align-items': 'center',
      'justify-content': 'center',
      flex: '0 0 24px',
      width: '24px',
      height: '24px',
      'border-radius': '50%',
      'background-color': 'var(--md-primary-color)',
      color: '#ffffff',
      'font-size': '12px',
      'font-weight': '700',
      'line-height': '1',
      'box-sizing': 'border-box',
    },
    content: {
      flex: '1 1 0',
      'min-width': '0',
      'padding-left': '12px',
      'padding-bottom': '4px',
      'border-left': '1px solid #e3ece9',
      'margin-left': '11px',
      'padding-top': '2px',
    },
    title: {
      'font-size': '14px',
      'font-weight': '600',
      'line-height': '1.6',
      'margin-bottom': '4px',
    },
  },
  render({ text, key, style, parseMarkdown }: FenceRenderContext) {
    const steps = parseSteps(text)
    if (!steps.length) {
      return `<section data-name="${key}" style="${style('wrap')}">步骤条：请按「1. 标题」格式填写步骤</section>`
    }
    const items = steps
      .map(
        (step, index) =>
          `<section style="${style('step')}"><section style="${style('badge')}">${index + 1}</section><section style="${style('content')}"><section style="${style('title')}">${escapeHtml(step.title)}</section>${step.body ? parseMarkdown(step.body) : ''}</section></section>`
      )
      .join('')
    return `<section data-name="${key}" style="${style('wrap')}">${items}</section>`
  },
}
