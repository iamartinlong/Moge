import { PackagesCategoryEnum, type FenceComponent, type FenceRenderContext } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { field } from '@/packages/helpers'

export const HeadingR02Config: FenceComponent = {
    fence: true,
    key: 'HeadingR02',
    title: '推荐标题-HR02',
    category: ChatCategoryEnum.RECOMMAND,
    categoryName: ChatCategoryEnumName.RECOMMAND,
    package: PackagesCategoryEnum.HEADINGS,
    insert: '```HeadingR02 \n标题-H03\n```',
    styles: {
        title: {
            'font-size': '20px'
        },
        borderBottom:{
            'width': '40px',
            'height': '3px',
            'background': 'linear-gradient(90deg, var(--md-primary-color), #88c0d0)',
            'margin-top': '10px',
            'border-radius': '3px' 
        },
        wrap: {
            'margin': '10px 0'
        }
    },
    render({ text, key, style, parseMarkdown }: FenceRenderContext) {
        const titleStyle = style('title');
        const wrapStyle = style('wrap');
        const borderBottomStyle = style('borderBottom');

        let lines = text.split('\n');
        let title = field(lines, 0);
        let result = parseMarkdown(title);

        const template = `
            <section  data-name="${key}">
                <section style="${wrapStyle}">
                    <section style="${titleStyle}">
                        ${result}
                        
                        <section style="${borderBottomStyle}">&nbsp;</section>
                    </section>
                </section>
            </section>
        `;

        return template;
    }
}
