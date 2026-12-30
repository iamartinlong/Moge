import { PackagesCategoryEnum, type FenceComponent, type FenceRenderContext } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { escapeHtml, field, restFromLine } from '@/packages/helpers'

export const Card04Config: FenceComponent = {
    fence: true,
    key: 'Card04',
    title: '卡片-04',
    category: ChatCategoryEnum.CARD,
    categoryName: ChatCategoryEnumName.CARD,
    package: PackagesCategoryEnum.DECORATES,
    insert: '```Card04 \n标题\n子标题\n墨格是一款专为微信公众号文章打造的高效排版工具。\n```',
    styles: {
        card: {
            'margin-bottom': '1rem',
            'border': '1px solid #f1f1f1'
        },
        body: {
            'display': 'flex'
        },
        left: {
            'background-color': '#3a3a3a',
            'color': '#fff'
        },
        right: {
            'padding': '1rem',
            'border-left': '2px solid var(--md-primary-color)'
        },
        title: {
            'font-size': '24px'
        },
        subtitle: {
            'font-size': '16px',
            'color': '#666'
        },
        content: {}
    },
    render({ text, key, style, parseMarkdown }: FenceRenderContext) {

        const cardStyle = style('card');
        const leftStyle = style('left');
        const rightStyle = style('right');
        const bodyStyle = style('body');
        const titleStyle = style('title');
        const subtitleStyle = style('subtitle');
        const contentStyle = style('content');

        let lines = text.split('\n');
        let title = field(lines, 0);
        let subtitle = field(lines, 1);
        let content = restFromLine(lines, 2);
        const body = parseMarkdown(content);

        const template = `
            <section data-name="${key}" style="${cardStyle}">
                 <section style="${bodyStyle}">
                    <section style="${leftStyle}"></section>
                    <section style="${rightStyle}">
                        <section style="${titleStyle}">${escapeHtml(title)}</section>
                        <section style="${subtitleStyle}">${escapeHtml(subtitle)}</section>
                        <section style="${contentStyle}">${body}</section>
                    </section>
                 </section>
            </section>
        `;

        return template;
    }
}
