import { PackagesCategoryEnum, type FenceComponent, type FenceRenderContext } from '@/packages/index.d'
import { escapeHtml } from '@/packages/helpers'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'

export const Heading08Config: FenceComponent = {
    fence: true,
    key: 'Heading08',
    title: '自定义标题-H08',
    category: ChatCategoryEnum.MORE,
    categoryName: ChatCategoryEnumName.MORE,
    package: PackagesCategoryEnum.HEADINGS,
    insert: '```Heading08 \n为什么强烈推荐？\n```',
    styles: {
        card: {
            'display': 'flex',
            'justify-content': 'center',
        },
        box: {
            'padding': '15px 0 10px 0'
        },
        title: {
            'font-size': '18px',
            'text-align': 'center',
            'padding': '0px 16px'
        },
        dot: {
            'width': '10px',
            'height': '10px',
        },
        dot1: {
            'border-top': '2px solid var(--md-primary-color)',
            'border-left': '2px solid var(--md-primary-color)'
        },
        dot2: {
            'border-top': '2px solid var(--md-primary-color)',
            'border-right': '2px solid var(--md-primary-color)'
        },
        dot3: {
            'border-bottom': '2px solid var(--md-primary-color)',
            'border-left': '2px solid var(--md-primary-color)'
        },
        dot4: {
            'border-bottom': '2px solid var(--md-primary-color)',
            'border-right': '2px solid var(--md-primary-color)'
        }
    },
    render({ text, key, style, parseMarkdown }: FenceRenderContext) {
        const cardStyle = style('card');
        const boxStyle = style('box');
        const titleStyle = style('title');

        const dot1Style = style('dot', 'dot1');
        const dot2Style = style('dot', 'dot2');
        const dot3Style = style('dot', 'dot3');
        const dot4Style = style('dot', 'dot4');

        const template = `
            <section data-name="${key}" style="${cardStyle}">
                <section style="${boxStyle}">
                    <section style="display: flex;justify-content: space-between;">
                        <section style="${dot1Style}"></section>
                        <section style="${dot2Style}"></section>
                    </section>
                    <section style="${titleStyle}">${escapeHtml(text)}</section>
                    <section style="display: flex;justify-content: space-between;">
                        <section style="${dot3Style}"></section>
                        <section style="${dot4Style}"></section>
                    </section>
                </section>
            </section>
        `;

        return template;
    }
}
