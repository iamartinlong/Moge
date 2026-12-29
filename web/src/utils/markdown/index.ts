import type { Block, ExtendedProperties, Inline, Theme } from '@/types/markdown';
import { prefix } from '@/settings/markdown';
import type { PropertiesHyphen } from 'csstype';
import juice from 'juice';
import { marked } from 'marked';


export function parseMarkdown(text: string) {
    return marked.parse(text);
}

export function addPrefix(str: string) {
    return `${prefix}__${str}`
}

/**
 * 将 CSS 字符串转换为 JSON 对象
 *
 * @param {string} css - CSS 字符串
 * @returns {object} - JSON 格式的 CSS
 */
export function css2json(css: string): Partial<Record<Block | Inline, PropertiesHyphen>> {
    // 去除所有 CSS 注释
    css = css.replace(/\/\*[\s\S]*?\*\//g, ``)

    const json: Partial<Record<Block | Inline, PropertiesHyphen>> = {}

    // 辅助函数：将声明数组转换为对象
    const toObject = (array: any[]) =>
        array.reduce<{ [k: string]: string }>((obj, item) => {
            const [property, value] = item.split(`:`).map((part: string) => part.trim())
            if (property)
                obj[property] = value
            return obj
        }, {})

    while (css.includes(`{`) && css.includes(`}`)) {
        const lbracket = css.indexOf(`{`)
        const rbracket = css.indexOf(`}`)

        // 获取声明块并转换为对象
        const declarations = css.substring(lbracket + 1, rbracket)
            .split(`;`)
            .map(e => e.trim())
            .filter(Boolean)

        // 获取选择器并去除空格
        const selectors = css.substring(0, lbracket)
            .split(`,`)
            .map(selector => selector.trim()) as (Block | Inline)[]

        const declarationObj = toObject(declarations)

        // 将声明对象关联到相应的选择器
        selectors.forEach((selector) => {
            json[selector] = { ...(json[selector] || {}), ...declarationObj }
        })

        // 处理下一个声明块
        css = css.slice(rbracket + 1).trim()
    }

    return json
}


/**
 * 将样式对象转换为 CSS 字符串
 * @param {ExtendedProperties} style - 样式对象
 * @returns {string} - CSS 字符串
 */
export function getStyleString(style: ExtendedProperties) {
    return Object.entries(style ?? {}).map(([key, value]) => `${key}: ${value}`).join(`; `)
}


export function customizeTheme(theme: Theme, options: {
    fontSize?: number
    color?: string
}) {
    const newTheme = JSON.parse(JSON.stringify(theme))
    const { fontSize, color } = options
    if (fontSize) {
        for (let i = 1; i <= 6; i++) {
            const v = newTheme.block[`h${i}`][`font-size`]
            newTheme.block[`h${i}`][`font-size`] = `${fontSize * Number.parseFloat(v)}px`
        }
    }
    if (color) {
        newTheme.base[`--md-primary-color`] = color
    }
    return newTheme as Theme
}

export function customCssWithTemplate(jsonString: Partial<Record<Block | Inline, PropertiesHyphen>>, color: string, theme: Theme) {
    const newTheme = customizeTheme(theme, { color })

    const mergeProperties = <T extends Block | Inline = Block>(target: Record<T, PropertiesHyphen>, source: Partial<Record<Block | Inline | string, PropertiesHyphen>>, keys: T[]) => {
        keys.forEach((key) => {
            if (source[key]) {
                target[key] = Object.assign(target[key] || {}, source[key])
            }
        })
    }

    const blockKeys: Block[] = [
        `h1`,
        `h2`,
        `h3`,
        `h4`,
        `h5`,
        `h6`,
        `code`,
        `code_pre`,
        `p`,
        `hr`,
        `blockquote`,
        `blockquote_note`,
        `blockquote_tip`,
        `blockquote_important`,
        `blockquote_warning`,
        `blockquote_caution`,
        `blockquote_p`,
        `blockquote_p_note`,
        `blockquote_p_tip`,
        `blockquote_p_important`,
        `blockquote_p_warning`,
        `blockquote_p_caution`,
        `blockquote_title`,
        `blockquote_title_note`,
        `blockquote_title_tip`,
        `blockquote_title_important`,
        `blockquote_title_warning`,
        `blockquote_title_caution`,
        `image`,
        `ul`,
        `ol`,
    ]
    const inlineKeys: Inline[] = [`strong`, `codespan`, `link`, `wx_link`, `listitem`]

    mergeProperties(newTheme.block, jsonString, blockKeys)
    mergeProperties(newTheme.inline, jsonString, inlineKeys)
    return newTheme
}


export function mergeCss(html: string) {
    return juice(html, {
        inlinePseudoElements: true,
        preserveImportant: true,
    })
}

/**
 * 把渲染区 HTML 转成公众号后台可直接粘贴的形态：样式全部内联，并替换掉微信不支持的写法。
 * 复制与导出共用这一份，避免两个出口产出的 HTML 不一致。
 */
export function toWeChatHtml(html: string, primaryColor: string) {
    const tempDiv = document.createElement(`div`)
    tempDiv.innerHTML = mergeCss(html)

    // 公众号会把 li 里嵌套的列表拆散，需要提到 li 之后
    tempDiv.querySelectorAll(`li > ul, li > ol`).forEach((originalItem) => {
        originalItem.parentElement!.insertAdjacentElement(`afterend`, originalItem)
    })

    return tempDiv.innerHTML
        // 公众号不支持 position，转换为等价的 translateY
        .replace(/top:(.*?)em/g, `transform: translateY($1em)`)
        // 适配主题中的颜色变量
        .replaceAll(`var(--el-text-color-regular)`, `#3f3f3f`)
        .replaceAll(`var(--blockquote-background)`, `#f7f7f7`)
        .replaceAll(`var(--md-primary-color)`, primaryColor)
        .replaceAll(/--md-primary-color:.+?;/g, ``)
        .replace(/<span class="nodeLabel"([^>]*)><p[^>]*>(.*?)<\/p><\/span>/g, `<span class="nodeLabel"$1>$2</span>`)
}

/**
 * 复制与导出共用的完整后处理链，就地改写 root 里的 DOM 并返回结果：
 * 图片宽高内联 → toWeChatHtml → 补一个零高度的空段（纯 SVG 内容 execCommand 会复制不到）
 * → Mermaid 的 .nodeLabel 外层补 xmlns。
 * 两个出口必须走这一份，否则「导出件」与「粘贴进后台的样子」会慢慢分叉。
 */
export function solveForWeChat(root: HTMLElement, primaryColor: string) {
    const images = root.getElementsByTagName(`img`)
    for (let i = 0; i < images.length; i++) {
        const image = images[i]
        const width = image.getAttribute(`width`)
        const height = image.getAttribute(`height`)
        if (width) {
            image.removeAttribute(`width`)
            image.style.width = /^\d+$/.test(width) ? `${width}px` : width
        }
        if (height) {
            image.removeAttribute(`height`)
            image.style.height = /^\d+$/.test(height) ? `${height}px` : height
        }
    }

    root.innerHTML = toWeChatHtml(root.innerHTML, primaryColor)

    // 参考 doocs/md 的公众号结构修正：
    // 1. display: table 的标题在部分手机宽度下会撑出容器
    root.querySelectorAll<HTMLElement>(`h1, h2`).forEach((heading) => {
        const display = heading.style.display
        if (display !== `table` && display !== `inline-table`) return
        heading.style.display = `block`
        heading.style.width = `fit-content`
        heading.style.maxWidth = `100%`
        heading.style.boxSizing = `border-box`
        heading.style.marginLeft = `auto`
        heading.style.marginRight = `auto`
        heading.style.whiteSpace = `normal`
        heading.style.wordBreak = `break-word`
    })
    // 2. 表格与代码块允许横向滚动，声明 data-ignore-width 避免被公众号结构检查误报
    root.querySelectorAll<HTMLElement>(`table`).forEach((table) => {
        table.setAttribute(`data-ignore-width`, ``)
        const wrapper = table.parentElement
        if (wrapper?.tagName === `SECTION`) wrapper.setAttribute(`data-ignore-width`, ``)
    })
    root.querySelectorAll<HTMLElement>(`pre`).forEach((pre) => {
        pre.setAttribute(`data-ignore-width`, ``)
        if (pre.style.width.trim() === `100%`) pre.style.width = `auto`
        const overflowX = pre.style.overflowX || pre.style.overflow
        if (overflowX !== `auto` && overflowX !== `scroll`) pre.style.overflowX = `auto`
    })

    const spacer = document.createElement(`p`)
    spacer.style.fontSize = `0`
    spacer.style.lineHeight = `0`
    spacer.style.margin = `0`
    spacer.innerHTML = `&nbsp;`
    root.insertBefore(spacer, root.firstChild)

    root.querySelectorAll(`.nodeLabel`).forEach((node) => {
        const parent = node.parentElement!
        const xmlns = parent.getAttribute(`xmlns`)!
        const style = parent.getAttribute(`style`)!
        if (!xmlns && !style) return
        const section = document.createElement(`section`)
        if (xmlns) section.setAttribute(`xmlns`, xmlns)
        if (style) section.setAttribute(`style`, style)
        section.innerHTML = parent.innerHTML

        const grand = parent.parentElement!
        grand.innerHTML = ``
        grand.appendChild(section)
    })

    // 微信公众号编辑器会通过 blockquote::before 给引用块叠加一条默认灰色左边框，
    // 与主题自带的左边框形成“双竖线”。复制/导出前把 blockquote 换成携带相同
    // 内联样式的 section，绕开微信的默认引用样式（参考 doocs/md 的做法）。
    root.querySelectorAll(`blockquote`).forEach((quote) => {
        const section = document.createElement(`section`)
        for (const attr of Array.from(quote.attributes)) {
            section.setAttribute(attr.name, attr.value)
        }
        section.append(...Array.from(quote.childNodes))
        quote.replaceWith(section)
    })

    return root.innerHTML
}

/**
 * 格式化内容
 * @param {string} content - 要格式化的内容
 * @param {'markdown' | 'css'} [type] - 内容类型，决定使用的解析器，默认为'markdown'
 * @returns {Promise<string>} - 格式化后的内容
 */
export async function formatDoc(content: string, type: `markdown` | `css` = `markdown`) {
    const [{ format }, markdownPlugin, babelPlugin, estreePlugin, cssPlugin] = await Promise.all([
        import('prettier/standalone'),
        import('prettier/plugins/markdown'),
        import('prettier/plugins/babel'),
        import('prettier/plugins/estree'),
        import('prettier/plugins/postcss'),
    ])
    const parser = type === `css` ? `css` : `markdown`
    const plugins = parser === `markdown`
        ? [markdownPlugin, babelPlugin, estreePlugin]
        : [cssPlugin]
    return await format(content, { parser, plugins })
}

/**
 * 根据数据生成 Markdown 表格
 *
 * @param {object} options - 选项
 * @param {object} options.data - 表格数据
 * @param {number} options.rows - 行数
 * @param {number} options.cols - 列数
 * @returns {string} 生成的 Markdown 表格
 */
export function createTable({ data, rows, cols }: { data: { [k: string]: string }, rows: number, cols: number }) {
    let table = ``
    for (let i = 0; i < rows + 2; ++i) {
        table += `| `
        const currRow = []
        for (let j = 0; j < cols; ++j) {
            const rowIdx = i > 1 ? i - 1 : i
            currRow.push(i === 1 ? `---` : data[`k_${rowIdx}_${j}`] || `     `)
        }
        table += currRow.join(` | `)
        table += ` |\n`
    }

    return table
}
