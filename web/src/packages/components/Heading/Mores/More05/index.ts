import { ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { getStyleString } from '@/utils/markdown/index'

export const Heading05Config: ConfigType = {
    key: 'Heading05',
    chartKey: 'VHeading05',
    conKey: 'VCHeading05',
    title: '自定义标题-H05',
    category: ChatCategoryEnum.MORE,
    categoryName: ChatCategoryEnumName.MORE,
    package: PackagesCategoryEnum.HEADINGS,
    chartFrame: ChartFrameEnum.STATIC,
    image: 'heading05.png',
    option: {
        content: '```Heading05 \n结语\n```',
    },
    styles: {
        box: {
            "margin": "20px 0px"
        },
        line: {
            "margin": "0px",
            "padding": "0px",
            "outline": "0px",
            "max-width": "100%",
            "width": "2px",
            "height": "10px",
            "background-color": "var(--md-primary-color)",
            "box-sizing": "border-box !important",
            "overflow-wrap": "break-word !important",
            "visibility": "visible"
        },
        line2: {
            "margin": "8px 10px 0px",
            "height": "1px",
            "background-color": "var(--md-primary-color)",
        },
        head: {
            "display": "-webkit-box",
            "-webkit-box-pack": "justify",
            "width": "20px",
            "box-sizing": "border-box !important",
            "overflow-wrap": "break-word !important",
            'margin': '0px auto -4px'
        },
        content: {
            'text-align': 'center'
        },
        title: {
            "border-width": "1px",
            "border-style": "solid",
            "border-color": "var(--md-primary-color)",
            "display": "inline-block",
            "border-radius": "3px",
            "box-sizing": "border-box !important",
            "overflow-wrap": "break-word !important",
        },
        em: {
            "letter-spacing": "4px",
            "font-style": "italic",
            "color": "rgb(255, 129, 9)"
        }
    },
    render(text: string, baseStyle?: any) {
        const boxStyle = getStyleString({ ...baseStyle, ...this.styles.box });
        const titleStyle = getStyleString({ ...baseStyle, ...this.styles.title });
        const lineStyle = getStyleString({ ...baseStyle, ...this.styles.line });
        const headStyle = getStyleString({ ...baseStyle, ...this.styles.head });
        const contentStyle = getStyleString({ ...baseStyle, ...this.styles.content });
        const emStyle = getStyleString({ ...baseStyle, ...this.styles.em });
        const line2Style = getStyleString({ ...baseStyle, ...this.styles.line2 });

        const template = `
            <section data-name="Heading05" style="${boxStyle}">
                <section style="${headStyle}">
                   <section style="${lineStyle}"></section>
                   <section style="${lineStyle}"></section>
                </section>
                <section style="${contentStyle}">
                     <section style="${titleStyle}">
                        <section style="${line2Style}"></section>
                        <p style="padding:0px 10px 10px 10px;"><em style="${emStyle}">${text}</em></p>
                    </section>
                </section>
            </section>
        `;

        return template;
    }
}
