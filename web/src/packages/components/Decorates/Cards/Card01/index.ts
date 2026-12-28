import { ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { getStyleString, parseMarkdown } from '@/utils/markdown/index'

export const Card01Config: ConfigType = {
    key: 'Card01',
    chartKey: 'VCard01',
    conKey: 'VCCard01',
    title: '卡片-01',
    category: ChatCategoryEnum.CARD,
    categoryName: ChatCategoryEnumName.CARD,
    package: PackagesCategoryEnum.DECORATES,
    chartFrame: ChartFrameEnum.STATIC,
    image: 'card01.png',
    option: {
        content: '```Card01 \n墨格\n墨格是一款专为微信公众号文章打造的高效排版工具。无论您是新媒体运营者、内容创作者还是偶尔需要美化文章的个人用户，墨格都能为您提供丰富的排版模板和便捷的设计功能，让您的文章脱颖而出。借助墨格，您可以轻松挑选符合文章风格的字体样式、颜色搭配以及图文布局，无需专业的设计技能就能制作出既专业又有吸引力的内容。此外，该工具还支持实时预览功能，确保您的每一次编辑都能立即看到效果，从而快速调整至最佳状态。无论是日常更新还是特别策划，墨格都是您理想的排版助手，让创作变得更加简单而充满乐趣。通过使用墨格，您的微信公众号文章将不再平凡，而是能够以独特的视觉效果吸引并留住更多的读者。\n```'
    },
    styles: {
        title: {
            'display': 'inline-block',
            'padding': '4px 10px',
            'font-weight': 'bold'
        },
        content: {
            'padding': '10px'
        },
        card: {
            'margin': '30px 6px 30px 0px',
            'border': '2px solid var(--md-primary-color)',
            'padding': '0px 10px 10px 10px',
            'border-radius': '10px',
            'box-shadow': '6px 6px var(--md-primary-color)'
        },
        header: {
            'display': 'flex',
            'justify-content': 'space-between',
            'align-items': 'center',
            'border-bottom': '2px solid var(--md-primary-color)',
            'padding': '8px 0px'
        },
        dot: {
            'width': '8px',
            'height': '8px',
            'border-radius': '50%',
            'border': '2px solid var(--md-primary-color)',
            'display': 'inline-block'
        },
        dot_active: {
            'background': 'var(--md-primary-color)',
        },
        dot_wrap: {
            'display': 'flex',
            'gap': '6px'
        }
    },
    render(text: string, baseStyle?: any) {

        const cardStyle = getStyleString({ ...baseStyle, ...this.styles.card });
        const headerStyle = getStyleString({ ...baseStyle, ...this.styles.header });
        const titleStyle = getStyleString({ ...baseStyle, ...this.styles.title });
        const contentStyle = getStyleString({ ...baseStyle, ...this.styles.content });
        const dotStyle = getStyleString({ ...baseStyle, ...this.styles.dot });
        const dotActiveStyle = getStyleString({ ...baseStyle, ...this.styles.dot_active });
        const dotWrapStyle = getStyleString({ ...baseStyle, ...this.styles.dot_wrap });

        let lines = text.split('\n');
        let title = lines[0].trim(); // 使用 trim() 去除可能存在的多余空格
        let body = lines.slice(1).join('\n');
        const result = parseMarkdown(body);

        const template = `
            <section style="${cardStyle}">
                <section style="${headerStyle}">
                    <section style="${titleStyle}">${title}</section>
                    <section style="${dotWrapStyle}">
                        <section style="${dotStyle}"></section>
                        <section style="${dotStyle} ${dotActiveStyle}"></section>
                        <section style="${dotStyle}"></section>
                    </section>
                </section>
                <section style="${contentStyle}">
                    ${result}
                </section>
            </section>
        `;

        return template;
    }
}
