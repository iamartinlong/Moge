function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function mixWithWhite(hex: string, ratio: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return '#dfe8e4'
  const parts = [1, 3, 5].map((index) =>
    Math.round(Number.parseInt(hex.slice(index, index + 2), 16) * ratio + 255 * (1 - ratio))
      .toString(16)
      .padStart(2, '0')
  )
  return `#${parts.join('')}`
}

/**
 * 文末作者介绍：只使用内联样式，避免公众号清洗 class / 嵌套块级结构导致多余空段。
 */
export function buildAuthorIntroHtml(text: string, primaryColor = '#0f766e'): string {
  const lines = String(text)
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[\s\u200B\uFEFF]+$/g, ''))
  while (lines.length && !lines[0].trim()) lines.shift()
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop()
  if (!lines.length) return ''

  const border = mixWithWhite(primaryColor, 0.2)
  const body = lines
    .map((line) => {
      const lead = /^[ \t\u3000]*/.exec(line)?.[0] || ''
      const indent = lead.replace(/\t/g, '    ').replace(/[ \u3000]/g, '&nbsp;')
      return indent + escapeHtml(line.slice(lead.length))
    })
    .join('<br>')

  return (
    `<section style="margin:30px 0 0;padding:18px 0 0;border-top:1px solid ${border};` +
    `font-size:13px;line-height:1.9;color:#7c8a86;text-align:left;">${body}</section>`
  )
}
