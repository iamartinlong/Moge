import { PackagesCategoryEnum, type FenceComponent, type FenceRenderContext } from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'

export const Heading03Config: FenceComponent = {
    fence: true,
    key: 'Heading03',
    title: '自定义标题-H03',
    category: ChatCategoryEnum.MORE,
    categoryName: ChatCategoryEnumName.MORE,
    package: PackagesCategoryEnum.HEADINGS,
    insert: '```Heading03 \n为什么强烈推荐？\n```',
    styles: {
        content: {
            "outline": "0px",
            "display": "flex",
            "justify-content": "center",
            "align-items": "center"
        },
        box: {
            "margin": "20px auto 10px",
            "outline": "0px"
        },
        wrap: {
            "padding": "4px",
            "outline": "0px",
            "display": "inline-block",
            "background": "var(--md-primary-color)",
            "color": "rgb(255, 255, 255)"
        },
        title: {
            "padding": "6px 1.5em 6px 1em",
            "outline": "0px",
            "border-width": "1px",
            "border-style": "dashed",
            "border-color": "rgb(255, 255, 255)",
            "font-size": "16px",
            "letter-spacing": "1.5px",
            "font-weight": "bold",
            'text-align': 'center'
        }
    },
    render({ text, key, style, parseMarkdown }: FenceRenderContext) {
        const box = style('box');
        const contentStyle = style('content');
        const wrapStyle = style('wrap');
        const titleStyle = style('title');

        const template = `
            <section style="${box}">
                <section style="${contentStyle}">
                    <section style="${wrapStyle}">
                        <section data-brushtype="text" style="${titleStyle}">
                            ${escapeHtml(text)}
                        </section>
                    </section>
                </section>
            </section>
        `;

        return template;
    }
}
