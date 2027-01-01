export type SectionRow = {
  parts: string[]
  accent: boolean
}

export type ParsedSection = {
  title: string
  columns: number
  rows: SectionRow[]
}

export function parseSection(text: string): ParsedSection {
  let title = ''
  let columns = 2
  const rows: SectionRow[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const titleMatch = /^title\s*[:：]\s*(.+)$/i.exec(line)
    if (titleMatch) {
      title = titleMatch[1].trim()
      continue
    }
    const columnsMatch = /^columns\s*[:：]\s*(\d)$/i.exec(line)
    if (columnsMatch) {
      columns = Math.min(3, Math.max(2, Number(columnsMatch[1])))
      continue
    }
    if (!line.includes('|')) {
      rows.push({ parts: [line], accent: false })
      continue
    }
    const parts = line.split('|').map((part) => part.trim())
    let accent = false
    const last = parts[parts.length - 1] || ''
    if (/^(accent|default|强调|默认|主色)$/i.test(last)) {
      accent = /accent|强调|主色/i.test(last)
      parts.pop()
    }
    rows.push({ parts, accent })
  }
  return { title, columns, rows }
}

export function escapeText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
