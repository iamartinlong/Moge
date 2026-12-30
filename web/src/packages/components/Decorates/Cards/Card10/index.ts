import { PackagesCategoryEnum, type FenceComponent, type FenceRenderContext } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { escapeHtml, field, restFromLine } from '@/packages/helpers'


export const Card10Config: FenceComponent = {
    fence: true,
    key: 'Card10',
    title: '卡片-10',
    category: ChatCategoryEnum.CARD,
    categoryName: ChatCategoryEnumName.CARD,
    package: PackagesCategoryEnum.DECORATES,
    insert: '```Card10 \n01\n姓名\n职称职位\n墨格是一款专为微信公众号文章打造的高效排版工具。无论您是新媒体运营者、内容创作者还是偶尔需要美化文章的个人用户，墨格都能为您提供丰富的排版模板和便捷的设计功能，让您的文章脱颖而出。借助墨格，您可以轻松挑选符合文章风格的字体样式、颜色搭配以及图文布局。\n```',
    styles: {
        box: {
            'padding': '4px',
            'border': '1px solid #f1f1f1',
            'border-radius': '4px',
            'margin-top': '20px'
        },
        wrap: {
            'background-color': '#f6f9ff',
            'padding': '20px',
            'border-radius': '4px'
        },
        order: {
            "transform": "translateY(-42px)",
            "display": "flex",
            "border-radius": "4px",
            "justify-content": "center"
        },
        orderText: {
            "display": "inline-flex",
            "width": "40px",
            "height": "40px",
            "background": "#f6f9ff",
            "border-radius": "4px",
            "align-items": "center",
            "justify-content": "center",
            'color':'var(--md-primary-color)',
            'font-weight': 'bold',
            'border': '1px solid var(--md-primary-color)',
            'box-shadow': '0 0 0 5px rgba(0,0,0,0.05)'
        },
        header: {
            'border-left': '4px solid var(--md-primary-color)',
            'padding-left': '10px',
            'margin-bottom': '20px'
        },
        title: {
            "color": "var(--md-primary-color)",
            'font-size': '22px',
            'display': 'inline-flex',
            'min-width': '100px',
            'border-bottom': '1px solid'
        },
        subTitle: {
            "color": "var(--md-primary-color)",
            'margin-top': '4px'
        },
        content: {

        }
    },
    render({ text, key, style, parseMarkdown }: FenceRenderContext) {

        const contentStyle = style('content');
        const titleStyle = style('title');
        const headerStyle = style('header');
        const subTitleStyle = style('subTitle');
        const wrapStyle = style('wrap');
        const boxStyle = style('box');
        const orderStyle = style('order');
        const orderTextStyle = style('orderText');

        let lines = text.split('\n');
        const order = field(lines, 0);
        let title = field(lines, 1);
        let subTitle = field(lines, 2);
        let rows = restFromLine(lines, 3);
        const content = parseMarkdown(rows);

        const tpl = `
            <section data-name="${key}" style="padding:30px 0">
                <section style="${boxStyle}">
                    <section style="${wrapStyle}">
                        <section style="${orderStyle}">
                            <section style="${orderTextStyle}">${escapeHtml(order)}</section>
                        </section>
                        <section style="${headerStyle}">
                            <section style="${titleStyle}">${escapeHtml(title)}</section>
                            <section style="${subTitleStyle}">${escapeHtml(subTitle)}</section>
                        </section>
                        <section style="${contentStyle}">${content}</section>
                    </section>
                </section>
            </section>
        `;

        return tpl;
    }
}
