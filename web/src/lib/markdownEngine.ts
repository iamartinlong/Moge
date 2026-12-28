import { marked } from 'marked'
import DOMPurify from 'dompurify'
import { initRenderer } from '@/utils/markdown/renderer'
import { css2json, customCssWithTemplate, customizeTheme } from '@/utils/markdown'
import { themeMap } from '@/settings/markdown/theme'
import DEFAULT_CSS_CONTENT from '@/assets/example/themes/default/theme-css.txt?raw'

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

let renderer: ReturnType<typeof initRenderer> | null = null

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
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'textarea', 'select', 'option', 'link', 'meta', 'base'],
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

export function applyMarkdownOptions(opts: MarkdownStyleOptions) {
  const fontSizeNumber = Number.parseFloat(opts.fontSize) || 15
  const theme = customCssWithTemplate(
    css2json(opts.css || DEFAULT_CSS_CONTENT),
    opts.primaryColor,
    customizeTheme(themeMap[opts.theme] || themeMap.default, {
      fontSize: fontSizeNumber,
      color: opts.primaryColor,
    })
  )
  const options = {
    theme,
    fonts: opts.fontFamily,
    size: opts.fontSize,
    isUseIndent: opts.isUseIndent,
    legend: opts.legend,
    citeStatus: opts.citeStatus,
  }
  if (!renderer) {
    renderer = initRenderer(options)
    renderer.setOptions(options)
  } else {
    renderer.setOptions(options)
  }
  return renderer
}

export function renderMarkdown(md: string, opts: MarkdownStyleOptions) {
  const r = applyMarkdownOptions(opts)
  let html = marked.parse(md) as string
  // 去掉首行多余的上边距，与旧版行为保持一致
  html = html.replace(/(style=".*?)"/, '$1;margin-top: 0"')
  html += r.buildFootnotes()
  html += r.buildAddition()
  return sanitizeRenderedHtml(html)
}
