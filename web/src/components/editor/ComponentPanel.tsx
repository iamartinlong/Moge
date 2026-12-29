import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, LayoutList, Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { packagesList } from '@/packages'
import { PackagesCategoryEnum, type ConfigType } from '@/packages/index.d'
import { useEditorStore } from '@/stores/editor'
import { cn } from '@/lib/utils'

const CATEGORIES = [
  { key: PackagesCategoryEnum.HEADINGS, label: '标题' },
  { key: PackagesCategoryEnum.DECORATES, label: '小组件' },
  { key: PackagesCategoryEnum.CHARTS, label: '图表' },
]

const ACCENTS = ['#0f766e', '#e07a5f', '#d99a2b', '#4f7fa8', '#9a6b9e', '#5e8c61']

export function ComponentPanel({ className }: { className?: string }) {
  const insertAtCursor = useEditorStore((s) => s.insertAtCursor)
  const [keyword, setKeyword] = useState('')
  const [tab, setTab] = useState<'all' | PackagesCategoryEnum>('all')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})

  const totalCount = useMemo(
    () => CATEGORIES.reduce((sum, cat) => sum + (packagesList[cat.key]?.length || 0), 0),
    []
  )

  const grouped = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return CATEGORIES.filter((cat) => tab === 'all' || tab === cat.key).map((cat) => {
      const list = (packagesList[cat.key] || []).filter((item) => {
        if (!q) return true
        const keywords = Array.isArray(item.keywords) ? item.keywords.join(' ') : ''
        return `${item.title} ${item.categoryName} ${item.diagramType || ''} ${keywords} ${item.key}`
          .toLowerCase()
          .includes(q)
      })
      return { ...cat, items: list }
    })
  }, [keyword, tab])

  const visibleCount = grouped.reduce((sum, g) => sum + g.items.length, 0)

  const insert = (item: ConfigType) => {
    const content = (item.option?.content || `\`\`\`${item.key}\n${item.title}\n\`\`\``).trim()
    insertAtCursor(content)
  }

  return (
    <aside className={cn('flex w-[246px] shrink-0 flex-col overflow-hidden rounded-xl border bg-card shadow-sm', className)}>
      <div className="flex h-12 shrink-0 items-center gap-2 border-b px-3">
        <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <LayoutList className="size-3.5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold leading-tight">排版组件</div>
          <div className="text-[10px] text-muted-foreground">点击组件插入到光标位置</div>
        </div>
        <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">
          {totalCount}
        </span>
      </div>

      <div className="space-y-2 border-b p-2.5">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜索组件或图表类型"
            className="h-8 rounded-lg bg-muted/40 pl-8 text-xs shadow-none focus-visible:bg-background"
          />
        </div>
        <div className="flex gap-1 rounded-lg bg-muted/60 p-0.5">
          {[
            { key: 'all' as const, label: '全部' },
            ...CATEGORIES.map((c) => ({ key: c.key, label: c.label })),
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={cn(
                'flex-1 rounded-md px-1.5 py-1 text-[11px] font-medium transition-colors',
                tab === item.key
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="editor-scroll flex-1 overflow-y-auto p-2.5">
        {visibleCount === 0 && (
          <div className="py-10 text-center text-xs text-muted-foreground">没有找到匹配的组件</div>
        )}
        {grouped.map((group) => {
          if (group.items.length === 0) return null
          const isCollapsed = collapsed[group.key]
          return (
            <div key={group.key} className="mb-3 last:mb-0">
              <button
                type="button"
                className="sticky top-0 z-10 mb-1.5 flex w-full items-center gap-1.5 rounded-md bg-card/95 px-1 py-1 text-[11px] font-medium text-muted-foreground backdrop-blur"
                onClick={() => setCollapsed((prev) => ({ ...prev, [group.key]: !prev[group.key] }))}
              >
                {isCollapsed ? <ChevronRight className="size-3" /> : <ChevronDown className="size-3" />}
                <span>{group.label}</span>
                <span className="ml-auto rounded-full bg-muted px-1.5 text-[10px] tabular-nums">
                  {group.items.length}
                </span>
              </button>
              {!isCollapsed && (
                <div className="grid grid-cols-2 gap-1.5">
                  {group.items.map((item, index) => (
                    <button
                      key={`${group.key}-${item.key}-${item.title}-${index}`}
                      type="button"
                      className="group flex flex-col gap-1 rounded-lg border border-border/80 bg-background/70 p-2 text-left transition-all hover:-translate-y-px hover:border-primary/45 hover:bg-card hover:shadow-sm active:translate-y-0"
                      onClick={() => insert(item)}
                      title={`插入 ${item.title}`}
                    >
                      <span className="flex items-center gap-1.5">
                        <span
                          className="size-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: ACCENTS[index % ACCENTS.length] }}
                        />
                        <span className="truncate text-[11px] font-medium leading-4">{item.title}</span>
                      </span>
                      <span className="truncate pl-3 text-[10px] leading-3 text-muted-foreground">
                        {item.diagramType ? `${item.categoryName} · ${item.diagramType}` : item.categoryName}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </aside>
  )
}
