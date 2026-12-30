import { PackagesCategoryEnum, type FenceComponent, type FenceRenderContext } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { escapeHtml, field, restFromLine } from '@/packages/helpers'

export const Card06Config: FenceComponent = {
    fence: true,
    key: 'Card06',
    title: '卡片-06',
    category: ChatCategoryEnum.CARD,
    categoryName: ChatCategoryEnumName.CARD,
    package: PackagesCategoryEnum.DECORATES,
    insert: '```Card06 \n标题\n墨格是一款专为微信公众号文章打造的高效排版工具。无论您者。\n```',
    styles: {
        card: {
            'margin': '1rem'
        },
        box: {
            'border-left': '4px solid var(--md-primary-color)',
            'padding': '8px 15px 15px 15px',
            'background-color': '#e8f1fc'
        },
        title: {
            'font-size': 'calc(18 / 16* 1rem)',
            'line-height': '2.5',
            'font-weight': '600'
        },
        content: {

        },
    },
    render({ text, key, style, parseMarkdown }: FenceRenderContext) {

        const boxStyle = style('box');
        const cardStyle = style('card');
        const titleStyle = style('title');
        const contentStyle = style('content');

        let lines = text.split('\n');
        let title = field(lines, 0);
        let rows = restFromLine(lines, 1);
        const content = parseMarkdown(rows);

        const template = `
            <section data-name="${key}" style="${cardStyle}">
                 <section style="${boxStyle}">
                    <section style="${titleStyle}">${escapeHtml(title)}</section>
                    <section style="${contentStyle}">${content}</section>
                 </section>
            </section>
        `;

        return template;
    }
}
