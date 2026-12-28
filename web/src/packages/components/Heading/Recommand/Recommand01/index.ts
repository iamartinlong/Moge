import { ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { getStyleString, parseMarkdown } from '@/utils/markdown/index'

export const HeadingR01Config: ConfigType = {
    key: 'HeadingR01',
    chartKey: 'VHeadingR01',
    conKey: 'VCHeadingR01',
    title: '推荐标题-HR01',
    category: ChatCategoryEnum.RECOMMAND,
    categoryName: ChatCategoryEnumName.RECOMMAND,
    package: PackagesCategoryEnum.HEADINGS,
    chartFrame: ChartFrameEnum.STATIC,
    image: 'heading10.png',
    option: {
        content: '```HeadingR01 \n标题-H03\n子标题\n```',
    },
    styles: {
        title: {
            'font-size': '20px'
        },
        subtitle: {
            'font-weight': 'bold',
            'font-size':'17px'
        },
        wrap: {
            'border-left': '3px solid var(--md-primary-color)',
            'padding':'0px 0px 0px 6px',
            'margin': '10px 0'
        }
    },
    render(text: string, baseStyle?: any) {
        const titleStyle = getStyleString({ ...baseStyle, ...this.styles.title });
        const wrapStyle = getStyleString({ ...baseStyle, ...this.styles.wrap });
        const subtitleStyle = getStyleString({ ...baseStyle, ...this.styles.subtitle });

        let lines = text.split('\n');
        let title = lines[0].trim();
        let subtitle = lines.slice(1).join('');
        //let result = parseMarkdown(body);

        const template = `
            <section  data-name="${this.key}">
                <section style="${wrapStyle}">
                    <section style="${titleStyle}">
                        ${title}
                    </section>
                    <section style="${subtitleStyle}">
                        ${subtitle}
                    </section>
                </section>
            </section>
        `;

        return template;
    }
}
