import { ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { getStyleString } from '@/utils/markdown/index'

export const Card05Config: ConfigType = {
    key: 'Card05',
    chartKey: 'VCard05',
    conKey: 'VCCard05',
    title: '卡片-05',
    category: ChatCategoryEnum.CARD,
    categoryName: ChatCategoryEnumName.CARD,
    package: PackagesCategoryEnum.DECORATES,
    chartFrame: ChartFrameEnum.STATIC,
    image: 'card05.png',
    option: {
        content: '```Card05 \n标签\n标题\n墨格是一款专为微信公众号文章打造的高效排版工具。无论您者。\n```'
    },
    styles: {
        card: {
            'margin': '1rem'
        },
        box:{
            'border-left': '1px solid #f1f1f1',
            'border-right': '1px solid #f1f1f1',
            'border-bottom': '1px solid #f1f1f1',
            'border-radius': '8px',
            'border-top':'4px solid var(--md-primary-color)',
            'padding': '20px 15px'
        },
        extra: {
            'color':'#808080'
        },
        title: {
            'font-size': '20px',
            'line-height': '2.5'
        },
        content: {

        },
    },
    render(text: string, baseStyle?: any) {

        const boxStyle = getStyleString({ ...baseStyle, ...this.styles.box });
        const cardStyle = getStyleString({ ...baseStyle, ...this.styles.card });
        const extraStyle = getStyleString({ ...baseStyle, ...this.styles.extra });
        const titleStyle = getStyleString({ ...baseStyle, ...this.styles.title });
        const contentStyle = getStyleString({ ...baseStyle, ...this.styles.content });

        let lines = text.split('\n');
        let extra = lines[0].trim(); // 使用 trim() 去除可能存在的多余空格
        let title = lines[1].trim();
        let content = lines.slice(2).map(line => `<p>${line.trim()}</p>`).join('');

        const template = `
            <section data-name="${this.key}" style="${cardStyle}">
                 <section style="${boxStyle}">
                    <section style="${extraStyle}">${extra}</section>
                    <section style="${titleStyle}">${title}</section>
                    <section style="${contentStyle}">${content}</section>
                 </section>
            </section>
        `;

        return template;
    }
}
