import type { MermaidThemeOptions } from './mermaidTheme'

const MAX_ENTRIES = 30
const cache = new Map<string, string>()

export function buildMermaidPreviewCacheKey(source: string, options: MermaidThemeOptions): string {
  return [
    source,
    options.theme || '',
    options.primaryColor || '',
    options.fontFamily || '',
    options.fontSize || '',
  ].join('\u0000')
}

export function getMermaidPreviewCache(key: string): string | undefined {
  const value = cache.get(key)
  if (value === undefined) return undefined
  cache.delete(key)
  cache.set(key, value)
  return value
}

export function setMermaidPreviewCache(key: string, html: string): void {
  if (cache.has(key)) cache.delete(key)
  cache.set(key, html)
  while (cache.size > MAX_ENTRIES) {
    const oldest = cache.keys().next().value
    if (oldest === undefined) break
    cache.delete(oldest)
  }
}

export function clearMermaidPreviewCache(): void {
  cache.clear()
}
