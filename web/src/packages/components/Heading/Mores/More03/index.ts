import { ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { getStyleString, parseMarkdown } from '@/utils/markdown/index'

export const Heading03Config: ConfigType = {
    key: 'Heading03',
    chartKey: 'VHeading03',
    conKey: 'VCHeading03',
    title: '自定义标题-H03',
    category: ChatCategoryEnum.MORE,
    categoryName: ChatCategoryEnumName.MORE,
    package: PackagesCategoryEnum.HEADINGS,
    chartFrame: ChartFrameEnum.STATIC,
    image: 'heading03.png',
    option: {
        content: '```Heading03 \n为什么强烈推荐？\n```',
    },
    styles: {
        content: {
            "outline": "0px",
            "display": "flex",
            "justify-content": "center",
            "align-items": "center"
        },
        box: {
            "margin": "20px auto 10px",
            "outline": "0px"
        },
        wrap: {
            "padding": "4px",
            "outline": "0px",
            "display": "inline-block",
            "background": "var(--md-primary-color)",
            "color": "rgb(255, 255, 255)"
        },
        title: {
            "padding": "6px 1.5em 6px 1em",
            "outline": "0px",
            "border-width": "1px",
            "border-style": "dashed",
            "border-color": "rgb(255, 255, 255)",
            "font-size": "16px",
            "letter-spacing": "1.5px",
            "font-weight": "bold",
            'text-align': 'center'
        }
    },
    render(text: string, baseStyle?: any) {
        const box = getStyleString({ ...baseStyle, ...this.styles.box });
        const contentStyle = getStyleString({ ...baseStyle, ...this.styles.content });
        const wrapStyle = getStyleString({ ...baseStyle, ...this.styles.wrap });
        const titleStyle = getStyleString({ ...baseStyle, ...this.styles.title });

        const template = `
            <section style="${box}">
                <section style="${contentStyle}">
                    <section style="${wrapStyle}">
                        <section data-brushtype="text" style="${titleStyle}">
                            ${text}
                        </section>
                    </section>
                </section>
            </section>
        `;

        return template;
    }
}
