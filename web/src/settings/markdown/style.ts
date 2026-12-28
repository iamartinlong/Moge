import type { IConfigOption } from '@/types/markdown'

export const fontFamilyOptions: IConfigOption[] = [
    {
        label: `无衬线`,
        value: `-apple-system-font,BlinkMacSystemFont, Helvetica Neue, PingFang SC, Hiragino Sans GB , Microsoft YaHei UI , Microsoft YaHei ,Arial,sans-serif`,
        desc: `字体123Abc`,
    },
    {
        label: `衬线`,
        value: `Optima-Regular, Optima, PingFangSC-light, PingFangTC-light, 'PingFang SC', Cambria, Cochin, Georgia, Times, 'Times New Roman', serif`,
        desc: `字体123Abc`,
    },
    {
        label: `等宽`,
        value: `Menlo, Monaco, 'Courier New', monospace`,
        desc: `字体123Abc`,
    },
]

export const fontSizeOptions: IConfigOption[] = [
    {
        label: `12px`,
        value: `12px`,
        desc: `更小`,
    },
    {
        label: `13px`,
        value: `13px`,
        desc: `稍小`,
    },
    {
        label: `14px`,
        value: `14px`,
        desc: `推荐`,
    },
    {
        label: `15px`,
        value: `15px`,
        desc: `稍大`,
    },
    {
        label: `16px`,
        value: `16px`,
        desc: `更大`,
    },
    {
        label: `17px`,
        value: `17px`,
        desc: `很大`,
    },
]

export const colorOptions: IConfigOption[] = [
    {
        label: `墨格青`,
        value: `#0f766e`,
        desc: `墨格品牌主色`,
        colors: [`#0f766e`, `#16a394`, `#5eada2`, `#e07a5f`, `#f2a65a`, `#e3f2ee`],
    },
    {
        label: `明亮`,
        value: `rgb(73, 146, 255)`,
        desc: `明亮`,
        colors: [
            "rgb(73, 146, 255)",
            "rgb(124, 255, 178)",
            "rgb(253, 221, 96)",
            "rgb(255, 110, 118)",
            "rgb(88, 217, 249)",
            "rgb(5, 192, 145)",
        ],
    },
    {
        label: `暗淡`,
        value: `rgb(84, 112, 198)`,
        desc: `稳重冷静`,
        colors: [
            "rgb(84, 112, 198)",
            "rgb(145, 204, 117)",
            "rgb(250, 200, 88)",
            "rgb(238, 102, 102)",
            "rgb(115, 192, 222)",
            "rgb(59, 162, 114)",
        ],
    },
    {
        label: `马卡龙`,
        value: `rgb(46, 199, 201)`,
        desc: `马卡龙`,
        colors: [
            "rgb(46, 199, 201)",
            "rgb(182, 162, 222)",
            "rgb(90, 177, 239)",
            "rgb(255, 185, 128)",
            "rgb(216, 122, 128)",
            "rgb(141, 152, 179)",
        ],
    },
    {
        label: `蓝绿`,
        value: `rgb(63, 177, 227)`,
        desc: `稳重冷静`,
        colors: [
            "rgb(63, 177, 227)",
            "rgb(107, 230, 193)",
            "rgb(98, 108, 145)",
            "rgb(160, 167, 230)",
            "rgb(196, 235, 173)",
            "rgb(150, 222, 232)",
        ],
    },
    {
        label: `深紫`,
        value: `rgb(155, 139, 186)`,
        desc: `深紫`,
        colors: [
            "rgb(155, 139, 186)",
            "rgb(224, 152, 199)",
            "rgb(143, 211, 232)",
            "rgb(113, 102, 158)",
            "rgb(204, 112, 175)",
            "rgb(124, 180, 204)",
        ],
    },
    {
        label: `复古`,
        value: `rgb(216, 124, 124)`,
        desc: `复古`,
        colors: [
            "rgb(216, 124, 124)",
            "rgb(145, 158, 139)",
            "rgb(215, 171, 130)",
            "rgb(110, 112, 116)",
            "rgb(97, 160, 168)",
            "rgb(239, 161, 141)",
        ],
    },
    {
        label: `粉青`,
        value: `rgb(252, 151, 175)`,
        desc: `粉青`,
        colors: [
            "rgb(252, 151, 175)",
            "rgb(135, 247, 207)",
            "rgb(247, 244, 148)",
            "rgb(114, 204, 255)",
            "rgb(247, 197, 160)",
            "rgb(212, 164, 235)",
        ],
    },
    
    {
        label: `灰粉`,
        value: `rgb(81, 107, 145)`,
        desc: `灰粉`,
        colors: [
            "rgb(81, 107, 145)",
            "rgb(89, 196, 230)",
            "rgb(237, 175, 218)",
            "rgb(147, 183, 227)",
            "rgb(165, 231, 240)",
            "rgb(203, 176, 227)",
        ],
    },
    {
        label: `青草`,
        value: `rgb(78, 163, 151)`,
        desc: `青草`,
        colors: [
            "rgb(78, 163, 151)",
            "rgb(34, 195, 170)",
            "rgb(123, 217, 165)",
            "rgb(208, 100, 138)",
            "rgb(245, 141, 178)",
            "rgb(242, 179, 201)",
        ],
    },
    {
        label: `罗马红`,
        value: `rgb(224, 31, 84)`,
        desc: `罗马红`,
        colors: [
            "rgb(224, 31, 84)",
            "rgb(94, 78, 165)",
            "rgb(245, 232, 200)",
            "rgb(184, 210, 199)",
            "rgb(198, 179, 142)",
            "rgb(164, 216, 194)",
        ],
    },
    {
        label: `深红`,
        value: `rgb(193, 46, 52)`,
        desc: `深红`,
        colors: [
            "rgb(193, 46, 52)",
            "rgb(230, 182, 0)",
            "rgb(0, 152, 217)",
            "rgb(43, 130, 29)",
            "rgb(0, 94, 170)",
            "rgb(51, 156, 168)",
        ],
    },
    {
        label: `橘红`,
        value: `rgb(137, 52, 72)`,
        desc: `橘红`,
        colors: [
            "rgb(137, 52, 72)",
            "rgb(217, 88, 80)",
            "rgb(235, 129, 70)",
            "rgb(255, 178, 72)",
            "rgb(242, 214, 67)",
            "rgb(235, 219, 164)",
        ],
    },
    {
        label: `经典蓝`,
        value: `#0F4C81`,
        desc: `稳重冷静`,
        colors: [
            "#0F4C81",
            "#b6a2de",
            "#5ab1ef",
            "#ffb980",
            "#d87a80",
            "#8d98b3",
        ],
    },
    {
        label: `翡翠绿`,
        value: `#009874`,
        desc: `自然平衡`,
        colors:['#009874']
    },
    {
        label: `活力橘`,
        value: `#FA5151`,
        desc: `热情活力`,
        colors:['#FA5151']
    },
    {
        label: `柠檬黄`,
        value: `#FECE00`,
        desc: `明亮温暖`,
        colors:['#FECE00']
    },
    {
        label: `薰衣紫`,
        value: `#92617E`,
        desc: `优雅神秘`,
        colors:[`#92617E`]
    },
    {
        label: `天空蓝`,
        value: `#55C9EA`,
        desc: `清爽自由`,
        colors:[`#55C9EA`]
    },
    {
        label: `玫瑰金`,
        value: `#B76E79`,
        desc: `奢华现代`,
        colors:[`#B76E79`]
    },
    {
        label: `橄榄绿`,
        value: `#556B2F`,
        desc: `沉稳自然`,
        colors:[`#556B2F`]
    },
    {
        label: `石墨黑`,
        value: `#333333`,
        desc: `内敛极简`,
        colors:[`#333333`]
    },
    {
        label: `雾烟灰`,
        value: `#A9A9A9`,
        desc: `柔和低调`,
        colors:[`#A9A9A9`]
    },
    {
        label: `樱花粉`,
        value: `#FFB7C5`,
        desc: `浪漫甜美`,
        colors:[`#FFB7C5`]
    },
]

const codeBlockUrlPrefix = `https://cdn.bootcdn.net/ajax/libs/highlight.js/11.10.0/styles/`
const codeBlockThemeList = [
    `1c-light.min.css`,
    `a11y-dark.min.css`,
    `a11y-light.min.css`,
    `agate.min.css`,
    `an-old-hope.min.css`,
    `androidstudio.min.css`,
    `arduino-light.min.css`,
    `arta.min.css`,
    `ascetic.min.css`,
    `atom-one-dark-reasonable.min.css`,
    `atom-one-dark.min.css`,
    `atom-one-light.min.css`,
    `brown-paper.min.css`,
    `codepen-embed.min.css`,
    `color-brewer.min.css`,
    `dark.min.css`,
    `default.min.css`,
    `devibeans.min.css`,
    `docco.min.css`,
    `far.min.css`,
    `felipec.min.css`,
    `foundation.min.css`,
    `github-dark-dimmed.min.css`,
    `github-dark.min.css`,
    `github.min.css`,
    `gml.min.css`,
    `googlecode.min.css`,
    `gradient-dark.min.css`,
    `gradient-light.min.css`,
    `grayscale.min.css`,
    `hybrid.min.css`,
    `idea.min.css`,
    `intellij-light.min.css`,
    `ir-black.min.css`,
    `isbl-editor-dark.min.css`,
    `isbl-editor-light.min.css`,
    `kimbie-dark.min.css`,
    `kimbie-light.min.css`,
    `lightfair.min.css`,
    `lioshi.min.css`,
    `magula.min.css`,
    `mono-blue.min.css`,
    `monokai-sublime.min.css`,
    `monokai.min.css`,
    `night-owl.min.css`,
    `nnfx-dark.min.css`,
    `nnfx-light.min.css`,
    `nord.min.css`,
    `obsidian.min.css`,
    `panda-syntax-dark.min.css`,
    `panda-syntax-light.min.css`,
    `paraiso-dark.min.css`,
    `paraiso-light.min.css`,
    `pojoaque.min.css`,
    `purebasic.min.css`,
    `qtcreator-dark.min.css`,
    `qtcreator-light.min.css`,
    `rainbow.min.css`,
    `routeros.min.css`,
    `school-book.min.css`,
    `shades-of-purple.min.css`,
    `srcery.min.css`,
    `stackoverflow-dark.min.css`,
    `stackoverflow-light.min.css`,
    `sunburst.min.css`,
    `tokyo-night-dark.min.css`,
    `tokyo-night-light.min.css`,
    `tomorrow-night-blue.min.css`,
    `tomorrow-night-bright.min.css`,
    `vs.min.css`,
    `vs2015.min.css`,
    `xcode.min.css`,
    `xt256.min.css`,
].sort()

export const codeBlockThemeOptions: IConfigOption[] = codeBlockThemeList.map((codeBlockTheme) => {
    const label = codeBlockTheme.replace(`.min.css`, ``)
    const value = `${codeBlockUrlPrefix}${codeBlockTheme}`
    return {
        label,
        value,
        desc: ``,
    }
})

export const legendOptions = [
    {
        label: `title 优先`,
        value: `title-alt`,
        desc: ``,
    },
    {
        label: `alt 优先`,
        value: `alt-title`,
        desc: ``,
    },
    {
        label: `只显示 title`,
        value: `title`,
        desc: ``,
    },
    {
        label: `只显示 alt`,
        value: `alt`,
        desc: ``,
    },
    {
        label: `不显示`,
        value: `none`,
        desc: ``,
    },
]
