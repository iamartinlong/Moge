import { PackagesCategoryEnum, type FenceComponent, type FenceRenderContext } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { escapeHtml, field } from '@/packages/helpers'

export const Heading09Config: FenceComponent = {
    fence: true,
    key: 'Heading09',
    title: '日历-H09',
    category: ChatCategoryEnum.MORE,
    categoryName: ChatCategoryEnumName.MORE,
    package: PackagesCategoryEnum.HEADINGS,
    insert: '```Heading09 \nthusday\n18\n```',
    styles: {
        card: {
            'display': 'flex',
            'justify-content': 'center',
            'padding': '20px 0'
        },
        box: {
            'box-shadow': '0 4px 6px rgba(0, 0, 0, 0.1)',
            'border-radius': '10px',
            'overflow': 'hidden'
        },
        boxHeader: {
            'background-color': 'var(--md-primary-color)',
            'display': 'flex',
            'justify-content': 'space-around',
            'align-items':'center',
            'padding':'8px 10px',
            'gap':'10px'
        },
        title: {
            'font-size': '22px',
            'text-align': 'center',
            'padding': '10px 16px',
            'font-weight': 'bold'
        },
        subtitle: {
            'font-size': '14px',
            'color':'#fff'
        },
        dot: {
            'width': '10px',
            'height': '10px',
            'border-radius': '50%',
            'background-color': '#fff'
        },
    },
    render({ text, key, style, parseMarkdown }: FenceRenderContext) {
        const cardStyle = style('card');
        const boxStyle = style('box');
        const titleStyle = style('title');
        const subTitleStyle = style('subtitle');
        const boxHeaderStyle = style('boxHeader');

        const dot1Style = style('dot');

        let lines = text.split('\n');
        let subTitle = field(lines, 0);
        let title = lines.slice(1).map(line => `<p>${escapeHtml(line.trim())}</p>`).join('');

        const template = `
            <section data-name="${key}" style="${cardStyle}">
                <section style="${boxStyle}">
                    <section style="${boxHeaderStyle}">
                        <section style="${dot1Style}"></section>
                        <section style="${subTitleStyle}">${escapeHtml(subTitle)}</section>
                        <section style="${dot1Style}"></section>
                    </section>
                    <section style="${titleStyle}">${escapeHtml(title)}</section>
                </section>
            </section>
        `;

        return template;
    }
}
