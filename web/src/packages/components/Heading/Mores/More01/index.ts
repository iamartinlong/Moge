import { ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { getStyleString, parseMarkdown } from '@/utils/markdown/index'

export const Heading01Config: ConfigType = {
    key: 'Heading01',
    chartKey: 'VHeading01',
    conKey: 'VCHeading01',
    title: '自定义标题-H01',
    category: ChatCategoryEnum.MORE,
    categoryName: ChatCategoryEnumName.MORE,
    package: PackagesCategoryEnum.HEADINGS,
    chartFrame: ChartFrameEnum.STATIC,
    image: 'h03.png',
    option: {
        content: '```Heading01 \n#第一行为标题-H03\n这里开始为正文\n```',
    },
    styles: {
        title: {
            'background': 'var(--md-primary-color)',
            'border-top-right-radius': '30px',
            'display': 'inline-block',
            'padding': '4px 20px',
            'color': '#fff'
        },
        content: {
            'border': '1px solid var(--md-primary-color)',
            'padding': '10px'
        },
        wrap: {
            'margin': '10px 0'
        }
    },
    render(text: string, baseStyle?: any) {
        const titleStyle = getStyleString({ ...baseStyle, ...this.styles.title });
        const wrapStyle = getStyleString({ ...baseStyle, ...this.styles.wrap });
        const contentStyle = getStyleString({ ...baseStyle, ...this.styles.content });

        let lines = text.split('\n');
        let title = lines[0].trim();
        let body = lines.slice(1).join('\n');
        let result = parseMarkdown(body);

        const template = `
            <section  data-name="${this.key}" style="${wrapStyle}">
                <section style="${titleStyle}">
                    ${title}
                </section>
                <section style="${contentStyle}">
                    ${result}
                </section>
            </section>
        `;

        return template;
    }
}
