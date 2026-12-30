import { PackagesCategoryEnum, type FenceComponent, type FenceRenderContext } from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'

export const Heading05Config: FenceComponent = {
    fence: true,
    key: 'Heading05',
    title: '自定义标题-H05',
    category: ChatCategoryEnum.MORE,
    categoryName: ChatCategoryEnumName.MORE,
    package: PackagesCategoryEnum.HEADINGS,
    insert: '```Heading05 \n结语\n```',
    styles: {
        box: {
            "margin": "20px 0px"
        },
        line: {
            "margin": "0px",
            "padding": "0px",
            "outline": "0px",
            "max-width": "100%",
            "width": "2px",
            "height": "10px",
            "background-color": "var(--md-primary-color)",
            "box-sizing": "border-box !important",
            "overflow-wrap": "break-word !important",
            "visibility": "visible"
        },
        line2: {
            "margin": "8px 10px 0px",
            "height": "1px",
            "background-color": "var(--md-primary-color)",
        },
        head: {
            "display": "-webkit-box",
            "-webkit-box-pack": "justify",
            "width": "20px",
            "box-sizing": "border-box !important",
            "overflow-wrap": "break-word !important",
            'margin': '0px auto -4px'
        },
        content: {
            'text-align': 'center'
        },
        title: {
            "border-width": "1px",
            "border-style": "solid",
            "border-color": "var(--md-primary-color)",
            "display": "inline-block",
            "border-radius": "3px",
            "box-sizing": "border-box !important",
            "overflow-wrap": "break-word !important",
        },
        em: {
            "letter-spacing": "4px",
            "font-style": "italic",
            "color": "rgb(255, 129, 9)"
        }
    },
    render({ text, key, style, parseMarkdown }: FenceRenderContext) {
        const boxStyle = style('box');
        const titleStyle = style('title');
        const lineStyle = style('line');
        const headStyle = style('head');
        const contentStyle = style('content');
        const emStyle = style('em');
        const line2Style = style('line2');

        const template = `
            <section data-name="Heading05" style="${boxStyle}">
                <section style="${headStyle}">
                   <section style="${lineStyle}"></section>
                   <section style="${lineStyle}"></section>
                </section>
                <section style="${contentStyle}">
                     <section style="${titleStyle}">
                        <section style="${line2Style}"></section>
                        <p style="padding:0px 10px 10px 10px;"><em style="${emStyle}">${escapeHtml(text)}</em></p>
                    </section>
                </section>
            </section>
        `;

        return template;
    }
}
