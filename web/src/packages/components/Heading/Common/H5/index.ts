import { ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'

export const H5Config: ConfigType = {
    key: 'h5',
    chartKey: 'Vh5',
    conKey: 'VCh5',
    title: '标题-H5',
    category: ChatCategoryEnum.COMMON,
    categoryName: ChatCategoryEnumName.COMMON,
    package: PackagesCategoryEnum.HEADINGS,
    chartFrame: ChartFrameEnum.STATIC,
    image: 'h5.png',
    option: {
        content: `##### 这是五级标题`
    },
    styles: {

    },
    render(text: string, baseStyle?: any) {

        const template = ``;

        return template;
    }

}
