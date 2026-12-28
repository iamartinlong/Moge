import type { IConfigOption, Theme } from '@/types/markdown';
import { toMerged } from 'es-toolkit'

const defaultTheme: Theme = {
    base: {
        '--md-primary-color': `#000000`,
        'text-align': `left`,
        'line-height': `1.75`,
    },
    block: {
        base: {},
        // 一级标题
        h1: {
            'margin': `1em 0`,
            'color': `var(--el-text-color-regular)`,
            'font-size': `1.4em`,
            'font-weight': `bold`,
        },

        // 二级标题
        h2: {
            'margin': `1em 0`,
            'font-size': `1.2em`,
            'font-weight': `bold`,
        },

        // 三级标题
        h3: {
            'margin': `0.8em 0`,
            'font-size': `1.0em`,
            'font-weight': `bold`,
        },

        // 四级标题
        h4: {
            'margin': `0.7em 0`,
            'font-size': `1em`,
            'font-weight': `bold`,
        },

        // 五级标题
        h5: {
            'margin': `0.6em 0`,
            'font-size': `1em`,
            'font-weight': `bold`,
        },

        // 六级标题
        h6: {
            'margin': `0.6em 0`,
            'font-size': `1em`,
        },

        // 段落
        p: {
            // 'margin': `1.5em 8px`,
            'letter-spacing': `0.1em`,
            'color': `var(--el-text-color-regular)`,
            'text-align': `justify`,
            'margin':'1em 0'
        },

        // 引用
        blockquote: {
            'font-style': `normal`,
            'border-left': `2px solid var(--md-primary-color)`,
            'padding': `1em`,
            'border-radius': `0px`,
            'color': `rgba(0,0,0,0.5)`,
            'background': `var(--blockquote-background)`,
            'margin': `2em 0px`,
        },

        // 引用内容
        blockquote_p: {
            'display': `block`,
            'font-size': `1em`,
            'letter-spacing': `0.1em`,
            'color': `var(--el-text-color-regular)`,
        },

        blockquote_note: {
        },

        blockquote_tip: {
        },

        blockquote_important: {
        },

        blockquote_warning: {
        },

        blockquote_caution: {
        },

        // GFM 警告块标题
        blockquote_title: {
            'display': `flex`,
            'align-items': `center`,
            'gap': `0.5em`,
            'margin-bottom': `0.5em`,
        },

        blockquote_title_note: {
            color: `#478be6`,
        },

        blockquote_title_tip: {
            color: `#57ab5a`,
        },

        blockquote_title_important: {
            color: `#986ee2`,
        },

        blockquote_title_warning: {
            color: `#c69026`,
        },

        blockquote_title_caution: {
            color: `#e5534b`,
        },

        blockquote_p_note: {
        },

        blockquote_p_tip: {
        },

        blockquote_p_important: {
        },

        blockquote_p_warning: {
        },

        blockquote_p_caution: {
        },

        // 代码块
        code_pre: {
            'font-size': `14px`,
            'overflow-x': `auto`,
            'border-radius': `8px`,
            'padding': `1em`,
            'line-height': `1.5`,
            'margin': `10px 0px`,
        },

        // 行内代码
        code: {
            'margin': 0,
            'white-space': `nowrap`,
            'font-family': `Menlo, Operator Mono, Consolas, Monaco, monospace`,
        },

        // 图片
        image: {
            'display': `block`,
            'width': `100% !important`,
            'margin': `0.1em auto 0.5em`,
            'border-radius': `4px`,
        },

        // 有序列表
        ol: {
            'padding-left': `1em`,
            'margin-left': `0`,
            'color': `var(--el-text-color-regular)`,
        },

        // 无序列表
        ul: {
            'list-style': `circle`,
            'padding-left': `1em`,
            'margin-left': `0`,
            'color': `var(--el-text-color-regular)`,
        },

        footnotes: {
            'margin': `0.5em 8px`,
            'font-size': `80%`,
            'color': `var(--el-text-color-regular)`,
        },

        figure: {
            margin: `1.5em 8px`,
            color: `var(--el-text-color-regular)`,
        },

        hr: {
            'border-style': `solid`,
            'border-width': `1px 0 0`,
            'border-color': `rgba(0,0,0,0.1)`,
            '-webkit-transform-origin': `0 0`,
            '-webkit-transform': `scale(1, 0.5)`,
            'transform-origin': `0 0`,
            'transform': `scale(1, 0.5)`,
        }
    },
    inline: {
        listitem: {
            'text-indent': `-1em`,
            'display': `block`,
            'margin': `0.2em 8px`,
            'color': `var(--el-text-color-regular)`,
        },

        codespan: {
            'font-size': `90%`,
            'background': `rgba(27,31,35,.05)`,
            'padding': `3px 5px`,
            'border-radius': `4px`,
            // 'word-break': `break-all`,
        },

        em: {
            'font-style': `italic`,
            'font-size': `inherit`,
        },

        link: {
            color: `#576b95`,
        },

        wx_link: {
            'color': `#576b95`,
            'text-decoration': `none`,
        },

        // 字体加粗样式
        strong: {
            'color': `var(--md-primary-color)`,
            'font-weight': `bold`,
            'font-size': `inherit`,
        },

        table: {
            'border-collapse': `collapse`,
            'border-spacing':'0',
            'display': 'block',
            'max-width': '100%',
            'text-align': `center`,
            'margin': `1em 0px`,
            'color': `var(--el-text-color-regular)`,
            'overlay':'auto'
        },

        thead: {
            'background': `rgba(68,51,255,.1)`,
            'font-weight': `bold`,
            'color': `var(--el-text-color-regular)`,
        },

        td: {
            'padding': `0.25em 0.5em`,
            'color': `#3f3f3f`,
            'border': `1px solid rgba(0,0,0,.1)`,
            'word-break': `keep-all`,
        },

        footnote: {
            'font-size': `12px`,
            'color': `var(--el-text-color-regular)`,
        },

        figcaption: {
            'text-align': `center`,
            'color': `#888`,
            'font-size': `0.8em`,
        },
    },
}

const classifyTheme: Theme = {
    base: {
        '--md-primary-color': `#000000`,
        'text-align': `left`,
        'line-height': `1.75`,
    },
    block: {
        base: {},
        // 一级标题
        h1: {
            'display': `table`,
            'padding': `0 1em`,
            'border-bottom': `2px solid var(--md-primary-color)`,
            'margin': `2em auto 1em`,
            'color': `var(--el-text-color-regular)`,
            'font-size': `1.2em`,
            'font-weight': `bold`,
            'text-align': `center`,
        },

        // 二级标题
        h2: {
            'display': `table`,
            'padding': `0 0.2em`,
            'margin': `3em auto 2em`,
            'color': `#fff`,
            'background': `var(--md-primary-color)`,
            'font-size': `1.2em`,
            'font-weight': `bold`,
            'text-align': `center`,
        },

        // 三级标题
        h3: {
            'padding-left': `8px`,
            'border-left': `3px solid var(--md-primary-color)`,
            'margin': `2em 8px 0.75em 0`,
            'color': `var(--el-text-color-regular)`,
            'font-size': `1.1em`,
            'font-weight': `bold`,
            'line-height': `1.2`,
        },

        // 四级标题
        h4: {
            'margin': `2em 8px 0.5em`,
            'color': `var(--md-primary-color)`,
            'font-size': `1em`,
            'font-weight': `bold`,
        },

        // 五级标题
        h5: {
            'margin': `1.5em 8px 0.5em`,
            'color': `var(--md-primary-color)`,
            'font-size': `1em`,
            'font-weight': `bold`,
        },

        // 六级标题
        h6: {
            'margin': `1.5em 8px 0.5em`,
            'font-size': `1em`,
            'color': `var(--md-primary-color)`,
        },

        // 段落
        p: {
            // 'margin': `1.5em 8px`,
            'letter-spacing': `0.1em`,
            'color': `var(--el-text-color-regular)`,
            'text-align': `justify`,
        },

        // 引用
        blockquote: {
            'font-style': `normal`,
            'border-left': `none`,
            'padding': `1em`,
            'border-radius': `8px`,
            'color': `rgba(0,0,0,0.5)`,
            'background': `var(--blockquote-background)`,
            'margin': `2em 8px`,
        },

        // 引用内容
        blockquote_p: {
            'display': `block`,
            'font-size': `1em`,
            'letter-spacing': `0.1em`,
            'color': `var(--el-text-color-regular)`,
        },

        blockquote_note: {
        },

        blockquote_tip: {
        },

        blockquote_important: {
        },

        blockquote_warning: {
        },

        blockquote_caution: {
        },

        // GFM 警告块标题
        blockquote_title: {
            'display': `flex`,
            'align-items': `center`,
            'gap': `0.5em`,
            'margin-bottom': `0.5em`,
        },

        blockquote_title_note: {
            color: `#478be6`,
        },

        blockquote_title_tip: {
            color: `#57ab5a`,
        },

        blockquote_title_important: {
            color: `#986ee2`,
        },

        blockquote_title_warning: {
            color: `#c69026`,
        },

        blockquote_title_caution: {
            color: `#e5534b`,
        },

        blockquote_p_note: {
        },

        blockquote_p_tip: {
        },

        blockquote_p_important: {
        },

        blockquote_p_warning: {
        },

        blockquote_p_caution: {
        },

        // 代码块
        code_pre: {
            'font-size': `14px`,
            'overflow-x': `auto`,
            'border-radius': `8px`,
            'padding': `1em`,
            'line-height': `1.5`,
            'margin': `10px 8px`,
        },

        // 行内代码
        code: {
            'margin': 0,
            'white-space': `nowrap`,
            'font-family': `Menlo, Operator Mono, Consolas, Monaco, monospace`,
        },

        // 图片
        image: {
            'display': `block`,
            'width': `100% !important`,
            'margin': `0.1em auto 0.5em`,
            'border-radius': `4px`,
        },

        // 有序列表
        ol: {
            'padding-left': `1em`,
            'margin-left': `0`,
            'color': `var(--el-text-color-regular)`,
        },

        // 无序列表
        ul: {
            'list-style': `circle`,
            'padding-left': `1em`,
            'margin-left': `0`,
            'color': `var(--el-text-color-regular)`,
        },

        footnotes: {
            'margin': `0.5em 8px`,
            'font-size': `80%`,
            'color': `var(--el-text-color-regular)`,
        },

        figure: {
            margin: `1.5em 8px`,
            color: `var(--el-text-color-regular)`,
        },

        hr: {
            'border-style': `solid`,
            'border-width': `1px 0 0`,
            'border-color': `rgba(0,0,0,0.1)`,
            '-webkit-transform-origin': `0 0`,
            '-webkit-transform': `scale(1, 0.5)`,
            'transform-origin': `0 0`,
            'transform': `scale(1, 0.5)`,
        }
    },
    inline: {
        listitem: {
            'text-indent': `-1em`,
            'display': `block`,
            'margin': `0.2em 8px`,
            'color': `var(--el-text-color-regular)`,
        },

        codespan: {
            'font-size': `90%`,
            'background': `rgba(27,31,35,.05)`,
            'padding': `3px 5px`,
            'border-radius': `4px`,
            // 'word-break': `break-all`,
        },

        em: {
            'font-style': `italic`,
            'font-size': `inherit`,
        },

        link: {
            color: `#576b95`,
        },

        wx_link: {
            'color': `#576b95`,
            'text-decoration': `none`,
        },

        // 字体加粗样式
        strong: {
            'color': `var(--md-primary-color)`,
            'font-weight': `bold`,
            'font-size': `inherit`,
        },

        table: {
            'border-collapse': `collapse`,
            'text-align': `center`,
            'margin': `1em 8px`,
            'color': `var(--el-text-color-regular)`,
        },

        thead: {
            'background': `rgba(0, 0, 0, 0.05)`,
            'font-weight': `bold`,
            'color': `var(--el-text-color-regular)`,
        },

        td: {
            'border': `1px solid #dfdfdf`,
            'padding': `0.25em 0.5em`,
            'color': `#3f3f3f`,
            'word-break': `keep-all`,
        },

        footnote: {
            'font-size': `12px`,
            'color': `var(--el-text-color-regular)`,
        },

        figcaption: {
            'text-align': `center`,
            'color': `#888`,
            'font-size': `0.8em`,
        },
    },
}

const graceTheme = toMerged(defaultTheme, {
    base: {
    },
    block: {
        'h1': {
            'padding': `0.5em 1em`,
            'border-bottom': `2px solid var(--md-primary-color)`,
            'font-size': `1.4em`,
            'text-shadow': `2px 2px 4px rgba(0,0,0,0.1)`,
        },

        'h2': {
            'padding': `0.3em 1em`,
            'border-radius': `8px`,
            'font-size': `1.3em`,
            'box-shadow': `0 4px 6px rgba(0,0,0,0.1)`,
        },

        'h3': {
            'padding-left': `12px`,
            'font-size': `1.2em`,
            'border-left': `4px solid var(--md-primary-color)`,
            'border-bottom': `1px dashed var(--md-primary-color)`,
        },

        'h4': {
            'font-size': `1.1em`,
        },

        'h5': {
            'font-size': `1em`,
        },

        'h6': {
            'font-size': `1em`,
        },

        'p': {
        },

        'blockquote': {
            'font-style': `italic`,
            'padding': `1em 1em 1em 2em`,
            'border-left': `4px solid var(--md-primary-color)`,
            'border-radius': `6px`,
            'color': `rgba(0,0,0,0.6)`,
            'box-shadow': `0 4px 6px rgba(0,0,0,0.05)`,
        },

        'blockquote_p': {
        },

        'markdown-alert': {
            'font-style': `italic`,
        },

        'code_pre': {
            'box-shadow': `inset 0 0 10px rgba(0,0,0,0.05)`,
        },

        'code': {
            'white-space': `pre-wrap`,
            'font-family': `'Fira Code', Menlo, Operator Mono, Consolas, Monaco, monospace`,
        },

        'image': {
            'border-radius': `8px`,
            'box-shadow': `0 4px 8px rgba(0,0,0,0.1)`,
        },

        'ol': {
            'padding-left': `1.5em`,
        },

        'ul': {
            'list-style': `none`,
            'padding-left': `1.5em`,
        },

        'footnotes': {

        },

        'figure': {

        },

        'hr': {
            height: `1px`,
            border: `none`,
            margin: `2em 0`,
            background: `linear-gradient(to right, rgba(0,0,0,0), rgba(0,0,0,0.1), rgba(0,0,0,0))`,
        },
    },
    inline: {
        listitem: {
            margin: `0.5em 8px`,
        },

        codespan: {
        },

        em: {
        },

        link: {
        },

        wx_link: {
        },

        strong: {
        },

        table: {
            'border-collapse': `separate`,
            'border-spacing': `0`,
            'border-radius': `8px`,
            'margin': `1em 8px`,
            'color': `var(--el-text-color-regular)`,
            'box-shadow': `0 4px 6px rgba(0,0,0,0.1)`,
            'overflow': `hidden`,
        },

        thead: {
            color: `#fff`,
        },

        td: {
            padding: `0.5em 1em`,
        },

        footnote: {
            color: `rgba(0,0,0,0.5)`,
        },

        figcaption: {

        },
    },
});

const greenTheme = toMerged(defaultTheme, {
    base: {
    },
    block: {
        'h1': {
            'padding': `0.5em 1em`,
            'border': `2px solid #000`,
            'font-size': `1.4em`,
            'text-shadow': `2px 2px 4px rgba(0,0,0,0.1)`,
            'box-shadow': '6px 6px var(--md-primary-color)'
        },

        'h2': {
            'padding': `0 0.3em`,
            'font-size': `1.3em`,
            'box-shadow': `inset 0px -14px var(--md-primary-color)`,
            'background': 'none',
            'color': '#333'
        },

        'h3': {
            'padding-left': `12px`,
            'font-size': `1.2em`,
            'border-left': `4px solid var(--md-primary-color)`,
        },

        'h4': {
            'font-size': `1.1em`,
        },

        'h5': {
            'font-size': `1em`,
            'background-color': `var(--md-primary-color)`,
            'color': `#fff`,
            'display': `inline-block`,
            'padding': `0px 4px`,
            'border-radius': `6px`,
        },

        'h6': {
            'font-size': `1em`,
            'background-color': `var(--md-primary-color)`,
            'color': `#fff`,
            'display': `inline-block`,
            'padding': `0px 4px`
        },

        'p': {
        },

        'blockquote': {
            'font-style': `italic`,
            'padding': `1em 1em 1em 2em`,
            'border-left': `4px solid var(--md-primary-color)`,
            'border-radius': `6px`,
            'color': `rgba(0,0,0,0.6)`,
            'box-shadow': `0 4px 6px rgba(0,0,0,0.05)`,
        },

        'blockquote_p': {
        },

        'markdown-alert': {
            'font-style': `italic`,
        },

        'code_pre': {
            'box-shadow': `inset 0 0 10px rgba(0,0,0,0.05)`,
        },

        'code': {
            'white-space': `pre-wrap`,
            'font-family': `'Fira Code', Menlo, Operator Mono, Consolas, Monaco, monospace`,
        },

        'image': {
            'border-radius': `8px`,
            'box-shadow': `0 4px 8px rgba(0,0,0,0.1)`,
        },

        'ol': {
            'padding-left': `1.5em`,
        },

        'ul': {
            'list-style': `none`,
            'padding-left': `1.5em`,
        },

        'footnotes': {

        },

        'figure': {

        },

        'hr': {
            height: `1px`,
            border: `none`,
            margin: `2em 0`,
            background: `linear-gradient(to right, rgba(0,0,0,0), rgba(0,0,0,0.1), rgba(0,0,0,0))`,
        },
    },
    inline: {
        listitem: {
            margin: `0.5em 8px`,
        },

        codespan: {
        },

        em: {
        },

        link: {
        },

        wx_link: {
        },

        strong: {
        },

        table: {
            'border-collapse': `separate`,
            'border-spacing': `0`,
            'border-radius': `8px`,
            'margin': `1em 8px`,
            'color': `var(--el-text-color-regular)`,
            'box-shadow': `0 4px 6px rgba(0,0,0,0.1)`,
            'overflow': `hidden`,
        },

        thead: {
            color: `#fff`,
        },

        td: {
            padding: `0.5em 1em`,
        },

        footnote: {
            color: `rgba(0,0,0,0.5)`,
        },

        figcaption: {

        },
    },
});

const fashionTheme = toMerged(defaultTheme, {
    base: {
    },
    block: {
        'h1': {
            'padding': `0.5em 1em`,
            'border': 'none',
            'color': '#FFF',
            'font-size': `1.4em`,
            'text-shadow': `2px 2px 4px rgba(0,0,0,0.1)`,
            'background-size': `70% 70%`,
            'background-image': `radial-gradient(
                    circle at 100% 100%,
                    transparent 0,
                    transparent 12px,
                    var(--md-primary-color) 13px
                ),
                radial-gradient(
                    circle at 0 0,
                    transparent 0,
                    transparent 12px,
                    var(--md-primary-color) 13px
                ),
                radial-gradient(
                    circle at 100% 0,
                    transparent 0,
                    transparent 12px,
                    var(--md-primary-color) 13px
                ),
                radial-gradient(
                    circle at 0 100%,
                    transparent 0,
                    transparent 12px,
                    var(--md-primary-color) 13px
                )`,
            'background-repeat': `no-repeat`,
            'background-position': `right bottom, left top, right top, left bottom`
        },

        'h2': {
            'padding': `0.3em 1em`,
            'font-size': `1.3em`,
            'box-shadow': `0 4px 6px rgba(0,0,0,0.1)`,
            'margin': `auto`,
            'width': '200px',
            'height': `40px`,
            'background': `conic-gradient(from 270deg at 28px 28px, var(--md-primary-color) 0%, var(--md-primary-color) 90deg, transparent 90deg, transparent 360deg)`,
            'background-position': `-14px -14px`,
            'border': `1px solid #000`,
            'color': `#333`,
            'line-height': `40px`
        },

        'h3': {
            'padding-left': `12px`,
            'font-size': `1.2em`,
            'border-left': `4px solid var(--md-primary-color)`,
            'border-bottom': `1px dashed var(--md-primary-color)`,
        },

        'h4': {
            'font-size': `1.1em`,
        },

        'h5': {
            'font-size': `1em`,
        },

        'h6': {
            'font-size': `1em`,
        },

        'p': {
        },

        'blockquote': {
            'font-style': `italic`,
            'padding': `1em 1em 1em 2em`,
            'border-left': `4px solid var(--md-primary-color)`,
            'border-radius': `6px`,
            'color': `rgba(0,0,0,0.6)`,
            'box-shadow': `0 4px 6px rgba(0,0,0,0.05)`,
        },

        'blockquote_p': {
        },

        'markdown-alert': {
            'font-style': `italic`,
        },

        'code_pre': {
            'box-shadow': `inset 0 0 10px rgba(0,0,0,0.05)`,
        },

        'code': {
            'white-space': `pre-wrap`,
            'font-family': `'Fira Code', Menlo, Operator Mono, Consolas, Monaco, monospace`,
        },

        'image': {
            'border-radius': `8px`,
            'box-shadow': `0 4px 8px rgba(0,0,0,0.1)`,
        },

        'ol': {
            'padding-left': `1.5em`,
        },

        'ul': {
            'list-style': `none`,
            'padding-left': `1.5em`,
        },

        'footnotes': {

        },

        'figure': {

        },

        'hr': {
            height: `1px`,
            border: `none`,
            margin: `2em 0`,
            background: `linear-gradient(to right, rgba(0,0,0,0), rgba(0,0,0,0.1), rgba(0,0,0,0))`,
        }
    },
    inline: {
        listitem: {
            margin: `0.5em 8px`,
        },

        codespan: {
        },

        em: {
        },

        link: {
        },

        wx_link: {
        },

        strong: {
        },

        table: {
            'border-collapse': `separate`,
            'border-spacing': `0`,
            'border-radius': `8px`,
            'margin': `1em 8px`,
            'color': `var(--el-text-color-regular)`,
            'box-shadow': `0 4px 6px rgba(0,0,0,0.1)`,
            'overflow': `hidden`,
        },

        thead: {
            color: `#fff`,
        },

        td: {
            padding: `0.5em 1em`,
        },

        footnote: {
            color: `rgba(0,0,0,0.5)`,
        },

        figcaption: {

        },
    },
});

export const themeMap = {
    default: defaultTheme,
    classify: classifyTheme,
    grace: graceTheme,
    green: greenTheme,
    fashion: fashionTheme
}

export enum ThemeEnum {
    DEFAULT = 'default', // 经典
    CLASSIFY = 'classify',
    GREEN = 'green',     // 清新
    GRACE = 'grace',      // 优雅
    FASHION = 'fashion',  // 时尚
}


export const themeOptions: IConfigOption<keyof typeof themeMap>[] = [
    {
        label: `原生`,
        value: ThemeEnum.DEFAULT,
        desc: ``,
    },
    {
        label: `经典`,
        value: ThemeEnum.CLASSIFY,
        desc: ``,
    },
    {
        label: `优雅`,
        value: ThemeEnum.GRACE,
        desc: ``,
    },
    {
        label: `清新`,
        value: ThemeEnum.GREEN,
        desc: ``,
    },
    {
        label: `时尚`,
        value: ThemeEnum.FASHION,
        desc: ``,
    },
];

// 背景纹理
export const backgroundTextureOptions = [{
    label: 'Grid dots',
    value: 'Grid_Dots',
    style: {
        'background-image': 'radial-gradient(#e9e9e9 .75px, #fff .75px)',
        'background-size': 'calc(.75px / 0.25) calc(.75px* 4)',
    }
}, {
    label: 'Lined paper',
    value: 'Lined_Paper',
    style: {
        "background-color": "#fff",
        "background-image": "linear-gradient(90deg, transparent 79px, #abced4 79px, #abced4 81px, transparent 81px), linear-gradient(#eee .1em, transparent .1em)",
        "background-size": "100% 1.2em"
    }
}, {
    label: 'Cross-Dots',
    value: 'Cross_Dots',
    style: {
        'background': `radial-gradient(black 3px, transparent 4px),
    radial-gradient(black 3px, transparent 4px),
    linear-gradient(#fff 4px, transparent 0),
    linear-gradient(45deg, transparent 74px, transparent 75px, #a4a4a4 75px, #a4a4a4 76px, transparent 77px, transparent 109px),
    linear-gradient(-45deg, transparent 75px, transparent 76px, #a4a4a4 76px, #a4a4a4 77px, transparent 78px, transparent 109px),
    #fff`,
        'background-size': `109px 109px, 109px 109px,100% 6px, 109px 109px, 109px 109px`,
        'background-position': `54px 55px, 0px 0px, 0px 0px, 0px 0px, 0px 0px`
    }
}, {
    label: 'Blueprint_Grid',
    value: 'Blueprint_Grid',
    style: {
        'background-color': '#269',
        'background-image': `linear-gradient(white 2px, transparent 2px),
linear-gradient(90deg, white 2px, transparent 2px),
linear-gradient(rgba(255,255,255,.3) 1px, transparent 1px),
linear-gradient(90deg, rgba(255,255,255,.3) 1px, transparent 1px)`,
        'background-size': '100px 100px, 100px 100px, 20px 20px, 20px 20px',
        'background-position': '-2px -2px, -2px -2px, -1px -1px, -1px -1px'
    }
}, {
    label: 'Carbon_Fibre',
    value: 'Carbon_Fibre',
    style: {
        'background': `
radial-gradient(black 15%, transparent 16%) 0 0,
radial-gradient(black 15%, transparent 16%) 8px 8px,
radial-gradient(rgba(255,255,255,.1) 15%, transparent 20%) 0 1px,
radial-gradient(rgba(255,255,255,.1) 15%, transparent 20%) 8px 9px`,
        'background-color': '#282828',
        'background-size': '16px 16px'
    }
}, {
    label: 'Little_Squares',
    value: 'Little_Squares',
    style: {
        'background-image': `linear-gradient(-90deg, rgba(255, 255, 255, 1) 50%, rgba(255, 255, 255, 0) 50%, rgba(255, 255, 255, 0) 100%), linear-gradient(0, rgba(255, 255, 255, 1) 50%, rgba(255, 255, 255, 0) 50%, rgba(255, 255, 255, 0))`,
        'background-size': '20px 20px',
        'background-color': '#609'
    }
}];

// 默认展示的选择器颜色列表
export const swatchesColors = ['#232324', '#2a2a2b', '#313132', '#373739', '#757575', '#e0e0e0', '#eeeeee', '#fafafa'];
