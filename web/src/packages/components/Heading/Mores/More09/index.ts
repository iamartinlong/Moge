import { ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { getStyleString } from '@/utils/markdown/index'

export const Heading09Config: ConfigType = {
    key: 'Heading09',
    chartKey: 'VHeading09',
    conKey: 'VCHeading09',
    title: '日历-H09',
    category: ChatCategoryEnum.MORE,
    categoryName: ChatCategoryEnumName.MORE,
    package: PackagesCategoryEnum.HEADINGS,
    chartFrame: ChartFrameEnum.STATIC,
    image: 'heading09.png',
    option: {
        content: '```Heading09 \nthusday\n18\n```',
    },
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
    render(text: string, baseStyle?: any) {
        const cardStyle = getStyleString({ ...baseStyle, ...this.styles.card });
        const boxStyle = getStyleString({ ...baseStyle, ...this.styles.box });
        const titleStyle = getStyleString({ ...baseStyle, ...this.styles.title });
        const subTitleStyle = getStyleString({ ...baseStyle, ...this.styles.subtitle });
        const boxHeaderStyle = getStyleString({ ...baseStyle, ...this.styles.boxHeader });

        const dot1Style = getStyleString({ ...baseStyle, ...this.styles.dot });

        let lines = text.split('\n');
        let subTitle = lines[0].trim(); 
        let title = lines.slice(1).map(line => `<p>${line.trim()}</p>`).join('');

        const template = `
            <section data-name="${this.key}" style="${cardStyle}">
                <section style="${boxStyle}">
                    <section style="${boxHeaderStyle}">
                        <section style="${dot1Style}"></section>
                        <section style="${subTitleStyle}">${subTitle}</section>
                        <section style="${dot1Style}"></section>
                    </section>
                    <section style="${titleStyle}">${title}</section>
                </section>
            </section>
        `;

        return template;
    }
}
