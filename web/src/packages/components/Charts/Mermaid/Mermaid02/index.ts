import { ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'

export const Mermaid02Config: ConfigType = {
    key: 'Mermaid02',
    chartKey: 'VMermaid02',
    conKey: 'VCMermaid02',
    title: '纵向流程图',
    category: ChatCategoryEnum.MERMAID,
    categoryName: 'Mermaid',
    package: PackagesCategoryEnum.CHARTS,
    chartFrame: ChartFrameEnum.STATIC,
    image: 'mermaid02.png',
    option: {
        content: ` 
\`\`\`mermaid
graph TD;
    A-->B;
    A-->C;
    B-->D;
    C-->D;
\`\`\` `
    },
    styles: {

    },
    render(text: string, baseStyle?: any) {


        const template = ` `;

        return template;
    }
}
