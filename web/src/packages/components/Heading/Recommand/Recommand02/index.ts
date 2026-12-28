import { ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { getStyleString, parseMarkdown } from '@/utils/markdown/index'

export const HeadingR02Config: ConfigType = {
    key: 'HeadingR02',
    chartKey: 'VHeadingR02',
    conKey: 'VCHeadingR02',
    title: '推荐标题-HR02',
    category: ChatCategoryEnum.RECOMMAND,
    categoryName: ChatCategoryEnumName.RECOMMAND,
    package: PackagesCategoryEnum.HEADINGS,
    chartFrame: ChartFrameEnum.STATIC,
    image: 'HeadingR02.png',
    option: {
        content: '```HeadingR02 \n标题-H03\n```',
    },
    styles: {
        title: {
            'font-size': '20px'
        },
        borderBottom:{
            'width': '40px',
            'height': '3px',
            'background': 'linear-gradient(90deg, var(--md-primary-color), #88c0d0)',
            'margin-top': '10px',
            'border-radius': '3px' 
        },
        wrap: {
            'margin': '10px 0'
        }
    },
    render(text: string, baseStyle?: any) {
        const titleStyle = getStyleString({ ...baseStyle, ...this.styles.title });
        const wrapStyle = getStyleString({ ...baseStyle, ...this.styles.wrap });
        const borderBottomStyle = getStyleString({ ...baseStyle, ...this.styles.borderBottom });

        let lines = text.split('\n');
        let title = lines[0].trim();
        let result = parseMarkdown(title);

        const template = `
            <section  data-name="${this.key}">
                <section style="${wrapStyle}">
                    <section style="${titleStyle}">
                        ${result}
                        
                        <section style="${borderBottomStyle}">&nbsp;</section>
                    </section>
                </section>
            </section>
        `;

        return template;
    }
}
