export type ComponentPanelScope = 'all' | 'favorites' | 'recent'

export type ComponentPanelPrefs = {
  version: 1
  favorites: string[]
  recent: string[]
  scope: ComponentPanelScope
  collapsed: Record<string, boolean>
}

export const COMPONENT_PANEL_STORAGE_KEY = 'moge-editor-component-panel-v1'
export const COMPONENT_PANEL_RECENT_LIMIT = 12

export function defaultComponentPanelPrefs(): ComponentPanelPrefs {
  return {
    version: 1,
    favorites: [],
    recent: [],
    scope: 'all',
    collapsed: {},
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function normalizeKeyList(value: unknown, isKnownKey: (key: string) => boolean): string[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const result: string[] = []
  for (const item of value) {
    if (typeof item !== 'string') continue
    if (!isKnownKey(item) || seen.has(item)) continue
    seen.add(item)
    result.push(item)
  }
  return result
}

export function normalizeComponentPanelPrefs(
  raw: unknown,
  isKnownKey: (key: string) => boolean,
  isKnownCategory: (key: string) => boolean
): ComponentPanelPrefs {
  const base = defaultComponentPanelPrefs()
  if (!isRecord(raw)) return base

  const scope: ComponentPanelScope =
    raw.scope === 'all' || raw.scope === 'favorites' || raw.scope === 'recent'
      ? raw.scope
      : base.scope

  const collapsed: Record<string, boolean> = {}
  if (isRecord(raw.collapsed)) {
    for (const [key, value] of Object.entries(raw.collapsed)) {
      if (isKnownCategory(key) && typeof value === 'boolean') {
        collapsed[key] = value
      }
    }
  }

  return {
    version: 1,
    favorites: normalizeKeyList(raw.favorites, isKnownKey),
    recent: normalizeKeyList(raw.recent, isKnownKey).slice(0, COMPONENT_PANEL_RECENT_LIMIT),
    scope,
    collapsed,
  }
}

export function parseComponentPanelPrefs(
  raw: string | null,
  isKnownKey: (key: string) => boolean,
  isKnownCategory: (key: string) => boolean
): ComponentPanelPrefs {
  if (!raw) return defaultComponentPanelPrefs()
  try {
    return normalizeComponentPanelPrefs(JSON.parse(raw), isKnownKey, isKnownCategory)
  } catch {
    return defaultComponentPanelPrefs()
  }
}

export function serializeComponentPanelPrefs(prefs: ComponentPanelPrefs): string {
  return JSON.stringify(prefs)
}

export function toggleFavorite(favorites: string[], key: string): string[] {
  if (favorites.includes(key)) {
    return favorites.filter((item) => item !== key)
  }
  return [key, ...favorites]
}

export function recordRecent(
  recent: string[],
  key: string,
  limit = COMPONENT_PANEL_RECENT_LIMIT
): string[] {
  const next = [key, ...recent.filter((item) => item !== key)]
  return next.slice(0, Math.max(0, limit))
}

export function toggleCollapsed(
  collapsed: Record<string, boolean>,
  categoryKey: string
): Record<string, boolean> {
  return { ...collapsed, [categoryKey]: !collapsed[categoryKey] }
}

export function setAllCollapsed(
  collapsed: Record<string, boolean>,
  categoryKeys: string[],
  value: boolean
): Record<string, boolean> {
  const next = { ...collapsed }
  for (const key of categoryKeys) {
    next[key] = value
  }
  return next
}
