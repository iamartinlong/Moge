import { ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { getStyleString } from '@/utils/markdown/index'

export const Heading02Config: ConfigType = {
    key: 'Heading02',
    chartKey: 'VHeading02',
    conKey: 'VCHeading02',
    title: '自定义标题-H02',
    category: ChatCategoryEnum.MORE,
    categoryName: ChatCategoryEnumName.MORE,
    package: PackagesCategoryEnum.HEADINGS,
    chartFrame: ChartFrameEnum.STATIC,
    image: 'heading02.png',
    option: {
        content: '```Heading02 \n往期精彩推荐\n```',
    },
    styles: {
        content: {
            'background-color': 'var(--md-primary-color)',
            'border-top': '3px solid rgb(255, 178, 30)',
            'color': 'rgb(255, 255, 255)',
            'text-align': 'center',
            'padding': '5px 10px',
        },
        wrap: {
            'margin': '10px auto'
        },
        box: {
            'display': 'flex',
            'justify-content': 'center',
            'align-items': 'center',
        },
        arrow: {
            'display': 'flex',
            'justify-content': 'center',
            'align-items': 'flex-start',
        },
        arrow_dot: {
            'width': '0px',
            'height': '1px',
            'border-top': '10px solid var(--md-primary-color)',
            'border-left': '10px solid transparent',
            'border-right': '10px solid transparent',
        }
    },
    render(text: string, baseStyle?: any) {
        const box = getStyleString({ ...baseStyle, ...this.styles.box });
        const wrapStyle = getStyleString({ ...baseStyle, ...this.styles.wrap });
        const contentStyle = getStyleString({ ...baseStyle, ...this.styles.content });
        const arrowStyle = getStyleString({ ...baseStyle, ...this.styles.arrow });
        const arrowDotStyle = getStyleString({ ...baseStyle, ...this.styles.arrow_dot });

        const template = `
            <section style="${wrapStyle}">
                <section style="${box}">
                    <section>
                        <section style="${contentStyle}">${text}</section>
                        <section style="${arrowStyle}">
                            <section style="${arrowDotStyle}"></section>
                        </section>
                    </section>
                </section>
            </section>
        `;

        return template;
    }
}
