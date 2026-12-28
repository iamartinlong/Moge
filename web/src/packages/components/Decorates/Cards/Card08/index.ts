import { ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { getStyleString, parseMarkdown } from '@/utils/markdown/index'


export const Card08Config: ConfigType = {
    key: 'Card08',
    chartKey: 'VCard08',
    conKey: 'VCCard08',
    title: '卡片-08',
    category: ChatCategoryEnum.CARD,
    categoryName: ChatCategoryEnumName.CARD,
    package: PackagesCategoryEnum.DECORATES,
    chartFrame: ChartFrameEnum.STATIC,
    image: 'card08.png',
    option: {
        content: '```Card08 \n姓名\n职称职位\n墨格是一款专为微信公众号文章打造的高效排版工具。无论您是新媒体运营者、内容创作者还是偶尔需要美化文章的个人用户，墨格都能为您提供丰富的排版模板和便捷的设计功能，让您的文章脱颖而出。借助墨格，您可以轻松挑选符合文章风格的字体样式、颜色搭配以及图文布局。\n```'
    },
    styles: {
        box: {
            'padding': '4px',
            'border': '1px solid #f1f1f1',
            'border-radius':'4px'
        },
        wrap: {
            'background-color': '#f6f9ff',
            'padding': '20px',
            'border-radius':'4px'
        },
        header: {
            'border-left': '4px solid var(--md-primary-color)',
            'padding-left': '10px',
            'margin-bottom': '20px'
        },
        title: {
            "color": "var(--md-primary-color)",
            'font-size': '22px',
            'display': 'inline-flex',
            'min-width': '100px',
            'border-bottom': '1px solid'
        },
        subTitle: {
            "color": "var(--md-primary-color)",
            'margin-top':'4px'
        },
        content: {

        }
    },
    render(text: string, baseStyle: any) {

        const contentStyle = getStyleString({ ...baseStyle, ...this.styles.content });
        const titleStyle = getStyleString({ ...baseStyle, ...this.styles.title });
        const headerStyle = getStyleString({ ...baseStyle, ...this.styles.header });
        const subTitleStyle = getStyleString({ ...baseStyle, ...this.styles.subTitle });
        const wrapStyle = getStyleString({ ...baseStyle, ...this.styles.wrap });
        const boxStyle = getStyleString({ ...baseStyle, ...this.styles.box });

        let lines = text.split('\n');
        let title = lines[0].trim();
        let subTitle = lines[1].trim();
        let rows = lines.slice(2).join('\n');
        const content = parseMarkdown(rows);

        const tpl = `
            <section data-name="${this.key}">
                <section style="${boxStyle}">
                    <section style="${wrapStyle}">
                        <section style="${headerStyle}">
                            <section style="${titleStyle}">${title}</section>
                            <section style="${subTitleStyle}">${subTitle}</section>
                        </section>
                        <section style="${contentStyle}">${content}</section>
                    </section>
                </section>
            </section>
        `;

        return tpl;
    }
}
