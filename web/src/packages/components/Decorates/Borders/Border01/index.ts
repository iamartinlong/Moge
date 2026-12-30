import { PackagesCategoryEnum, type FenceComponent, type FenceRenderContext } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'


export const Border01Config: FenceComponent = {
    fence: true,
    key: 'Border01',
    title: '边框-01',
    category: ChatCategoryEnum.BORDER,
    categoryName: ChatCategoryEnumName.BORDER,
    package: PackagesCategoryEnum.DECORATES,
    insert: '```Border01 \n墨格是一款专为微信公众号文章打造的高效排版工具。无论您是新媒体运营者、内容创作者还是偶尔需要美化文章的个人用户，墨格都能为您提供丰富的排版模板和便捷的设计功能，让您的文章脱颖而出。借助墨格，您可以轻松挑选符合文章风格的字体样式、颜色搭配以及图文布局，无需专业的设计技能就能制作出既专业又有吸引力的内容。此外，该工具还支持实时预览功能，确保您的每一次编辑都能立即看到效果，从而快速调整至最佳状态。无论是日常更新还是特别策划，墨格都是您理想的排版助手，让创作变得更加简单而充满乐趣。通过使用墨格，您的微信公众号文章将不再平凡，而是能够以独特的视觉效果吸引并留住更多的读者。\n```',
    styles: {
        content: {
            'border': '1px solid var(--md-primary-color)',
            'padding': '1rem 0.5rem',
            'margin': '20px 0'
        }
    },
    render({ text, key, style, parseMarkdown }: FenceRenderContext) {

        const contentStyle = style('content');
        const result = parseMarkdown(text)

        const tpl = `
            <section style="${contentStyle}">
                ${result}
            </section>
        `;

        return tpl;
    }
}
