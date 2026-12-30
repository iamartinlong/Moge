import { PackagesCategoryEnum, type SnippetComponent } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'

export const H4Config: SnippetComponent = {
    fence: false,
    key: 'h4',
    title: '标题-H4',
    category: ChatCategoryEnum.COMMON,
    categoryName: ChatCategoryEnumName.COMMON,
    package: PackagesCategoryEnum.HEADINGS,
    insert: `#### 这是四级标题`,
}
