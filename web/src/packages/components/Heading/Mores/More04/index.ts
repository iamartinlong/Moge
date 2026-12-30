import { PackagesCategoryEnum, type FenceComponent, type FenceRenderContext } from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'

export const Heading04Config: FenceComponent = {
    fence: true,
    key: 'Heading04',
    title: '自定义标题-H04',
    category: ChatCategoryEnum.MORE,
    categoryName: ChatCategoryEnumName.MORE,
    package: PackagesCategoryEnum.HEADINGS,
    insert: '```Heading04 \n为什么强烈推荐？\n```',
    styles: {
        box: {
            "margin": "20px 0px",
            'display': 'flex',
            'justify-content': 'center'
        },
        title: {
            "padding": "6px 1.5em",
            "background": "#272727",
            'border-bottom': '0.2em solid #f60c3e',
            "font-size": "16px",
            "letter-spacing": "1.5px",
            "font-weight": "bold",
            'text-align': 'center',
            'color': '#fff'
        }
    },
    render({ text, key, style, parseMarkdown }: FenceRenderContext) {
        const boxStyle = style('box');
        const titleStyle = style('title');

        const template = `
            <section style="${boxStyle}">
                <section style="${titleStyle}">
                    ${escapeHtml(text)}
                </section>
            </section>
        `;

        return template;
    }
}
