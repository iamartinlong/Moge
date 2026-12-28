import { ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { getStyleString } from '@/utils/markdown/index'

export const Heading08Config: ConfigType = {
    key: 'Heading08',
    chartKey: 'VHeading08',
    conKey: 'VCHeading08',
    title: '自定义标题-H08',
    category: ChatCategoryEnum.MORE,
    categoryName: ChatCategoryEnumName.MORE,
    package: PackagesCategoryEnum.HEADINGS,
    chartFrame: ChartFrameEnum.STATIC,
    image: 'heading08.png',
    option: {
        content: '```Heading08 \n为什么强烈推荐？\n```',
    },
    styles: {
        card: {
            'display': 'flex',
            'justify-content': 'center',
        },
        box: {
            'padding': '15px 0 10px 0'
        },
        title: {
            'font-size': '18px',
            'text-align': 'center',
            'padding': '0px 16px'
        },
        dot: {
            'width': '10px',
            'height': '10px',
        },
        dot1: {
            'border-top': '2px solid var(--md-primary-color)',
            'border-left': '2px solid var(--md-primary-color)'
        },
        dot2: {
            'border-top': '2px solid var(--md-primary-color)',
            'border-right': '2px solid var(--md-primary-color)'
        },
        dot3: {
            'border-bottom': '2px solid var(--md-primary-color)',
            'border-left': '2px solid var(--md-primary-color)'
        },
        dot4: {
            'border-bottom': '2px solid var(--md-primary-color)',
            'border-right': '2px solid var(--md-primary-color)'
        }
    },
    render(text: string, baseStyle?: any) {
        const cardStyle = getStyleString({ ...baseStyle, ...this.styles.card });
        const boxStyle = getStyleString({ ...baseStyle, ...this.styles.box });
        const titleStyle = getStyleString({ ...baseStyle, ...this.styles.title });

        const dot1Style = getStyleString({ ...baseStyle, ...this.styles.dot, ...this.styles.dot1 });
        const dot2Style = getStyleString({ ...baseStyle, ...this.styles.dot, ...this.styles.dot2 });
        const dot3Style = getStyleString({ ...baseStyle, ...this.styles.dot, ...this.styles.dot3 });
        const dot4Style = getStyleString({ ...baseStyle, ...this.styles.dot, ...this.styles.dot4 });

        const template = `
            <section data-name="${this.key}" style="${cardStyle}">
                <section style="${boxStyle}">
                    <section style="display: flex;justify-content: space-between;">
                        <section style="${dot1Style}"></section>
                        <section style="${dot2Style}"></section>
                    </section>
                    <section style="${titleStyle}">${text}</section>
                    <section style="display: flex;justify-content: space-between;">
                        <section style="${dot3Style}"></section>
                        <section style="${dot4Style}"></section>
                    </section>
                </section>
            </section>
        `;

        return template;
    }
}
