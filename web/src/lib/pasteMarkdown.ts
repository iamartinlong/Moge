const BLOCK_TAGS = new Set(['P', 'DIV', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'MAIN', 'ASIDE'])

function escapeText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/([*_`[\]])/g, '\\$1')
}

function safeUrl(url: string, allowMail = false): string {
  const value = url.trim()
  if (!value) return ''
  try {
    const parsed = new URL(value)
    if (parsed.username || parsed.password) return ''
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return value
    if (allowMail && parsed.protocol === 'mailto:') return value
  } catch {
    return ''
  }
  return ''
}

function inlineMarkdown(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return escapeText((node.textContent || '').replace(/\s+/g, ' '))
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return ''
  const el = node as HTMLElement
  const tag = el.tagName
  const children = Array.from(el.childNodes).map(inlineMarkdown).join('')
  switch (tag) {
    case 'BR':
      return '  \n'
    case 'STRONG':
    case 'B':
      return children.trim() ? `**${children.trim()}**` : ''
    case 'EM':
    case 'I':
      return children.trim() ? `*${children.trim()}*` : ''
    case 'DEL':
    case 'S':
    case 'STRIKE':
      return children.trim() ? `~~${children.trim()}~~` : ''
    case 'U':
      return children.trim() ? `<u>${children}</u>` : ''
    case 'CODE': {
      const text = el.textContent || ''
      const ticks = text.includes('`') ? '``' : '`'
      return `${ticks}${text}${ticks}`
    }
    case 'A': {
      const href = safeUrl(el.getAttribute('href') || '', true)
      const label = children.trim() || escapeText(el.textContent || '')
      return href ? `[${label}](${href})` : label
    }
    case 'IMG': {
      const src = safeUrl(el.getAttribute('src') || '')
      if (!src) return ''
      const alt = (el.getAttribute('alt') || '').replace(/[\\[\]\n]/g, ' ').trim()
      return `![${alt}](${src})`
    }
    default:
      return children
  }
}

function listMarkdown(el: HTMLElement, ordered: boolean): string {
  const items = Array.from(el.children).filter((child) => child.tagName === 'LI')
  const lines = items.map((li, index) => {
    const clone = li.cloneNode(true) as HTMLElement
    const nested = Array.from(clone.children).filter(
      (child) => child.tagName === 'UL' || child.tagName === 'OL'
    )
    nested.forEach((child) => child.remove())
    const content = Array.from(clone.childNodes)
      .map((child) => blockNode(child, 0))
      .join('')
      .trim()
      .replace(/\n+/g, '\n  ')
    const prefix = ordered ? `${index + 1}. ` : '- '
    const nestedText = nested
      .map((child) => listMarkdown(child as HTMLElement, child.tagName === 'OL'))
      .join('\n')
    return `${prefix}${content}${nestedText ? `\n${nestedText}` : ''}`
  })
  return lines.join('\n')
}

function tableMarkdown(el: HTMLElement): string {
  const rows = Array.from(el.querySelectorAll('tr')).map((row) =>
    Array.from(row.children)
      .filter((cell) => cell.tagName === 'TH' || cell.tagName === 'TD')
      .map((cell) => inlineMarkdown(cell).trim().replace(/\|/g, '\\|').replace(/\n+/g, ' '))
  )
  if (!rows.length) return ''
  const cols = Math.max(...rows.map((row) => row.length))
  const line = (row: string[]) =>
    `| ${Array.from({ length: cols }, (_, index) => row[index] || '').join(' | ')} |`
  const header = line(rows[0])
  const separator = line(Array(cols).fill('---'))
  return [header, separator, ...rows.slice(1).map(line)].join('\n')
}

function blockNode(node: Node, listDepth: number): string {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = (node.textContent || '').replace(/\s+/g, ' ').trim()
    return text ? escapeText(text) : ''
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return ''
  const el = node as HTMLElement
  const tag = el.tagName
  if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'IFRAME') return ''
  if (/^H[1-6]$/.test(tag)) {
    const text = inlineMarkdown(el).trim().replace(/\n+/g, ' ')
    return text ? `${'#'.repeat(Number(tag[1]))} ${text}` : ''
  }
  if (tag === 'HR') return '---'
  if (tag === 'PRE') {
    const code = el.querySelector('code')
    const text = (code?.textContent ?? el.textContent ?? '').replace(/\n$/, '')
    const lang = /language-([\w+-]+)/.exec(code?.className || '')?.[1] || ''
    return `\`\`\`${lang}\n${text}\n\`\`\``
  }
  if (tag === 'BLOCKQUOTE') {
    const inner = Array.from(el.childNodes)
      .map((child) => blockNode(child, listDepth))
      .filter(Boolean)
      .join('\n\n')
    return inner
      .split('\n')
      .map((line) => `> ${line}`)
      .join('\n')
  }
  if (tag === 'UL' || tag === 'OL') {
    return listMarkdown(el, tag === 'OL')
  }
  if (tag === 'TABLE') {
    return tableMarkdown(el)
  }
  if (tag === 'IMG' || tag === 'A') {
    return inlineMarkdown(el)
  }
  if (BLOCK_TAGS.has(tag)) {
    const inner = Array.from(el.childNodes)
      .map((child) => blockNode(child, listDepth))
      .filter(Boolean)
      .join('\n\n')
    if (inner.trim()) return inner
    return inlineMarkdown(el).trim()
  }
  return inlineMarkdown(el)
}

export function htmlToMarkdown(html: string): string {
  if (typeof DOMParser === 'undefined' || !html.trim()) return ''
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const blocks = Array.from(doc.body.childNodes)
    .map((node) => blockNode(node, 0))
    .filter(Boolean)
  return blocks
    .join('\n\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function looksLikeMarkdown(text: string): boolean {
  return (
    /^\s{0,3}#{1,6}[ \u00a0\u3000]/m.test(text) ||
    /^\s*```/m.test(text) ||
    /!?\[[^\]\n]+\]\([^\n]+\)/.test(text) ||
    /\*\*[^*\n]+\*\*/.test(text) ||
    /(?:^|\n)\s*\|[^\n]+\|\s*\n\s*\|?\s*:?-{3}/.test(text)
  )
}

export function choosePaste(plain: string, html: string): { text: string; converted: boolean } {
  const normalizedPlain = plain.replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '')
  if (normalizedPlain.trim() && looksLikeMarkdown(normalizedPlain)) {
    return { text: normalizedPlain, converted: false }
  }
  if (!html.trim()) {
    return { text: normalizedPlain, converted: false }
  }
  try {
    const converted = htmlToMarkdown(html)
    if (converted.trim()) return { text: converted, converted: true }
  } catch {
    /* 解析失败时回退纯文本 */
  }
  return { text: normalizedPlain, converted: false }
}
