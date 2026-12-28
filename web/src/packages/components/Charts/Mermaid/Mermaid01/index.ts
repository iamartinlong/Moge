import { ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'

export const Mermaid01Config: ConfigType = {
    key: 'Mermaid01',
    chartKey: 'VMermaid01',
    conKey: 'VCMermaid01',
    title: '横向流程图',
    category: ChatCategoryEnum.MERMAID,
    categoryName: 'Mermaid',
    package: PackagesCategoryEnum.CHARTS,
    chartFrame: ChartFrameEnum.STATIC,
    image: 'mermaid01.png',
    option: {
        content: ` 
\`\`\`mermaid
    graph LR
        A[GraphCommand] --> B[update]
        A --> C[goto]
        A --> D[send]
        
        B --> B1[更新状态]
        C --> C1[流程控制]
        D --> D1[消息传递]
\`\`\` `
    },
    styles: {

    },
    render(text: string, baseStyle?: any) {


        const template = ` `;

        return template;
    }
}
