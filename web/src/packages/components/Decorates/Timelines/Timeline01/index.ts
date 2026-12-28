import { ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { getStyleString, parseMarkdown } from '@/utils/markdown/index'

export const Timeline01Config: ConfigType = {
    key: 'Timeline01',
    chartKey: 'VTimeline01',
    conKey: 'VCTimeline01',
    title: '时间轴-01',
    category: ChatCategoryEnum.TIMELINE,
    categoryName: ChatCategoryEnumName.TIMELINE,
    package: PackagesCategoryEnum.DECORATES,
    chartFrame: ChartFrameEnum.STATIC,
    image: 'timeline01.png',
    option: {
        content: '```Timeline01 \n墨格是一款专为微信公众号文章打造的高效排版工具。无论您者。\n```'
    },
    styles: {
        card: {
            'margin': '0'
        },
        box: {
            'border-left': '1px solid var(--md-primary-color)',
            'display': 'flex',
            'align-items': 'start',
            'padding':'20px 0'
        },
        dotBox: {
            'width': '20px',
            'padding-top':'8px'
        },
        dot: {
            'background-color': 'var(--md-primary-color)',
            'width': '8px',
            'height': '8px',
            'margin-left': '-4px',
            'border-radius': '50%'
        },
        content: {

        },
    },
    render(text: string, baseStyle?: any) {

        const boxStyle = getStyleString({ ...baseStyle, ...this.styles.box });
        const cardStyle = getStyleString({ ...baseStyle, ...this.styles.card });
        const contentStyle = getStyleString({ ...baseStyle, ...this.styles.content });
        const dotStyle = getStyleString({ ...baseStyle, ...this.styles.dot });
        const dotBox = getStyleString({ ...baseStyle, ...this.styles.dotBox });

        // let lines = text.split('\n');
        // let title = lines[0].trim();
        // let rows = lines.slice(1).join('\n');
        const content = parseMarkdown(text);

        const template = `
            <section data-name="${this.key}" style="${cardStyle}">
                 <section style="${boxStyle}">
                    <section style="${dotBox}">
                        <section style="${dotStyle}"></section>
                    </section>
                    <section style="${contentStyle}">${content}</section>
                 </section>
            </section>
        `;

        return template;
    }
}
