import { Marked } from 'marked'
import DOMPurify from 'dompurify'
import { createRenderer } from '@/utils/markdown/renderer'
import markedAlert from '@/utils/markdown/MDAlert'
import { MDKatex } from '@/utils/markdown/MDKatex'
import { css2json, customCssWithTemplate, customizeTheme } from '@/utils/markdown'
import { themeMap } from '@/settings/markdown/theme'
import DEFAULT_CSS_CONTENT from '@/assets/example/themes/default/theme-css.txt?raw'
import type { IOpts } from '@/types/markdown'

export interface MarkdownStyleOptions {
  theme: keyof typeof themeMap
  primaryColor: string
  fontSize: string
  fontFamily: string
  isUseIndent: boolean
  legend: string
  citeStatus: boolean
  css?: string
}

const cssJsonCache = new Map<string, ReturnType<typeof css2json>>()

function parseCss(css: string) {
  const cached = cssJsonCache.get(css)
  if (cached) return cached
  const parsed = css2json(css)
  if (cssJsonCache.size >= 20) cssJsonCache.clear()
  cssJsonCache.set(css, parsed)
  return parsed
}

function cleanCssText(css: string) {
  return css
    .replace(/@import[^;]*;?/gi, '')
    .replace(/expression\s*\(/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/behavior\s*:/gi, '')
    .replace(/-moz-binding\s*:/gi, '')
}

// 文章正文可能来自 MCP / 导入备份，渲染到 preview 前必须净化，防止存储型 XSS。
function sanitizeRenderedHtml(html: string) {
  const cleaned = DOMPurify.sanitize(html, {
    ADD_TAGS: ['style'],
    ADD_ATTR: ['target'],
    FORBID_TAGS: [
      'script',
      'iframe',
      'object',
      'embed',
      'form',
      'input',
      'button',
      'textarea',
      'select',
      'option',
      'link',
      'meta',
      'base',
    ],
    FORBID_ATTR: ['srcdoc', 'formaction'],
  }) as string
  if (typeof document === 'undefined') return cleaned
  const tpl = document.createElement('template')
  tpl.innerHTML = cleaned
  tpl.content.querySelectorAll('style').forEach((el) => {
    el.textContent = cleanCssText(el.textContent || '')
  })
  tpl.content.querySelectorAll('[style]').forEach((el) => {
    el.setAttribute('style', cleanCssText(el.getAttribute('style') || ''))
  })
  tpl.content.querySelectorAll('a[target]').forEach((a) => {
    if ((a.getAttribute('target') || '').toLowerCase() !== '_self') {
      a.setAttribute('rel', 'noopener noreferrer')
    }
  })
  return tpl.innerHTML
}

function resolveRenderOptions(opts: MarkdownStyleOptions): IOpts {
  const fontSizeNumber = Number.parseFloat(opts.fontSize) || 15
  const theme = customCssWithTemplate(
    parseCss(opts.css || DEFAULT_CSS_CONTENT),
    opts.primaryColor,
    customizeTheme(themeMap[opts.theme] || themeMap.default, {
      fontSize: fontSizeNumber,
      color: opts.primaryColor,
    })
  )
  return {
    theme,
    fonts: opts.fontFamily,
    size: opts.fontSize,
    isUseIndent: opts.isUseIndent,
    legend: opts.legend,
    citeStatus: opts.citeStatus,
  }
}

export function renderMarkdown(md: string, opts: MarkdownStyleOptions) {
  const renderOptions = resolveRenderOptions(opts)
  // 每次渲染使用独立的 Marked 实例：主题、扩展与脚注状态互不影响，
  // 避免全局 marked.use 反复叠加扩展和模板预览污染编辑器渲染。
  const marked = new Marked()
  const parseMarkdown = (text: string) => marked.parse(text) as string
  const { renderer, styleMapping, buildFootnotes, buildAddition } = createRenderer(
    renderOptions,
    parseMarkdown
  )
  marked.use(MDKatex({ nonStandard: true }))
  marked.use(markedAlert({ styles: styleMapping }))
  marked.use({ renderer })

  let html = marked.parse(md) as string
  // 去掉首行多余的上边距，与旧版行为保持一致
  html = html.replace(/(style=".*?)"/, '$1;margin-top: 0"')
  html += buildFootnotes()
  html += buildAddition()
  return sanitizeRenderedHtml(html)
}
