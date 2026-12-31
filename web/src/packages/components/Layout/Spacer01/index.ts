import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../index.d'

export const Spacer01Config: FenceComponent = {
  fence: true,
  key: 'Spacer01',
  title: '空白间隔',
  category: ChatCategoryEnum.SPACING,
  categoryName: ChatCategoryEnumName.SPACING,
  package: PackagesCategoryEnum.LAYOUT,
  keywords: ['间距', '空白', '高度', 'spacer', '间隔'],
  insert: '```Spacer01\nheight: 24\n```',
  styles: {
    spacer: {
      margin: '0',
      padding: '0',
      'font-size': '0',
      overflow: 'hidden',
    },
  },
  render({ text, key, style }: FenceRenderContext) {
    const firstLine = text.trim().split(/\r?\n/)[0]?.trim() || ''
    const match = /^(?:height\s*[:：]\s*)?(\d{1,3})$/i.exec(firstLine)
    const height = Math.min(120, Math.max(8, Number(match?.[1] || 24)))
    return `<section data-name="${key}" style="${style('spacer')};height:${height}px;line-height:${height}px;">&nbsp;</section>`
  },
}
