import { ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { getStyleString } from '@/utils/markdown/index'

export const Heading04Config: ConfigType = {
    key: 'Heading04',
    chartKey: 'VHeading04',
    conKey: 'VCHeading04',
    title: '自定义标题-H04',
    category: ChatCategoryEnum.MORE,
    categoryName: ChatCategoryEnumName.MORE,
    package: PackagesCategoryEnum.HEADINGS,
    chartFrame: ChartFrameEnum.STATIC,
    image: 'heading04.png',
    option: {
        content: '```Heading04 \n为什么强烈推荐？\n```',
    },
    styles: {
        box: {
            "margin": "20px 0px",
            'display': 'flex',
            'justify-content': 'center'
        },
        title: {
            "padding": "6px 1.5em",
            "background": "#272727",
            'border-bottom': '0.2em solid #f60c3e',
            "font-size": "16px",
            "letter-spacing": "1.5px",
            "font-weight": "bold",
            'text-align': 'center',
            'color': '#fff'
        }
    },
    render(text: string, baseStyle?: any) {
        const boxStyle = getStyleString({ ...baseStyle, ...this.styles.box });
        const titleStyle = getStyleString({ ...baseStyle, ...this.styles.title });

        const template = `
            <section style="${boxStyle}">
                <section style="${titleStyle}">
                    ${text}
                </section>
            </section>
        `;

        return template;
    }
}
