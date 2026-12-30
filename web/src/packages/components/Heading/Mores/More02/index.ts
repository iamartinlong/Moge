import { PackagesCategoryEnum, type FenceComponent, type FenceRenderContext } from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'

export const Heading02Config: FenceComponent = {
    fence: true,
    key: 'Heading02',
    title: '自定义标题-H02',
    category: ChatCategoryEnum.MORE,
    categoryName: ChatCategoryEnumName.MORE,
    package: PackagesCategoryEnum.HEADINGS,
    insert: '```Heading02 \n往期精彩推荐\n```',
    styles: {
        content: {
            'background-color': 'var(--md-primary-color)',
            'border-top': '3px solid rgb(255, 178, 30)',
            'color': 'rgb(255, 255, 255)',
            'text-align': 'center',
            'padding': '5px 10px',
        },
        wrap: {
            'margin': '10px auto'
        },
        box: {
            'display': 'flex',
            'justify-content': 'center',
            'align-items': 'center',
        },
        arrow: {
            'display': 'flex',
            'justify-content': 'center',
            'align-items': 'flex-start',
        },
        arrow_dot: {
            'width': '0px',
            'height': '1px',
            'border-top': '10px solid var(--md-primary-color)',
            'border-left': '10px solid transparent',
            'border-right': '10px solid transparent',
        }
    },
    render({ text, key, style, parseMarkdown }: FenceRenderContext) {
        const box = style('box');
        const wrapStyle = style('wrap');
        const contentStyle = style('content');
        const arrowStyle = style('arrow');
        const arrowDotStyle = style('arrow_dot');

        const template = `
            <section style="${wrapStyle}">
                <section style="${box}">
                    <section>
                        <section style="${contentStyle}">${escapeHtml(text)}</section>
                        <section style="${arrowStyle}">
                            <section style="${arrowDotStyle}"></section>
                        </section>
                    </section>
                </section>
            </section>
        `;

        return template;
    }
}
