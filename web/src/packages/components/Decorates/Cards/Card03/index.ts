import { PackagesCategoryEnum, type FenceComponent, type FenceRenderContext } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { escapeHtml, field, restFromLine } from '@/packages/helpers'

export const Card03Config: FenceComponent = {
    fence: true,
    key: 'Card03',
    title: '卡片-03',
    category: ChatCategoryEnum.CARD,
    categoryName: ChatCategoryEnumName.CARD,
    package: PackagesCategoryEnum.DECORATES,
    insert: '```Card03 \n墨格\n墨格是一款专为微信公众号文章打造的高效排版工具。无论您是新媒体运营者、内容创作者还是偶尔需要美化文章的个人用户，墨格都能为您提供丰富的排版模板和便捷的设计功能，让您的文章脱颖而出。\n```',
    styles: {
        card: {
            'margin-bottom': '1rem'
        },
        body: {
            'display': 'flex'
        },
        left: {
            "font-style": "italic",
            "font-weight": "700",
            "background": "#ff7a18",
            "color": "#fff",
            "padding": ".88rem 1rem",
            "display": "grid",
            "place-items": "center"
        },
        right: {
            "font-size": ".8rem",
            "background-size": "100% 1px",
            "background-repeat": "no-repeat",
            "background-position": "0 0",
            "background": "#fff2df",
            "border-radius": "8px",
            "overflow": "hidden",
            "padding": "0px 1rem"
        }
    },
    render({ text, key, style, parseMarkdown }: FenceRenderContext) {

        const cardStyle = style('card');
        const leftStyle = style('left');
        const rightStyle = style('right');
        const bodyStyle = style('body');

        let lines = text.split('\n');
        let title = field(lines, 0); // 使用 trim() 去除可能存在的多余空格
        let body = restFromLine(lines, 1);

        const result = parseMarkdown(body);

        const template = `
            <section data-name="${key}" style="${cardStyle}">
                 <section style="${bodyStyle}">
                    <section style="${leftStyle}">${escapeHtml(title)}</section>
                    <section style="${rightStyle}">${result}</section>
                 </section>
            </section>
        `;

        return template;
    }
}
