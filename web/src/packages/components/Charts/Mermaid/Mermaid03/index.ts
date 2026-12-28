import { ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'

export const Mermaid03Config: ConfigType = {
    key: 'Mermaid03',
    chartKey: 'VMermaid03',
    conKey: 'VCMermaid03',
    title: '饼图',
    category: ChatCategoryEnum.MERMAID,
    categoryName: 'Mermaid',
    package: PackagesCategoryEnum.CHARTS,
    chartFrame: ChartFrameEnum.STATIC,
    image: 'mermaid03.png',
    option: {
        content: ` 
\`\`\`mermaid
pie
  title 为什么总是宅在家里？
  "喜欢宅" : 45
  "天气太热" : 70
  "穷" : 500
  "没人约" : 95
\`\`\` `
    },
    styles: {

    },
    render(text: string, baseStyle?: any) {


        const template = ` `;

        return template;
    }
}
