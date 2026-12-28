import { ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'

export const H3Config: ConfigType = {
    key: 'h3',
    chartKey: 'Vh3',
    conKey: 'VCh3',
    title: '标题-H3',
    category: ChatCategoryEnum.COMMON,
    categoryName: ChatCategoryEnumName.COMMON,
    package: PackagesCategoryEnum.HEADINGS,
    chartFrame: ChartFrameEnum.STATIC,
    image: 'h3.png',
    option: {
        content: `### 这是三级标题`
    },
    styles: {

    },
    render(text: string, baseStyle?: any) {

        const template = ``;

        return template;
    }

}
