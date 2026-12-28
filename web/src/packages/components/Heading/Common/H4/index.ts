import { ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'

export const H4Config: ConfigType = {
    key: 'h4',
    chartKey: 'Vh4',
    conKey: 'VCh4',
    title: '标题-H4',
    category: ChatCategoryEnum.COMMON,
    categoryName: ChatCategoryEnumName.COMMON,
    package: PackagesCategoryEnum.HEADINGS,
    chartFrame: ChartFrameEnum.STATIC,
    image: 'h4.png',
    option: {
        content: `#### 这是四级标题`
    },
    styles: {

    },
    render(text: string, baseStyle?: any) {

        const template = ``;

        return template;
    }

}
