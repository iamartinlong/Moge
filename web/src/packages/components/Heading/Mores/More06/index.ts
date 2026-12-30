import { PackagesCategoryEnum, type FenceComponent, type FenceRenderContext } from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'

export const Heading06Config: FenceComponent = {
    fence: true,
    key: 'Heading06',
    title: '自定义标题-H06',
    category: ChatCategoryEnum.MORE,
    categoryName: ChatCategoryEnumName.MORE,
    package: PackagesCategoryEnum.HEADINGS,
    insert: '```Heading06 \n精选推荐\n```',
    styles: {
        box: {
            "margin": "20px 0px"
        },
        content: {
            "margin-top": "10px",
            "margin-bottom": "10px",
            "outline": "0px",
            "display": "flex",
            "flex-flow": "row",
            "text-align": "left",
            "justify-content": "flex-start"
        },
        line: {
            "display": "inline-block",
            "vertical-align": "middle",
            "width": "auto",
            "align-self": "center",
            "flex": "100 100 0%",
            "height": "auto"
        },
        line_bg: {
            "outline": "0px",
            "background-color": "rgb(223, 223, 223)",
            "height": "1px"
        },
        title: {
            "margin-right": "10px",
            "margin-left": "10px",
            "outline": "0px",
            "display": "inline-block",
            "vertical-align": "middle",
            "width": "auto",
            "align-self": "center",
            "flex": "0 0 auto",
            "min-width": "10%",
            "height": "auto",
            "line-height": "0"
        },
        text: {
            "display": "inline-block",
            "vertical-align": "top",
            "align-self": "flex-start",
            "flex": "0 0 auto",
            "background-color": "rgb(246, 246, 246)",
            'padding':'4px 10px'
        }
    },
    render({ text, key, style, parseMarkdown }: FenceRenderContext) {
        const boxStyle = style('box');
        const contentStyle = style('content');
        const lineStyle = style('line');
        const titleStyle = style('title');
        const line_bgStyle = style('line_bg');
        const textStyle = style('text');

        const template = `
            <section data-name="Heading06" style="${boxStyle}">
                <section style="${contentStyle}">
                   <section style="${lineStyle}">
                        <section style="${line_bgStyle}"></section>
                   </section>
                   <section style="${titleStyle}">
                        <section style="${textStyle}">${escapeHtml(text)}</section>
                   </section>
                   <section style="${lineStyle}">
                       <section style="${line_bgStyle}"></section>
                   </section>
                </section>
            </section>
        `;

        return template;
    }
}
