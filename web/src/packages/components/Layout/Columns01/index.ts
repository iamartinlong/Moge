import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../index.d'

export type ColumnsData = {
  leftRatio: number
  rightRatio: number
  gap: number
  leftTitle: string
  rightTitle: string
  left: string
  right: string
}

export function parseColumns(text: string): ColumnsData {
  let leftRatio = 1
  let rightRatio = 1
  let gap = 12
  let leftTitle = ''
  let rightTitle = ''
  let side: 'left' | 'right' = 'left'
  const leftLines: string[] = []
  const rightLines: string[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    const ratioMatch = /^ratio\s*[:：]\s*(\d+(?:\.\d+)?)\s*[:：/]\s*(\d+(?:\.\d+)?)$/i.exec(line)
    if (ratioMatch) {
      leftRatio = Math.max(0.2, Math.min(4, Number(ratioMatch[1]) || 1))
      rightRatio = Math.max(0.2, Math.min(4, Number(ratioMatch[2]) || 1))
      continue
    }
    const gapMatch = /^gap\s*[:：]\s*(\d{1,3})$/i.exec(line)
    if (gapMatch) {
      gap = Math.min(40, Math.max(0, Number(gapMatch[1])))
      continue
    }
    const leftTitleMatch = /^left_title\s*[:：]\s*(.+)$/i.exec(line)
    if (leftTitleMatch) {
      leftTitle = leftTitleMatch[1].trim()
      continue
    }
    const rightTitleMatch = /^right_title\s*[:：]\s*(.+)$/i.exec(line)
    if (rightTitleMatch) {
      rightTitle = rightTitleMatch[1].trim()
      continue
    }
    if (/^left\s*[:：]?$/i.test(line)) {
      side = 'left'
      continue
    }
    if (/^right\s*[:：]?$/i.test(line)) {
      side = 'right'
      continue
    }
    if (side === 'left') leftLines.push(raw)
    else rightLines.push(raw)
  }
  return {
    leftRatio,
    rightRatio,
    gap,
    leftTitle,
    rightTitle,
    left: leftLines.join('\n').trim(),
    right: rightLines.join('\n').trim(),
  }
}

export function renderColumnsHtml(
  data: ColumnsData,
  key: string,
  style: FenceRenderContext['style'],
  parseMarkdown: FenceRenderContext['parseMarkdown'],
  withTitles = false
): string {
  const gap = data.gap
  const leftPad = gap / 2
  const rightPad = gap / 2
  const columnBase = `min-width:0;box-sizing:border-box;word-break:break-word;overflow-wrap:anywhere;`
  const titleStyle =
    'margin:0 0 8px;padding-bottom:4px;border-bottom:1px solid var(--md-primary-color);font-size:13px;font-weight:700;color:var(--md-primary-color);'
  const leftContent = parseMarkdown(data.left || '&nbsp;')
  const rightContent = parseMarkdown(data.right || '&nbsp;')
  const leftInner = `${withTitles && data.leftTitle ? `<section style="${titleStyle}">${escapeText(data.leftTitle)}</section>` : ''}${leftContent}`
  const rightInner = `${withTitles && data.rightTitle ? `<section style="${titleStyle}">${escapeText(data.rightTitle)}</section>` : ''}${rightContent}`
  return `<section data-name="${key}" style="${style('wrap')}"><section style="${style('row')}"><section style="${columnBase}flex:${data.leftRatio} 1 0;padding-right:${leftPad}px;">${leftInner}</section><section style="${columnBase}flex:${data.rightRatio} 1 0;padding-left:${rightPad}px;">${rightInner}</section></section></section>`
}

function escapeText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export const Columns01Config: FenceComponent = {
  fence: true,
  key: 'Columns01',
  title: '左右布局',
  category: ChatCategoryEnum.COLUMN,
  categoryName: ChatCategoryEnumName.COLUMN,
  package: PackagesCategoryEnum.LAYOUT,
  keywords: ['左右', '分栏', '两列', 'columns', '对比'],
  insert:
    '```Columns01\nratio: 1:1\nleft:\n左侧要点一\n\n左侧要点二\nright:\n右侧要点一\n\n右侧要点二\n```',
  styles: {
    wrap: {
      margin: '20px 0',
    },
    row: {
      display: 'flex',
      'align-items': 'flex-start',
      width: '100%',
      'box-sizing': 'border-box',
    },
  },
  render({ text, key, style, parseMarkdown }: FenceRenderContext) {
    return renderColumnsHtml(parseColumns(text), key, style, parseMarkdown)
  },
}
