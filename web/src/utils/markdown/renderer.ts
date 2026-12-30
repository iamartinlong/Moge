import type { ExtendedProperties, IOpts, ThemeStyles } from '@/types/markdown'
import type { PropertiesHyphen } from 'csstype'
import type { Renderer, RendererObject, Tokens } from 'marked'
import { cloneDeep, toMerged } from 'es-toolkit'
import hljs from 'highlight.js'
import { findFenceComponent } from '@/packages/registry'
import { escapeHtml, mergeStyles } from '@/packages/helpers'
import type { FenceRenderContext } from '@/packages/index.d'
import { getStyleString } from '.'

function buildTheme({ theme: _theme, fonts, size, isUseIndent }: IOpts): ThemeStyles {
    const theme = cloneDeep(_theme)
    const base = toMerged(theme.base, {
        'font-family': fonts,
        'font-size': size,
    })

    if (isUseIndent) {
        theme.block.p = {
            'text-indent': `2em`,
            ...theme.block.p,
        }
    }

    const mergeStyles = (styles: Record<string, PropertiesHyphen>): Record<string, ExtendedProperties> =>
        Object.fromEntries(
            Object.entries(styles).map(([ele, style]) => [ele, toMerged(base, style)]),
        )
    return {
        ...mergeStyles(theme.inline),
        ...mergeStyles(theme.block),
    } as ThemeStyles
}

function buildAddition(): string {
    return `
    <style>
      .preview-wrapper pre::before {
        position: absolute;
        top: 0;
        right: 0;
        color: #ccc;
        text-align: center;
        font-size: 0.8em;
        padding: 5px 10px 0;
        line-height: 15px;
        height: 15px;
        font-weight: 600;
      }
    </style>
  `
}

function getStyles(styleMapping: ThemeStyles, tokenName: string, addition: string = ``): string {
    const dict = styleMapping[tokenName as keyof ThemeStyles]
    if (!dict) {
        return ``
    }
    const styles = getStyleString(dict)
    return `style="${styles}${addition}"`
}

function buildFootnoteArray(footnotes: [number, string, string][]): string {
    return footnotes
        .map(([index, title, link]) =>
            link === title
                ? `<code style="font-size: 90%; opacity: 0.6;">[${index}]</code>: <i style="word-break: break-all">${title}</i><br/>`
                : `<code style="font-size: 90%; opacity: 0.6;">[${index}]</code> ${title}: <i style="word-break: break-all">${link}</i><br/>`,
        )
        .join(`\n`)
}

function transform(legend: string, text: string | null, title: string | null): string {
    const options = legend.split(`-`)
    for (const option of options) {
        if (option === `alt` && text) {
            return text
        }
        if (option === `title` && title) {
            return title
        }
    }
    return ``
}

const macCodeSvg = `
  <svg xmlns="http://www.w3.org/2000/svg" version="1.1" x="0px" y="0px" width="45px" height="13px" viewBox="0 0 450 130">
    <ellipse cx="50" cy="65" rx="50" ry="52" stroke="rgb(220,60,54)" stroke-width="2" fill="rgb(237,108,96)" />
    <ellipse cx="225" cy="65" rx="50" ry="52" stroke="rgb(218,151,33)" stroke-width="2" fill="rgb(247,193,81)" />
    <ellipse cx="400" cy="65" rx="50" ry="52" stroke="rgb(27,161,37)" stroke-width="2" fill="rgb(100,200,86)" />
  </svg>
`.trim()

export type RendererBundle = {
    renderer: RendererObject
    styleMapping: ThemeStyles
    buildFootnotes: () => string
    buildAddition: () => string
}

/**
 * 每次渲染创建一个独立的渲染器实例，脚注、列表序号与主题样式都只属于本次渲染，
 * 避免跨预览/跨界面共享可变状态。
 */
export function createRenderer(
    opts: IOpts,
    parseMarkdown: (markdown: string) => string,
): RendererBundle {
    const footnotes: [number, string, string][] = []
    let footnoteIndex: number = 0
    const styleMapping: ThemeStyles = buildTheme(opts)
    let listIndex: number = 0
    let isOrdered: boolean = false

    function styles(tag: string, addition: string = ``): string {
        return getStyles(styleMapping, tag, addition)
    }

    function styledContent(styleLabel: string, content: string, tagName?: string): string {
        const tag = tagName ?? styleLabel
        return `<${tag} ${styles(styleLabel)}>${content}</${tag}>`
    }

    function addFootnote(title: string, link: string): number {
        footnotes.push([++footnoteIndex, title, link])
        return footnoteIndex
    }

    function buildFootnotes(): string {
        if (!footnotes.length) {
            return ``
        }

        return (
            styledContent(`h4`, `引用链接`)
            + styledContent(`footnotes`, buildFootnoteArray(footnotes), `p`)
        )
    }

    function renderComponent(componentKey: string, text: string): string | null {
        const component = findFenceComponent(componentKey)
        if (!component) return null
        const baseStyle = styleMapping.base ?? {}
        const ctx: FenceRenderContext = {
            key: component.key,
            text,
            baseStyle,
            style: (...names: string[]) => {
                const merged: Record<string, string> = {}
                for (const name of names) {
                    Object.assign(merged, component.styles[name])
                }
                return getStyleString(mergeStyles(baseStyle, merged))
            },
            parseMarkdown,
        }
        try {
            const html = component.render(ctx)
            if (typeof html !== 'string' || html.trim() === '') {
                console.error(`组件 ${component.key} 未返回有效 HTML，已回退为代码块`)
                return null
            }
            return html
        } catch (error) {
            console.error(`组件 ${component.key} 渲染失败，已回退为代码块`, error)
            return null
        }
    }

    const renderer: RendererObject = {
        heading({ tokens, depth }: Tokens.Heading) {
            const text = this.parser.parseInline(tokens)
            const tag = `h${depth}`
            return styledContent(tag, text)
        },

        paragraph({ tokens }: Tokens.Paragraph): string {
            const text = this.parser.parseInline(tokens)
            const isFigureImage = text.includes(`<figure`) && text.includes(`<img`)
            const isEmpty = text.trim() === ``
            if (isFigureImage || isEmpty) {
                return text
            }
            return styledContent(`p`, text)
        },

        blockquote({ tokens }: Tokens.Blockquote): string {
            let text = this.parser.parse(tokens)
            text = text.replace(/<p .*?>/g, `<p ${styles(`blockquote_p`)}>`)
            return styledContent(`blockquote`, text)
        },

        code({ text, lang = `` }: Tokens.Code): string {
            const fenceKey = (lang || ``).trim().split(/\s+/)[0] || ``
            // Mermaid 只输出带源码的占位节点，由预览/导出链路按当前主题统一渲染。
            if (fenceKey.startsWith(`mermaid`)) {
                return `<pre class="mermaid" data-component="mermaid" data-mermaid-pending="true">${escapeHtml(text)}</pre>`
            }
            // 已注册的围栏组件：精确匹配 Key，未注册的 Key 回退为普通代码块，避免静默丢失内容。
            const componentHtml = renderComponent(fenceKey, text)
            if (componentHtml !== null) {
                return componentHtml
            }

            // 默认：代码块
            const langText = fenceKey
            const language = hljs.getLanguage(langText) ? langText : `plaintext`
            let highlighted = hljs.highlight(text, { language }).value
            highlighted = highlighted
                .replace(/\r\n/g, `<br/>`)
                .replace(/\n/g, `<br/>`)
                .replace(/(>[^<]+)|(^[^<]+)/g, str => str.replace(/\s/g, `&nbsp;`))
            const span = `<span class="mac-sign" style="padding: 10px 14px 0;" hidden>${macCodeSvg}</span>`
            const code = `<code class="language-${lang}" ${styles(`code`)}>${highlighted}</code>`
            return `<pre class="hljs code__pre" ${styles(`code_pre`)}>${span}${code}</pre>`
        },

        codespan({ text }: Tokens.Codespan): string {
            return styledContent(`codespan`, text, `code`)
        },

        listitem(item: Tokens.ListItem): string {
            const prefix = isOrdered ? `${listIndex + 1}. ` : `• `
            const content = item.tokens.map(t => (this[t.type as keyof Renderer] as <T>(token: T) => string)(t)).join(``)
            return styledContent(`listitem`, `${prefix}${content}`, `li`)
        },

        list({ ordered, items, start = 1 }: Tokens.List): string {
            const listItems = []
            for (let i = 0; i < items.length; i++) {
                isOrdered = ordered
                listIndex = Number(start) + i - 1
                const item = items[i]
                listItems.push(this.listitem(item))
            }
            const label = ordered ? `ol` : `ul`
            return styledContent(label, listItems.join(``))
        },

        image({ href, title, text }: Tokens.Image): string {
            const subText = styledContent(`figcaption`, transform(opts.legend || ``, text, title))
            const figureStyles = styles(`figure`)
            const imgStyles = styles(`image`)
            return `<figure ${figureStyles}><img ${imgStyles} src="${href}" title="${title}" alt="${text}"/>${subText}</figure>`
        },

        link({ href, title, text, tokens }: Tokens.Link): string {
            const parsedText = this.parser.parseInline(tokens)
            if (href.startsWith(`https://mp.weixin.qq.com`)) {
                return `<a href="${href}" title="${title || text}" ${styles(`wx_link`)}>${parsedText}</a>`
            }
            if (href === text) {
                return parsedText
            }
            if (opts.citeStatus) {
                const ref = addFootnote(title || text, href)
                return `<span ${styles(`link`)}>${parsedText}<sup>[${ref}]</sup></span>`
            }
            return styledContent(`link`, parsedText, `span`)
        },

        strong({ tokens }: Tokens.Strong): string {
            return styledContent(`strong`, this.parser.parseInline(tokens))
        },

        em({ tokens }: Tokens.Em): string {
            return styledContent(`em`, this.parser.parseInline(tokens), `span`)
        },

        table({ header, rows }: Tokens.Table): string {
            const headerRow = header
                .map(cell => this.tablecell(cell))
                .join(``)
            const body = rows
                .map((row) => {
                    const rowContent = row
                        .map(cell => this.tablecell(cell))
                        .join(``)
                    return styledContent(`tr`, rowContent)
                })
                .join(``)
            return `
        <section style="max-width: 100%; overflow: auto">
          <table class="preview-table" ${styles(`table`)}>
            <thead ${styles(`thead`)}>${headerRow}</thead>
            <tbody>${body}</tbody>
          </table>
        </section>
      `
        },

        tablecell(token: Tokens.TableCell): string {
            const text = this.parser.parseInline(token.tokens)
            return styledContent(`td`, text)
        },

        hr(_: Tokens.Hr): string {
            return styledContent(`hr`, ``)
        },
    }

    return {
        renderer,
        styleMapping,
        buildFootnotes,
        buildAddition,
    }
}
