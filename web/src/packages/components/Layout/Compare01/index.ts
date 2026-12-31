import {
  PackagesCategoryEnum,
  type FenceComponent,
  type FenceRenderContext,
} from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../index.d'
import { parseColumns, renderColumnsHtml } from '../Columns01/index'

export const Compare01Config: FenceComponent = {
  fence: true,
  key: 'Compare01',
  title: '对比卡片',
  category: ChatCategoryEnum.COLUMN,
  categoryName: ChatCategoryEnumName.COLUMN,
  package: PackagesCategoryEnum.LAYOUT,
  keywords: ['对比', '优缺点', 'compare', '方案', '左右'],
  insert:
    '```Compare01\nleft_title: 优点\nright_title: 缺点\nleft:\n- 优点一\n- 优点二\nright:\n- 缺点一\n- 缺点二\n```',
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
    return renderColumnsHtml(parseColumns(text), key, style, parseMarkdown, true)
  },
}
