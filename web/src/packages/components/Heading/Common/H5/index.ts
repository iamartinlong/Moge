import { PackagesCategoryEnum, type SnippetComponent } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'

export const H5Config: SnippetComponent = {
    fence: false,
    key: 'h5',
    title: '标题-H5',
    category: ChatCategoryEnum.COMMON,
    categoryName: ChatCategoryEnumName.COMMON,
    package: PackagesCategoryEnum.HEADINGS,
    insert: `##### 这是五级标题`,
}
