import { ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { getStyleString, parseMarkdown } from '@/utils/markdown/index'

export const Card09Config: ConfigType = {
    key: 'Card09',
    chartKey: 'VCard09',
    conKey: 'VCCard09',
    title: '卡片-09',
    category: ChatCategoryEnum.CARD,
    categoryName: ChatCategoryEnumName.CARD,
    package: PackagesCategoryEnum.DECORATES,
    chartFrame: ChartFrameEnum.STATIC,
    image: 'card09.png',
    option: {
        content: '```Card09 \n墨格是一款专为微信公众号文章打造的高效排版工具。无论您者。\n```'
    },
    styles: {
        card: {
            'margin': '2em 8px 2em 0'
        },
        box: {
            'border-left': '1px solid var(--md-primary-color)',
            'padding': '4px 4px 4px 12px'
        },
        title: {
           
        },
        content: {

        },
    },
    render(text: string, baseStyle?: any) {

        const boxStyle = getStyleString({ ...baseStyle, ...this.styles.box });
        const cardStyle = getStyleString({ ...baseStyle, ...this.styles.card });
        const contentStyle = getStyleString({ ...baseStyle, ...this.styles.content });

        // let lines = text.split('\n');
        // let title = lines[0].trim();
        // let rows = lines.slice(1).join('\n');
        const content = parseMarkdown(text);

        const template = `
            <section data-name="${this.key}" style="${cardStyle}">
                 <section style="${boxStyle}">
                    <section style="${contentStyle}">${content}</section>
                 </section>
            </section>
        `;

        return template;
    }
}
