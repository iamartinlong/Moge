import { ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { getStyleString } from '@/utils/markdown/index'

export const Heading07Config: ConfigType = {
    key: 'Heading07',
    chartKey: 'VHeading07',
    conKey: 'VCHeading07',
    title: '自定义标题-H07',
    category: ChatCategoryEnum.MORE,
    categoryName: ChatCategoryEnumName.MORE,
    package: PackagesCategoryEnum.HEADINGS,
    chartFrame: ChartFrameEnum.STATIC,
    image: 'heading07.png',
    option: {
        content: '```Heading07 \n为什么强烈推荐？\n```',
    },
    styles: {
        box: {
            "margin": "20px 0px",
            'display': 'flex',
            'justify-content': 'center'
        },
        title: {
            '--mask':
                `radial-gradient(15.62px at 50% 22px,#000 99%,#0000 101%) calc(50% - 20px) 0/40px 51% repeat-x,
            radial-gradient(6.25px at 50% 8.8px,#000 99%,#0000 101%) calc(50% - 8px) 0/16px 51% repeat-x,
    radial-gradient(6.25px at 50% -4.8px,#0000 99%,#000 101%) 50% 4px/16px calc(51% - 4px) repeat-x,
    radial-gradient(6.25px at 50% calc(100% - 8.8px),#000 99%,#0000 101%) calc(50% - 8px) 100%/16px 51% repeat-x,
    radial-gradient(6.25px at 50% calc(100% + 4.8px),#0000 99%,#000 101%) 50% calc(100% - 4px)/16px calc(51% - 4px) repeat-x`,
            '-webkit-mask': 'var(--mask)',
            'mask': 'var(--mask)',
            'background': 'linear-gradient(60deg, #4ECDC4, #00A0B0)',
            'min-height': '60px',
            "display": "flex",
            "align-items": "center",
            "justify-content": "center",
            'font-size':'18px',
            'font-weight':'bold',
            'padding':'0 22px',
            'box-shadow': '0 4px 6px rgba(0, 0, 0, 0.1)',
            'color':'#fff'
        }
    },
    render(text: string, baseStyle?: any) {
        const boxStyle = getStyleString({ ...baseStyle, ...this.styles.box });
        const titleStyle = getStyleString({ ...baseStyle, ...this.styles.title });

        const template = `
            <section style="${boxStyle}">
                <section style="${titleStyle}">
                    ${text}
                </section>
            </section>
        `;

        return template;
    }
}
