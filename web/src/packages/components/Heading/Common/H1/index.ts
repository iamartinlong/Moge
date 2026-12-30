import { PackagesCategoryEnum, type SnippetComponent } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'

export const H1Config: SnippetComponent = {
    fence: false,
    key: 'h1',
    title: '标题-H1',
    category: ChatCategoryEnum.COMMON,
    categoryName: ChatCategoryEnumName.COMMON,
    package: PackagesCategoryEnum.HEADINGS,
    insert: `# 这是一级标题`,
}
