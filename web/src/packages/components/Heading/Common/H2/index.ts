import { ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'

export const H2Config: ConfigType = {
    key: 'h2',
    chartKey: 'Vh2',
    conKey: 'VCh2',
    title: '标题-H2',
    category: ChatCategoryEnum.COMMON,
    categoryName: ChatCategoryEnumName.COMMON,
    package: PackagesCategoryEnum.HEADINGS,
    chartFrame: ChartFrameEnum.STATIC,
    image: 'h2.png',
    option: {
        content: `## 这是二级标题`
    },
    styles: {

    },
    render(text: string, baseStyle?: any) {

        const template = ``;

        return template;
    }

}
