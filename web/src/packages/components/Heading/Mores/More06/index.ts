import { ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { getStyleString } from '@/utils/markdown/index'

export const Heading06Config: ConfigType = {
    key: 'Heading06',
    chartKey: 'VHeading06',
    conKey: 'VCHeading06',
    title: '自定义标题-H06',
    category: ChatCategoryEnum.MORE,
    categoryName: ChatCategoryEnumName.MORE,
    package: PackagesCategoryEnum.HEADINGS,
    chartFrame: ChartFrameEnum.STATIC,
    image: 'heading06.png',
    option: {
        content: '```Heading06 \n精选推荐\n```',
    },
    styles: {
        box: {
            "margin": "20px 0px"
        },
        content: {
            "margin-top": "10px",
            "margin-bottom": "10px",
            "outline": "0px",
            "display": "flex",
            "flex-flow": "row",
            "text-align": "left",
            "justify-content": "flex-start"
        },
        line: {
            "display": "inline-block",
            "vertical-align": "middle",
            "width": "auto",
            "align-self": "center",
            "flex": "100 100 0%",
            "height": "auto"
        },
        line_bg: {
            "outline": "0px",
            "background-color": "rgb(223, 223, 223)",
            "height": "1px"
        },
        title: {
            "margin-right": "10px",
            "margin-left": "10px",
            "outline": "0px",
            "display": "inline-block",
            "vertical-align": "middle",
            "width": "auto",
            "align-self": "center",
            "flex": "0 0 auto",
            "min-width": "10%",
            "height": "auto",
            "line-height": "0"
        },
        text: {
            "display": "inline-block",
            "vertical-align": "top",
            "align-self": "flex-start",
            "flex": "0 0 auto",
            "background-color": "rgb(246, 246, 246)",
            'padding':'4px 10px'
        }
    },
    render(text: string, baseStyle?: any) {
        const boxStyle = getStyleString({ ...baseStyle, ...this.styles.box });
        const contentStyle = getStyleString({ ...baseStyle, ...this.styles.content });
        const lineStyle = getStyleString({ ...baseStyle, ...this.styles.line });
        const titleStyle = getStyleString({ ...baseStyle, ...this.styles.title });
        const line_bgStyle = getStyleString({ ...baseStyle, ...this.styles.line_bg });
        const textStyle = getStyleString({ ...baseStyle, ...this.styles.text });

        const template = `
            <section data-name="Heading06" style="${boxStyle}">
                <section style="${contentStyle}">
                   <section style="${lineStyle}">
                        <section style="${line_bgStyle}"></section>
                   </section>
                   <section style="${titleStyle}">
                        <section style="${textStyle}">${text}</section>
                   </section>
                   <section style="${lineStyle}">
                       <section style="${line_bgStyle}"></section>
                   </section>
                </section>
            </section>
        `;

        return template;
    }
}
