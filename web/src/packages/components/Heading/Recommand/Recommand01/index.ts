import { PackagesCategoryEnum, type FenceComponent, type FenceRenderContext } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { escapeHtml, field } from '@/packages/helpers'

export const HeadingR01Config: FenceComponent = {
    fence: true,
    key: 'HeadingR01',
    title: '推荐标题-HR01',
    category: ChatCategoryEnum.RECOMMAND,
    categoryName: ChatCategoryEnumName.RECOMMAND,
    package: PackagesCategoryEnum.HEADINGS,
    insert: '```HeadingR01 \n标题-H03\n子标题\n```',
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
