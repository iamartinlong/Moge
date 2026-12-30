import { PackagesCategoryEnum, type FenceComponent, type FenceRenderContext } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { escapeHtml, field } from '@/packages/helpers'

export const Heading10Config: FenceComponent = {
    fence: true,
    key: 'Heading10',
    title: '自定义标题-H10',
    category: ChatCategoryEnum.MORE,
    categoryName: ChatCategoryEnumName.MORE,
    package: PackagesCategoryEnum.HEADINGS,
    insert: '```Heading10 \n标题-H03\n子标题\n```',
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
    render({ text, key, style, parseMarkdown }: FenceRenderContext) {
        const titleStyle = style('title');
        const wrapStyle = style('wrap');
        const subtitleStyle = style('subtitle');

        let lines = text.split('\n');
        let title = field(lines, 0);
        let subtitle = lines.slice(1).join('');
        //let result = parseMarkdown(body);

        const template = `
            <section  data-name="${key}">
                <section style="${wrapStyle}">
                    <section style="${titleStyle}">
                        ${escapeHtml(title)}
                    </section>
                    <section style="${subtitleStyle}">
                        ${escapeHtml(subtitle)}
                    </section>
                </section>
            </section>
        `;

        return template;
    }
}
