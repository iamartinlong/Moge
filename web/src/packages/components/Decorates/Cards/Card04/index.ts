import { ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { getStyleString, parseMarkdown } from '@/utils/markdown/index'

export const Card04Config: ConfigType = {
    key: 'Card04',
    chartKey: 'VCard04',
    conKey: 'VCCard04',
    title: '卡片-04',
    category: ChatCategoryEnum.CARD,
    categoryName: ChatCategoryEnumName.CARD,
    package: PackagesCategoryEnum.DECORATES,
    chartFrame: ChartFrameEnum.STATIC,
    image: 'card04.png',
    option: {
        content: '```Card04 \n标题\n子标题\n墨格是一款专为微信公众号文章打造的高效排版工具。\n```'
    },
    styles: {
        card: {
            'margin-bottom': '1rem',
            'border': '1px solid #f1f1f1'
        },
        body: {
            'display': 'flex'
        },
        left: {
            'background-color': '#3a3a3a',
            'color': '#fff'
        },
        right: {
            'padding': '1rem',
            'border-left': '2px solid var(--md-primary-color)'
        },
        title: {
            'font-size': '24px'
        },
        subtitle: {
            'font-size': '16px',
            'color': '#666'
        },
        content: ''
    },
    render(text: string, baseStyle?: any) {

        const cardStyle = getStyleString({ ...baseStyle, ...this.styles.card });
        const leftStyle = getStyleString({ ...baseStyle, ...this.styles.left });
        const rightStyle = getStyleString({ ...baseStyle, ...this.styles.right });
        const bodyStyle = getStyleString({ ...baseStyle, ...this.styles.body });
        const titleStyle = getStyleString({ ...baseStyle, ...this.styles.title });
        const subtitleStyle = getStyleString({ ...baseStyle, ...this.styles.subtitle });
        const contentStyle = getStyleString({ ...baseStyle, ...this.styles.content });

        let lines = text.split('\n');
        let title = lines[0].trim();
        let subtitle = lines[1].trim();
        let content = lines.slice(2).join('\n');
        const body = parseMarkdown(content);

        const template = `
            <section data-name="${this.key}" style="${cardStyle}">
                 <section style="${bodyStyle}">
                    <section style="${leftStyle}"></section>
                    <section style="${rightStyle}">
                        <section style="${titleStyle}">${title}</section>
                        <section style="${subtitleStyle}">${subtitle}</section>
                        <section style="${contentStyle}">${body}</section>
                    </section>
                 </section>
            </section>
        `;

        return template;
    }
}
