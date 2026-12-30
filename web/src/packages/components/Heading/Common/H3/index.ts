import { PackagesCategoryEnum, type SnippetComponent } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'

export const H3Config: SnippetComponent = {
    fence: false,
    key: 'h3',
    title: '标题-H3',
    category: ChatCategoryEnum.COMMON,
    categoryName: ChatCategoryEnumName.COMMON,
    package: PackagesCategoryEnum.HEADINGS,
    insert: `### 这是三级标题`,
}
