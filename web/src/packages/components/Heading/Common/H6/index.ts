import { ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'

export const H6Config: ConfigType = {
    key: 'h6',
    chartKey: 'Vh6',
    conKey: 'VCh6',
    title: '标题-H6',
    category: ChatCategoryEnum.COMMON,
    categoryName: ChatCategoryEnumName.COMMON,
    package: PackagesCategoryEnum.HEADINGS,
    chartFrame: ChartFrameEnum.STATIC,
    image: 'h6.png',
    option: {
        content: `###### 这是六级标题`
    },
    styles: {

    },
    render(text: string, baseStyle?: any) {

        const template = ``;

        return template;
    }

}
