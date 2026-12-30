import type { ExtendedProperties } from '@/types/markdown'

export function field(lines: string[], index: number): string {
  return (lines[index] ?? '').trim()
}

export function restFromLine(lines: string[], start: number): string {
  return lines.slice(start).join('\n')
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function mergeStyles(
  baseStyle: ExtendedProperties,
  ...styles: Array<Record<string, string> | undefined>
): ExtendedProperties {
  const merged: Record<string, string> = {}
  const apply = (source?: object) => {
    if (!source) return
    for (const [key, value] of Object.entries(source)) {
      if (value !== undefined) merged[key] = String(value)
    }
  }
  apply(baseStyle)
  for (const style of styles) apply(style)
  return merged as ExtendedProperties
}
