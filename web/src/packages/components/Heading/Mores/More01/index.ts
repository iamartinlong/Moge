import { PackagesCategoryEnum, type FenceComponent, type FenceRenderContext } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { escapeHtml, field, restFromLine } from '@/packages/helpers'

export const Heading01Config: FenceComponent = {
    fence: true,
    key: 'Heading01',
    title: '自定义标题-H01',
    category: ChatCategoryEnum.MORE,
    categoryName: ChatCategoryEnumName.MORE,
    package: PackagesCategoryEnum.HEADINGS,
    insert: '```Heading01 \n#第一行为标题-H03\n这里开始为正文\n```',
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
    render({ text, key, style, parseMarkdown }: FenceRenderContext) {
        const titleStyle = style('title');
        const wrapStyle = style('wrap');
        const contentStyle = style('content');

        let lines = text.split('\n');
        let title = field(lines, 0);
        let body = restFromLine(lines, 1);
        let result = parseMarkdown(body);

        const template = `
            <section  data-name="${key}" style="${wrapStyle}">
                <section style="${titleStyle}">
                    ${escapeHtml(title)}
                </section>
                <section style="${contentStyle}">
                    ${result}
                </section>
            </section>
        `;

        return template;
    }
}
