import { PackagesCategoryEnum, type FenceComponent, type FenceRenderContext } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { field, restFromLine } from '@/packages/helpers'

export const Timeline01Config: FenceComponent = {
    fence: true,
    key: 'Timeline01',
    title: '时间轴-01',
    category: ChatCategoryEnum.TIMELINE,
    categoryName: ChatCategoryEnumName.TIMELINE,
    package: PackagesCategoryEnum.DECORATES,
    insert: '```Timeline01 \n墨格是一款专为微信公众号文章打造的高效排版工具。无论您者。\n```',
    styles: {
        card: {
            'margin': '0'
        },
        box: {
            'border-left': '1px solid var(--md-primary-color)',
            'display': 'flex',
            'align-items': 'start',
            'padding':'20px 0'
        },
        dotBox: {
            'width': '20px',
            'padding-top':'8px'
        },
        dot: {
            'background-color': 'var(--md-primary-color)',
            'width': '8px',
            'height': '8px',
            'margin-left': '-4px',
            'border-radius': '50%'
        },
        content: {

        },
    },
    render({ text, key, style, parseMarkdown }: FenceRenderContext) {

        const boxStyle = style('box');
        const cardStyle = style('card');
        const contentStyle = style('content');
        const dotStyle = style('dot');
        const dotBox = style('dotBox');

        // let lines = text.split('\n');
        // let title = field(lines, 0);
        // let rows = restFromLine(lines, 1);
        const content = parseMarkdown(text);

        const template = `
            <section data-name="${key}" style="${cardStyle}">
                 <section style="${boxStyle}">
                    <section style="${dotBox}">
                        <section style="${dotStyle}"></section>
                    </section>
                    <section style="${contentStyle}">${content}</section>
                 </section>
            </section>
        `;

        return template;
    }
}
