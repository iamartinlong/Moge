import { ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { getStyleString, parseMarkdown } from '@/utils/markdown/index'

export const Card06Config: ConfigType = {
    key: 'Card06',
    chartKey: 'VCard06',
    conKey: 'VCCard06',
    title: '卡片-06',
    category: ChatCategoryEnum.CARD,
    categoryName: ChatCategoryEnumName.CARD,
    package: PackagesCategoryEnum.DECORATES,
    chartFrame: ChartFrameEnum.STATIC,
    image: 'card06.png',
    option: {
        content: '```Card06 \n标题\n墨格是一款专为微信公众号文章打造的高效排版工具。无论您者。\n```'
    },
    styles: {
        card: {
            'margin': '1rem'
        },
        box: {
            'border-left': '4px solid var(--md-primary-color)',
            'padding': '8px 15px 15px 15px',
            'background-color': '#e8f1fc'
        },
        title: {
            'font-size': 'calc(18 / 16* 1rem)',
            'line-height': '2.5',
            'font-weight': '600'
        },
        content: {

        },
    },
    render(text: string, baseStyle?: any) {

        const boxStyle = getStyleString({ ...baseStyle, ...this.styles.box });
        const cardStyle = getStyleString({ ...baseStyle, ...this.styles.card });
        const titleStyle = getStyleString({ ...baseStyle, ...this.styles.title });
        const contentStyle = getStyleString({ ...baseStyle, ...this.styles.content });

        let lines = text.split('\n');
        let title = lines[0].trim();
        let rows = lines.slice(1).join('\n');
        const content = rows;//parseMarkdown(rows);

        const template = `
            <section data-name="${this.key}" style="${cardStyle}">
                 <section style="${boxStyle}">
                    <section style="${titleStyle}">${title}</section>
                    <section style="${contentStyle}">${content}</section>
                 </section>
            </section>
        `;

        return template;
    }
}
