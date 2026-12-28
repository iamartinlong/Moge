import { ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { getStyleString, parseMarkdown } from '@/utils/markdown/index'


export const Card07Config: ConfigType = {
    key: 'Card07',
    chartKey: 'VCard07',
    conKey: 'VCCard07',
    title: '卡片-07',
    category: ChatCategoryEnum.CARD,
    categoryName: ChatCategoryEnumName.CARD,
    package: PackagesCategoryEnum.DECORATES,
    chartFrame: ChartFrameEnum.STATIC,
    image: 'card07.png',
    option: {
        content: '```Card07 \n人物卡片\n墨格是一款专为微信公众号文章打造的高效排版工具。无论您是新媒体运营者、内容创作者还是偶尔需要美化文章的个人用户，墨格都能为您提供丰富的排版模板和便捷的设计功能，让您的文章脱颖而出。借助墨格，您可以轻松挑选符合文章风格的字体样式、颜色搭配以及图文布局，无需专业的设计技能就能制作出既专业又有吸引力的内容。此外，该工具还支持实时预览功能，确保您的每一次编辑都能立即看到效果，从而快速调整至最佳状态。无论是日常更新还是特别策划，墨格都是您理想的排版助手，让创作变得更加简单而充满乐趣。。\n```'
    },
    styles: {
        header: {
            'margin-bottom': '-17px'
        },
        title: {
            "display": "inline-block",
            "background": "var(--md-primary-color)",
            "color": "#fff",
            "margin-left": "20px",
            "padding": "4px 12px",
            "border-radius": "4px",
            'min-width': '80px',
            'text-align': 'center',
            'box-shadow':'0 4px 6px rgba(0, 0, 0, 0.1)'
        },
        content: {
            'border': '1px solid var(--md-primary-color)',
            'padding': '2rem 0.5rem 1rem 0.5rem',
            'border-radius': '4px',
            'background-color': '#f4f8ff'
        }
    },
    render(text: string, baseStyle: any) {

        const contentStyle = getStyleString({ ...baseStyle, ...this.styles.content });
        const titleStyle = getStyleString({ ...baseStyle, ...this.styles.title });
        const headerStyle = getStyleString({ ...baseStyle, ...this.styles.header });

        let lines = text.split('\n');
        let title = lines[0].trim();
        let rows = lines.slice(1).join('\n');
        const content = parseMarkdown(rows);

        const tpl = `
            <section data-name="${this.key}">
                <section style="">
                    <section style="${headerStyle}">
                        <section style="${titleStyle}">${title}</section>
                    </section>
                    <section style="${contentStyle}">${content}</section>
                </section>
            </section>
        `;

        return tpl;
    }
}
