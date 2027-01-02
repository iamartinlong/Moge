import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  History,
  LayoutList,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react'
import { Input } from '@/components/ui/input'
import {
  componentCount,
  findComponent,
  packagesComponentList,
  packagesList,
  PANEL_CATEGORIES as CATEGORIES,
} from '@/packages/registry'
import type { ComponentConfig } from '@/packages/index.d'
import { useEditorStore } from '@/stores/editor'
import { cn } from '@/lib/utils'
import { ComponentPreview } from './ComponentPreview'
import {
  COMPONENT_PANEL_STORAGE_KEY,
  defaultComponentPanelPrefs,
  parseComponentPanelPrefs,
  recordRecent,
  serializeComponentPanelPrefs,
  setAllCollapsed,
  toggleCollapsed,
  toggleFavorite,
  type ComponentPanelPrefs,
  type ComponentPanelScope,
} from './componentPanelState'

const ACCENTS = ['#0f766e', '#e07a5f', '#d99a2b', '#4f7fa8', '#9a6b9e', '#5e8c61']
const ACCENT_BY_KEY = new Map(
  packagesComponentList.map((item, index) => [item.key, ACCENTS[index % ACCENTS.length]])
)
const CATEGORY_KEYS = CATEGORIES.map((category) => category.key as string)
const isKnownComponentKey = (key: string) => Boolean(findComponent(key))
const isKnownCategoryKey = (key: string) => CATEGORY_KEYS.includes(key)

const SCOPES: Array<{ key: ComponentPanelScope; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'favorites', label: '收藏' },
  { key: 'recent', label: '最近' },
]

function loadPrefs(): ComponentPanelPrefs {
  if (typeof localStorage === 'undefined') return defaultComponentPanelPrefs()
  try {
    return parseComponentPanelPrefs(
      localStorage.getItem(COMPONENT_PANEL_STORAGE_KEY),
      isKnownComponentKey,
      isKnownCategoryKey
    )
  } catch {
    return defaultComponentPanelPrefs()
  }
}

function searchableText(item: ComponentConfig): string {
  const keywords = Array.isArray(item.keywords) ? item.keywords.join(' ') : ''
  return `${item.title} ${item.categoryName} ${item.diagramType || ''} ${keywords} ${item.key}`.toLowerCase()
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  if (!query) return <>{text}</>
  const lower = text.toLowerCase()
  const q = query.toLowerCase()
  if (!lower.includes(q)) return <>{text}</>
  const parts: ReactNode[] = []
  let start = 0
  let index = lower.indexOf(q)
  while (index !== -1) {
    if (index > start) parts.push(text.slice(start, index))
    parts.push(
      <mark
        key={`${index}-${parts.length}`}
        className="rounded bg-primary/15 px-0.5 text-foreground"
      >
        {text.slice(index, index + q.length)}
      </mark>
    )
    start = index + q.length
    index = lower.indexOf(q, start)
  }
  if (start < text.length) parts.push(text.slice(start))
  return <>{parts}</>
}

function ComponentCard({
  item,
  favorite,
  query,
  onInsert,
  onToggleFavorite,
  onPreviewStart,
  onPreviewEnd,
}: {
  item: ComponentConfig
  favorite: boolean
  query: string
  onInsert: (item: ComponentConfig) => void
  onToggleFavorite: (key: string) => void
  onPreviewStart: (item: ComponentConfig, el: HTMLElement) => void
  onPreviewEnd: () => void
}) {
  return (
    <div className="group relative">
      <button
        type="button"
        onClick={() => onInsert(item)}
        onMouseEnter={(event) => onPreviewStart(item, event.currentTarget)}
        onMouseLeave={onPreviewEnd}
        onFocus={(event) => onPreviewStart(item, event.currentTarget)}
        onBlur={onPreviewEnd}
        title={`插入 ${item.title}`}
        className="moge-comp-card flex h-full min-h-[52px] w-full flex-col gap-1 rounded-lg border border-border/80 bg-background/70 p-2 text-left transition-all hover:-translate-y-px hover:border-primary/45 hover:bg-card hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 active:translate-y-0"
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <span
            className="size-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: ACCENT_BY_KEY.get(item.key) ?? ACCENTS[0] }}
          />
          <span className="truncate text-[11px] font-medium leading-4">
            <HighlightedText text={item.title} query={query} />
          </span>
        </span>
        <span className="truncate pl-3 pr-7 text-[10px] leading-3 text-muted-foreground">
          {item.diagramType ? `${item.categoryName} · ${item.diagramType}` : item.categoryName}
        </span>
      </button>
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation()
          onToggleFavorite(item.key)
        }}
        title={favorite ? `取消收藏 ${item.title}` : `收藏 ${item.title}`}
        aria-label={favorite ? `取消收藏 ${item.title}` : `收藏 ${item.title}`}
        aria-pressed={favorite}
        className={cn(
          'absolute bottom-0.5 right-0.5 flex size-6 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
          favorite
            ? 'text-warning hover:bg-warning/10'
            : 'text-muted-foreground/60 opacity-70 hover:bg-muted hover:text-foreground group-hover:opacity-100'
        )}
      >
        <Star className={cn('size-3.5', favorite && 'fill-current')} />
      </button>
    </div>
  )
}

function ComponentCardGrid({
  items,
  favorites,
  query,
  onInsert,
  onToggleFavorite,
  onPreviewStart,
  onPreviewEnd,
}: {
  items: ComponentConfig[]
  favorites: string[]
  query: string
  onInsert: (item: ComponentConfig) => void
  onToggleFavorite: (key: string) => void
  onPreviewStart: (item: ComponentConfig, el: HTMLElement) => void
  onPreviewEnd: () => void
}) {
  const favoriteSet = useMemo(() => new Set(favorites), [favorites])
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {items.map((item) => (
        <ComponentCard
          key={item.key}
          item={item}
          favorite={favoriteSet.has(item.key)}
          query={query}
          onInsert={onInsert}
          onToggleFavorite={onToggleFavorite}
          onPreviewStart={onPreviewStart}
          onPreviewEnd={onPreviewEnd}
        />
      ))}
    </div>
  )
}

function EmptyState({ icon, title, hint }: { icon: ReactNode; title: string; hint: string }) {
  return (
    <div className="flex flex-col items-center gap-1.5 px-2 py-10 text-center">
      <span className="flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        {icon}
      </span>
      <div className="text-xs font-medium text-foreground">{title}</div>
      <div className="text-[10px] leading-4 text-muted-foreground">{hint}</div>
    </div>
  )
}

export function ComponentPanel({ className }: { className?: string }) {
  const insertAtCursor = useEditorStore((s) => s.insertAtCursor)
  const [keyword, setKeyword] = useState('')
  const [prefs, setPrefs] = useState<ComponentPanelPrefs>(() => loadPrefs())
  const [preview, setPreview] = useState<{ item: ComponentConfig; rect: DOMRect } | null>(null)
  const openTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const { favorites, recent, scope, collapsed } = prefs
  const totalCount = componentCount
  const q = keyword.trim().toLowerCase()
  const isSearching = q.length > 0

  useEffect(() => {
    try {
      localStorage.setItem(COMPONENT_PANEL_STORAGE_KEY, serializeComponentPanelPrefs(prefs))
    } catch {
      /* localStorage 不可用时静默降级为仅当前会话有效 */
    }
  }, [prefs])

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== COMPONENT_PANEL_STORAGE_KEY) return
      setPrefs(parseComponentPanelPrefs(event.newValue, isKnownComponentKey, isKnownCategoryKey))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  useEffect(
    () => () => {
      if (openTimerRef.current) clearTimeout(openTimerRef.current)
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
    },
    []
  )

  useEffect(() => {
    const onResize = () => {
      if (openTimerRef.current) {
        clearTimeout(openTimerRef.current)
        openTimerRef.current = null
      }
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current)
        closeTimerRef.current = null
      }
      setPreview(null)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const clearPreviewTimers = () => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current)
      openTimerRef.current = null
    }
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }

  const hidePreview = () => {
    clearPreviewTimers()
    setPreview(null)
  }

  const schedulePreview = (item: ComponentConfig, el: HTMLElement) => {
    if (openTimerRef.current) clearTimeout(openTimerRef.current)
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
    openTimerRef.current = setTimeout(() => {
      openTimerRef.current = null
      setPreview({ item, rect: el.getBoundingClientRect() })
    }, 180)
  }

  const cancelPreview = () => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current)
      openTimerRef.current = null
    }
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null
      setPreview(null)
    }, 80)
  }

  const groups = useMemo(
    () =>
      CATEGORIES.map((cat) => {
        const list = packagesList[cat.key] || []
        const items = isSearching ? list.filter((item) => searchableText(item).includes(q)) : list
        return { ...cat, items }
      }).filter((group) => group.items.length > 0),
    [isSearching, q]
  )

  const favoriteItems = useMemo(
    () =>
      favorites
        .map((key) => findComponent(key))
        .filter((item): item is ComponentConfig => Boolean(item)),
    [favorites]
  )

  const recentItems = useMemo(
    () =>
      recent
        .map((key) => findComponent(key))
        .filter((item): item is ComponentConfig => Boolean(item)),
    [recent]
  )

  const searchResultCount = groups.reduce((sum, group) => sum + group.items.length, 0)
  const allCollapsed = groups.length > 0 && groups.every((group) => Boolean(collapsed[group.key]))

  const scopeCounts: Record<ComponentPanelScope, number> = {
    all: totalCount,
    favorites: favorites.length,
    recent: recent.length,
  }

  const selectScope = (next: ComponentPanelScope) => {
    setPrefs((prev) => ({ ...prev, scope: next }))
    setKeyword('')
    hidePreview()
  }

  const insert = (item: ComponentConfig) => {
    const content = (item.insert || `\`\`\`${item.key}\n${item.title}\n\`\`\``).trim()
    insertAtCursor(content)
    setPrefs((prev) => ({ ...prev, recent: recordRecent(prev.recent, item.key) }))
    hidePreview()
  }

  const handleToggleFavorite = (key: string) => {
    setPrefs((prev) => ({ ...prev, favorites: toggleFavorite(prev.favorites, key) }))
  }

  const handleToggleCollapse = (key: string) => {
    setPrefs((prev) => ({ ...prev, collapsed: toggleCollapsed(prev.collapsed, key) }))
  }

  const handleToggleAllCollapsed = () => {
    setPrefs((prev) => ({
      ...prev,
      collapsed: setAllCollapsed(prev.collapsed, CATEGORY_KEYS, !allCollapsed),
    }))
  }

  const handleClearRecent = () => {
    setPrefs((prev) => ({ ...prev, recent: [] }))
    hidePreview()
  }

  const cardGridProps = {
    favorites,
    query: isSearching ? q : '',
    onInsert: insert,
    onToggleFavorite: handleToggleFavorite,
    onPreviewStart: schedulePreview,
    onPreviewEnd: cancelPreview,
  }

  return (
    <aside
      className={cn(
        'moge-comp-panel flex w-[246px] shrink-0 flex-col overflow-hidden rounded-xl border bg-card shadow-sm',
        className
      )}
    >
      <div className="flex h-12 shrink-0 items-center gap-2 border-b px-3">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <LayoutList className="size-3.5" />
        </span>
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <div className="truncate text-[13px] font-semibold leading-tight">排版组件</div>
          <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">
            {totalCount}
          </span>
        </div>
      </div>

      <div className="space-y-2 border-b p-2.5">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="搜索组件或图表类型"
            aria-label="搜索组件或图表类型"
            className="h-8 rounded-lg bg-muted/40 pl-8 pr-8 text-xs shadow-none focus-visible:bg-background"
          />
          {keyword ? (
            <button
              type="button"
              onClick={() => setKeyword('')}
              title="清空搜索"
              aria-label="清空搜索"
              className="absolute right-1.5 top-1/2 flex size-5 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <X className="size-3.5" />
            </button>
          ) : null}
        </div>
        <div className="moge-scope flex gap-1 rounded-lg bg-muted/60 p-0.5">
          {SCOPES.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => selectScope(item.key)}
              aria-pressed={scope === item.key}
              className={cn(
                'flex flex-1 items-center justify-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                scope === item.key
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <span>{item.label}</span>
              <span className="text-[10px] tabular-nums opacity-70">{scopeCounts[item.key]}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="editor-scroll flex-1 overflow-y-auto p-2.5" onScroll={hidePreview}>
        {isSearching ? (
          <>
            <div className="mb-2 flex items-center justify-between px-1 text-[10px] text-muted-foreground">
              <span>搜索全部组件</span>
              <span>{searchResultCount} 个结果</span>
            </div>
            {groups.length === 0 ? (
              <EmptyState
                icon={<Search className="size-4" />}
                title="没有找到匹配的组件"
                hint="试试其它关键词，或清空搜索后按分类浏览"
              />
            ) : (
              groups.map((group) => (
                <div key={group.key} className="mb-3 last:mb-0">
                  <div className="mb-1.5 flex w-full items-center gap-1.5 rounded-md px-1 py-1 text-[11px] font-medium text-muted-foreground">
                    <span>{group.label}</span>
                    <span className="ml-auto rounded-full bg-muted px-1.5 text-[10px] tabular-nums">
                      {group.items.length}
                    </span>
                  </div>
                  <ComponentCardGrid items={group.items} {...cardGridProps} />
                </div>
              ))
            )}
          </>
        ) : scope === 'all' ? (
          <>
            <div className="mb-2 flex items-center justify-between">
              <span className="px-1 text-[10px] text-muted-foreground">按分类浏览</span>
              <button
                type="button"
                onClick={handleToggleAllCollapsed}
                title={allCollapsed ? '展开全部分类' : '收起全部分类'}
                aria-label={allCollapsed ? '展开全部分类' : '收起全部分类'}
                className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                {allCollapsed ? (
                  <ChevronsUpDown className="size-3" />
                ) : (
                  <ChevronsDownUp className="size-3" />
                )}
                {allCollapsed ? '展开全部' : '收起全部'}
              </button>
            </div>
            {groups.map((group) => {
              const isCollapsed = Boolean(collapsed[group.key])
              return (
                <div key={group.key} className="mb-3 last:mb-0">
                  <button
                    type="button"
                    aria-expanded={!isCollapsed}
                    onClick={() => handleToggleCollapse(group.key)}
                    className="sticky top-0 z-10 mb-1.5 flex w-full items-center gap-1.5 rounded-md bg-card/95 px-1 py-1 text-[11px] font-medium text-muted-foreground backdrop-blur focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                  >
                    {isCollapsed ? (
                      <ChevronRight className="size-3" />
                    ) : (
                      <ChevronDown className="size-3" />
                    )}
                    <span>{group.label}</span>
                    <span className="ml-auto rounded-full bg-muted px-1.5 text-[10px] tabular-nums">
                      {group.items.length}
                    </span>
                  </button>
                  {!isCollapsed && <ComponentCardGrid items={group.items} {...cardGridProps} />}
                </div>
              )
            })}
          </>
        ) : scope === 'favorites' ? (
          favoriteItems.length === 0 ? (
            <EmptyState
              icon={<Star className="size-4" />}
              title="还没有收藏组件"
              hint="点击卡片右下角星标，常用组件会出现在这里"
            />
          ) : (
            <>
              <div className="mb-2 flex items-center justify-between px-1 text-[10px] text-muted-foreground">
                <span>已收藏</span>
                <span>{favoriteItems.length} 个</span>
              </div>
              <ComponentCardGrid items={favoriteItems} {...cardGridProps} />
            </>
          )
        ) : recentItems.length === 0 ? (
          <EmptyState
            icon={<History className="size-4" />}
            title="还没有最近使用的组件"
            hint="插入过的组件会按时间记录在这里"
          />
        ) : (
          <>
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-[10px] text-muted-foreground">最近使用</span>
              <button
                type="button"
                onClick={handleClearRecent}
                title="清空最近"
                aria-label="清空最近"
                className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <Trash2 className="size-3" />
                清空
              </button>
            </div>
            <ComponentCardGrid items={recentItems} {...cardGridProps} />
          </>
        )}
      </div>

      {preview ? (
        <ComponentPreview key={preview.item.key} item={preview.item} rect={preview.rect} />
      ) : null}
    </aside>
  )
}
