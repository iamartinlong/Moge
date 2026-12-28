import { ConfigType, PackagesCategoryEnum, ChartFrameEnum } from '@/packages/index.d'
import { ChatCategoryEnum, ChatCategoryEnumName } from '../../index.d'
import { getStyleString, parseMarkdown } from '@/utils/markdown/index'


export const Card02Config: ConfigType = {
    key: 'Card02',
    chartKey: 'VCard02',
    conKey: 'VCCard02',
    title: '卡片-02',
    category: ChatCategoryEnum.CARD,
    categoryName: ChatCategoryEnumName.CARD,
    package: PackagesCategoryEnum.DECORATES,
    chartFrame: ChartFrameEnum.STATIC,
    image: 'card02.png',
    option: {
        content: '```Card02 \n壹\n墨格是一款专为微信公众号文章打造的高效排版工具。无论您是新媒体运营者、内容创作者还是偶尔需要美化文章的个人用户，墨格都能为您提供丰富的排版模板和便捷的设计功能，让您的文章脱颖而出。借助墨格，您可以轻松挑选符合文章风格的字体样式、颜色搭配以及图文布局，无需专业的设计技能就能制作出既专业又有吸引力的内容。此外，该工具还支持实时预览功能，确保您的每一次编辑都能立即看到效果，从而快速调整至最佳状态。无论是日常更新还是特别策划，墨格都是您理想的排版助手，让创作变得更加简单而充满乐趣。通过使用墨格，您的微信公众号文章将不再平凡，而是能够以独特的视觉效果吸引并留住更多的读者。\n```'
    },
    styles: {
        card: {
            "text-align": "'center'",
            "justify-content": "'center'",
            "display": "'flex'",
            "flex-flow": "'row'",
            "margin-top": "10px",
            "margin-bottom": "10px",
            "visibility": "'visible'"
        },
        header: {
            'display': 'flex',
            'justify-content': 'space-between',
            'align-items': 'center',
            'border-bottom': '2px solid var(--md-primary-color)',
            'padding': '8px 0px'
        },
    },
    render(text: string, baseStyle?: any) {

        const cardStyle = getStyleString({ ...baseStyle, ...this.styles.card });

        let lines = text.split('\n');
        let title = lines[0].trim();
        let content = lines.slice(1).join('\n');
        const body = parseMarkdown(content);

        const template = `
            <section
    style="text-align: center; justify-content: center; display: flex; flex-flow: row; margin-top: 10px; margin-bottom: 10px; visibility: visible;">
    <section
        style="display: inline-block; width: 100%; vertical-align: top; align-self: flex-start; flex: 0 0 auto; padding: 13px; visibility: visible;">
        <section
            style="text-align: left; justify-content: flex-start; display: flex; flex-flow: row; visibility: visible;">
            <section
                style="display: inline-block; vertical-align: top; width: auto; align-self: flex-start; flex: 0 0 0%; line-height: 0; height: auto; margin-right: -1px; visibility: visible;">
                <section style="text-align: center; visibility: visible;">
                    <section
                        style="display: inline-block; width: 6px; height: 6px; vertical-align: top; overflow: hidden; border-style: solid; border-width: 1px; border-color: rgb(160, 160, 160); visibility: visible;">
                        <section style="text-align: justify; visibility: visible;">
                            <p style="text-wrap: wrap; visibility: visible;"><br style="visibility: visible;"></p>
                        </section>
                    </section>
                </section>
                <section
                    style="text-align: center; opacity: 0; margin-top: -1px; margin-bottom: -1px; visibility: visible;">
                    <section
                        style="display: inline-block; width: 6px; height: 6px; vertical-align: top; overflow: hidden; border-style: solid; border-width: 1px; border-color: rgb(160, 160, 160); visibility: visible;">
                        <section style="text-align: justify; visibility: visible;">
                            <p style="text-wrap: wrap; visibility: visible;"><br style="visibility: visible;"></p>
                        </section>
                    </section>
                </section>
                <section style="text-align: center; visibility: visible;">
                    <section
                        style="display: inline-block; width: 6px; height: 6px; vertical-align: top; overflow: hidden; border-style: solid; border-width: 1px; border-color: rgb(160, 160, 160); visibility: visible;">
                        <section style="text-align: justify; visibility: visible;">
                            <p style="text-wrap: wrap; visibility: visible;"><br style="visibility: visible;"></p>
                        </section>
                    </section>
                </section>
            </section>
            <section
                style="display: inline-block; vertical-align: top; width: auto; align-self: flex-start; flex: 0 0 0%; line-height: 0; height: auto; margin-right: -1px; visibility: visible;">
                <section style="text-align: center; opacity: 0; visibility: visible;">
                    <section
                        style="display: inline-block; width: 6px; height: 6px; vertical-align: top; overflow: hidden; border-style: solid; border-width: 1px; border-color: rgb(160, 160, 160); visibility: visible;">
                        <section style="text-align: justify; visibility: visible;">
                            <p style="text-wrap: wrap; visibility: visible;"><br style="visibility: visible;"></p>
                        </section>
                    </section>
                </section>
                <section style="text-align: center; margin-top: -1px; margin-bottom: -1px; visibility: visible;">
                    <section
                        style="display: inline-block; width: 6px; height: 6px; vertical-align: top; overflow: hidden; border-style: solid; border-width: 1px; border-color: rgb(160, 160, 160); visibility: visible;">
                        <section style="text-align: justify; visibility: visible;">
                            <p style="text-wrap: wrap; visibility: visible;"><br style="visibility: visible;"></p>
                        </section>
                    </section>
                </section>
            </section>
            <section
                style="display: inline-block; vertical-align: top; width: auto; align-self: flex-start; flex: 0 0 0%; line-height: 0; height: auto; margin-right: -1px; visibility: visible;">
                <section style="text-align: center; visibility: visible;">
                    <section
                        style="display: inline-block; width: 6px; height: 6px; vertical-align: top; overflow: hidden; border-style: solid; border-width: 1px; border-color: rgb(160, 160, 160); visibility: visible;">
                        <section style="text-align: justify; visibility: visible;">
                            <p style="text-wrap: wrap; visibility: visible;"><br style="visibility: visible;"></p>
                        </section>
                    </section>
                </section>
            </section>
            <section
                style="display: inline-block; vertical-align: top; width: auto; flex: 100 100 0%; height: auto; visibility: visible;">
                <section style="margin-bottom: 8px; visibility: visible;">
                    <section
                        style="background-image: linear-gradient(90deg, rgb(165, 183, 161) 0%, rgba(165, 183, 161, 0) 30%, rgba(165, 183, 161, 0) 70%, rgb(165, 183, 161) 100%); height: 1px; visibility: visible;">
                        <svg style="float: left; line-height: 0; width: 0px; vertical-align: top; visibility: visible;"
                            viewBox="0 0 1 1"></svg></section>
                </section>
            </section>
            <section
                style="display: inline-block; vertical-align: top; width: auto; align-self: flex-start; flex: 0 0 0%; line-height: 0; height: auto; margin-right: -1px; visibility: visible;">
                <section style="text-align: center; visibility: visible;">
                    <section
                        style="display: inline-block; width: 6px; height: 6px; vertical-align: top; overflow: hidden; border-style: solid; border-width: 1px; border-color: rgb(160, 160, 160); visibility: visible;">
                        <section style="text-align: justify; visibility: visible;">
                            <p style="text-wrap: wrap; visibility: visible;"><br style="visibility: visible;"></p>
                        </section>
                    </section>
                </section>
            </section>
            <section
                style="display: inline-block; vertical-align: top; width: auto; align-self: flex-start; flex: 0 0 0%; line-height: 0; height: auto; margin-right: -1px; visibility: visible;">
                <section style="text-align: center; opacity: 0; visibility: visible;">
                    <section
                        style="display: inline-block; width: 6px; height: 6px; vertical-align: top; overflow: hidden; border-style: solid; border-width: 1px; border-color: rgb(160, 160, 160); visibility: visible;">
                        <section style="text-align: justify; visibility: visible;">
                            <p style="text-wrap: wrap; visibility: visible;"><br style="visibility: visible;"></p>
                        </section>
                    </section>
                </section>
                <section
                    style="text-align: center; opacity: 1; margin-top: -1px; margin-bottom: -1px; visibility: visible;">
                    <section
                        style="display: inline-block; width: 6px; height: 6px; vertical-align: top; overflow: hidden; border-style: solid; border-width: 1px; border-color: rgb(160, 160, 160); visibility: visible;">
                        <section style="text-align: justify; visibility: visible;">
                            <p style="text-wrap: wrap; visibility: visible;"><br style="visibility: visible;"></p>
                        </section>
                    </section>
                </section>
            </section>
            <section
                style="display: inline-block; vertical-align: top; width: auto; align-self: flex-start; flex: 0 0 0%; line-height: 0; height: auto; visibility: visible;">
                <section style="text-align: center; visibility: visible;">
                    <section
                        style="display: inline-block; width: 6px; height: 6px; vertical-align: top; overflow: hidden; border-style: solid; border-width: 1px; border-color: rgb(160, 160, 160); visibility: visible;">
                        <section style="text-align: justify; visibility: visible;">
                            <p style="text-wrap: wrap; visibility: visible;"><br style="visibility: visible;"></p>
                        </section>
                    </section>
                </section>
                <section
                    style="text-align: center; opacity: 0; margin-top: -1px; margin-bottom: -1px; visibility: visible;">
                    <section
                        style="display: inline-block; width: 6px; height: 6px; vertical-align: top; overflow: hidden; border-style: solid; border-width: 1px; border-color: rgb(160, 160, 160); visibility: visible;">
                        <section style="text-align: justify; visibility: visible;">
                            <p style="text-wrap: wrap; visibility: visible;"><br style="visibility: visible;"></p>
                        </section>
                    </section>
                </section>
                <section style="text-align: center; visibility: visible;">
                    <section
                        style="display: inline-block; width: 6px; height: 6px; vertical-align: top; overflow: hidden; border-style: solid; border-width: 1px; border-color: rgb(160, 160, 160); visibility: visible;">
                        <section style="text-align: justify; visibility: visible;">
                            <p style="text-wrap: wrap; visibility: visible;"><br style="visibility: visible;"></p>
                        </section>
                    </section>
                </section>
            </section>
        </section>
        <section
            style="text-align: left; justify-content: flex-start; display: flex; flex-flow: row; visibility: visible;">
            <section
                style="display: inline-block; width: 100%; vertical-align: top; align-self: flex-start;  border-style: solid; border-width: 0px 1px; border-color: rgb(205, 116, 68) rgb(160, 160, 160); padding-right: 15px; padding-left: 15px; visibility: visible;">
                <section
                    style="text-align: center; justify-content: center; display: flex; flex-flow: row; margin-top: 10px; margin-bottom: 10px; visibility: visible;">
                    <section
                        style="display: inline-block; vertical-align: middle; width: auto; min-width: 5%; flex: 0 0 auto; height: auto; align-self: center; padding-right: 12px; visibility: visible;">
                        <section style="text-align: right; visibility: visible;">
                            <section style="color: rgb(52, 65, 55); visibility: visible;">
                                <p style="visibility: visible;">/</p>
                            </section>
                        </section>
                    </section>
                    <section
                        style="display: inline-block; vertical-align: middle; width: auto; align-self: center; flex: 0 0 auto; min-width: 5%; height: auto; padding: 2px; border-style: solid; border-width: 1px; border-color: rgba(62, 62, 62, 0.78); border-radius: 101px; overflow: hidden; line-height: 1; visibility: visible;">
                        <section style="font-size: 19px; margin-right: 0%; margin-left: 0%; visibility: visible;">
                            <section
                                style="display: inline-block; border-width: 1px; border-style: solid; border-color: rgba(62, 62, 62, 0.78); background-color: rgba(62, 62, 62, 0.78); width: 1.8em; height: 1.8em; line-height: 1.8em; border-radius: 100%; margin-left: auto; margin-right: auto; font-size: 16px; color: rgb(255, 255, 255); visibility: visible;">
                                <p style="visibility: visible;">${title}</p>
                            </section>
                        </section>
                    </section>
                    <section
                        style="display: inline-block; vertical-align: middle; width: auto; align-self: center; flex: 0 0 auto; min-width: 5%; height: auto; padding-left: 10px; visibility: visible;">
                        <section style="text-align: justify; color: rgb(52, 65, 55); visibility: visible;">
                            <p style="text-wrap: wrap; visibility: visible;">/</p>
                        </section>
                    </section>
                </section>
                <section style="text-align: justify; color: rgb(105, 115, 102); font-size: 15px; visibility: visible;">
                    ${body}
                </section>
            </section>
        </section>
        <section style="transform: perspective(0px);transform-style: flat;">
            <section
                style="text-align: left;justify-content: flex-start;display: flex;flex-flow: row;transform: rotateX(180deg);">
                <section
                    style="display: inline-block;vertical-align: top;width: auto;align-self: flex-start;flex: 0 0 0%;line-height: 0;height: auto;margin-right: -1px;">
                    <section style="text-align: center;">
                        <section
                            style="display: inline-block;width: 6px;height: 6px;vertical-align: top;overflow: hidden;border-style: solid;border-width: 1px;border-color: rgb(160, 160, 160);">
                            <section style="text-align: justify;">
                                <p style="text-wrap: wrap;"><br></p>
                            </section>
                        </section>
                    </section>
                    <section style="text-align: center;opacity: 0;margin-top: -1px;margin-bottom: -1px;">
                        <section
                            style="display: inline-block;width: 6px;height: 6px;vertical-align: top;overflow: hidden;border-style: solid;border-width: 1px;border-color: rgb(160, 160, 160);">
                            <section style="text-align: justify;">
                                <p style="text-wrap: wrap;"><br></p>
                            </section>
                        </section>
                    </section>
                    <section style="text-align: center;">
                        <section
                            style="display: inline-block;width: 6px;height: 6px;vertical-align: top;overflow: hidden;border-style: solid;border-width: 1px;border-color: rgb(160, 160, 160);">
                            <section style="text-align: justify;">
                                <p style="text-wrap: wrap;"><br></p>
                            </section>
                        </section>
                    </section>
                </section>
                <section
                    style="display: inline-block;vertical-align: top;width: auto;align-self: flex-start;flex: 0 0 0%;line-height: 0;height: auto;margin-right: -1px;">
                    <section style="text-align: center;opacity: 0;">
                        <section
                            style="display: inline-block;width: 6px;height: 6px;vertical-align: top;overflow: hidden;border-style: solid;border-width: 1px;border-color: rgb(160, 160, 160);">
                            <section style="text-align: justify;">
                                <p style="text-wrap: wrap;"><br></p>
                            </section>
                        </section>
                    </section>
                    <section style="text-align: center;margin-top: -1px;margin-bottom: -1px;">
                        <section
                            style="display: inline-block;width: 6px;height: 6px;vertical-align: top;overflow: hidden;border-style: solid;border-width: 1px;border-color: rgb(160, 160, 160);">
                            <section style="text-align: justify;">
                                <p style="text-wrap: wrap;"><br></p>
                            </section>
                        </section>
                    </section>
                </section>
                <section
                    style="display: inline-block;vertical-align: top;width: auto;align-self: flex-start;flex: 0 0 0%;line-height: 0;height: auto;margin-right: -1px;">
                    <section style="text-align: center;">
                        <section
                            style="display: inline-block;width: 6px;height: 6px;vertical-align: top;overflow: hidden;border-style: solid;border-width: 1px;border-color: rgb(160, 160, 160);">
                            <section style="text-align: justify;">
                                <p style="text-wrap: wrap;"><br></p>
                            </section>
                        </section>
                    </section>
                </section>
                <section style="display: inline-block;vertical-align: top;width: auto;flex: 100 100 0%;height: auto;">
                    <section style="margin-bottom: 8px;">
                        <section
                            style="background-image: linear-gradient(90deg, rgb(165, 183, 161) 0%, rgba(165, 183, 161, 0) 30%, rgba(165, 183, 161, 0) 70%, rgb(165, 183, 161) 100%);height: 1px;">
                            <svg style="float:left;line-height:0;width:0;vertical-align:top;" viewBox="0 0 1 1"></svg>
                        </section>
                    </section>
                </section>
                <section
                    style="display: inline-block;vertical-align: top;width: auto;align-self: flex-start;flex: 0 0 0%;line-height: 0;height: auto;margin-right: -1px;">
                    <section style="text-align: center;">
                        <section
                            style="display: inline-block;width: 6px;height: 6px;vertical-align: top;overflow: hidden;border-style: solid;border-width: 1px;border-color: rgb(160, 160, 160);">
                            <section style="text-align: justify;">
                                <p style="text-wrap: wrap;"><br></p>
                            </section>
                        </section>
                    </section>
                </section>
                <section
                    style="display: inline-block;vertical-align: top;width: auto;align-self: flex-start;flex: 0 0 0%;line-height: 0;height: auto;margin-right: -1px;">
                    <section style="text-align: center;opacity: 0;">
                        <section
                            style="display: inline-block;width: 6px;height: 6px;vertical-align: top;overflow: hidden;border-style: solid;border-width: 1px;border-color: rgb(160, 160, 160);">
                            <section style="text-align: justify;">
                                <p style="text-wrap: wrap;"><br></p>
                            </section>
                        </section>
                    </section>
                    <section style="text-align: center;opacity: 1;margin-top: -1px;margin-bottom: -1px;">
                        <section
                            style="display: inline-block;width: 6px;height: 6px;vertical-align: top;overflow: hidden;border-style: solid;border-width: 1px;border-color: rgb(160, 160, 160);">
                            <section style="text-align: justify;">
                                <p style="text-wrap: wrap;"><br></p>
                            </section>
                        </section>
                    </section>
                </section>
                <section
                    style="display: inline-block;vertical-align: top;width: auto;align-self: flex-start;flex: 0 0 0%;line-height: 0;height: auto;">
                    <section style="text-align: center;">
                        <section
                            style="display: inline-block;width: 6px;height: 6px;vertical-align: top;overflow: hidden;border-style: solid;border-width: 1px;border-color: rgb(160, 160, 160);">
                            <section style="text-align: justify;">
                                <p style="text-wrap: wrap;"><br></p>
                            </section>
                        </section>
                    </section>
                    <section style="text-align: center;opacity: 0;margin-top: -1px;margin-bottom: -1px;">
                        <section
                            style="display: inline-block;width: 6px;height: 6px;vertical-align: top;overflow: hidden;border-style: solid;border-width: 1px;border-color: rgb(160, 160, 160);">
                            <section style="text-align: justify;">
                                <p style="text-wrap: wrap;"><br></p>
                            </section>
                        </section>
                    </section>
                    <section style="text-align: center;">
                        <section
                            style="display: inline-block;width: 6px;height: 6px;vertical-align: top;overflow: hidden;border-style: solid;border-width: 1px;border-color: rgb(160, 160, 160);">
                            <section style="text-align: justify;">
                                <p style="text-wrap: wrap;"><br></p>
                            </section>
                        </section>
                    </section>
                </section>
            </section>
        </section>
    </section>
</section>
        `;

        return template;
    }
}
