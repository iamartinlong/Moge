import { PackagesCategoryEnum, type FenceComponent, type FenceRenderContext } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { escapeHtml, field } from '@/packages/helpers'

export const Card05Config: FenceComponent = {
    fence: true,
    key: 'Card05',
    title: '卡片-05',
    category: ChatCategoryEnum.CARD,
    categoryName: ChatCategoryEnumName.CARD,
    package: PackagesCategoryEnum.DECORATES,
    insert: '```Card05 \n标签\n标题\n墨格是一款专为微信公众号文章打造的高效排版工具。无论您者。\n```',
    styles: {
        card: {
            'margin': '1rem'
        },
        box:{
            'border-left': '1px solid #f1f1f1',
            'border-right': '1px solid #f1f1f1',
            'border-bottom': '1px solid #f1f1f1',
            'border-radius': '8px',
            'border-top':'4px solid var(--md-primary-color)',
            'padding': '20px 15px'
        },
        extra: {
            'color':'#808080'
        },
        title: {
            'font-size': '20px',
            'line-height': '2.5'
        },
        content: {

        },
    },
    render({ text, key, style, parseMarkdown }: FenceRenderContext) {

        const boxStyle = style('box');
        const cardStyle = style('card');
        const extraStyle = style('extra');
        const titleStyle = style('title');
        const contentStyle = style('content');

        let lines = text.split('\n');
        let extra = field(lines, 0); // 使用 trim() 去除可能存在的多余空格
        let title = field(lines, 1);
        let content = lines.slice(2).map(line => `<p>${escapeHtml(line.trim())}</p>`).join('');

        const template = `
            <section data-name="${key}" style="${cardStyle}">
                 <section style="${boxStyle}">
                    <section style="${extraStyle}">${escapeHtml(extra)}</section>
                    <section style="${titleStyle}">${escapeHtml(title)}</section>
                    <section style="${contentStyle}">${content}</section>
                 </section>
            </section>
        `;

        return template;
    }
}
