import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Search } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

export type CommandAction = {
  id: string
  label: string
  hint?: string
  icon?: ReactNode
  run: () => void
}

export function CommandPalette({
  open,
  onOpenChange,
  actions,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  actions: CommandAction[]
}) {
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActiveIndex(0)
  }, [open])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return actions
    return actions.filter((action) =>
      `${action.label} ${action.hint || ''}`.toLowerCase().includes(q)
    )
  }, [actions, query])

  useEffect(() => {
    if (activeIndex >= filtered.length) setActiveIndex(0)
  }, [filtered.length, activeIndex])

  const runAction = (action: CommandAction | undefined) => {
    if (!action) return
    onOpenChange(false)
    action.run()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg gap-0 overflow-hidden p-0">
        <DialogHeader className="sr-only">
          <DialogTitle>快捷命令</DialogTitle>
          <DialogDescription>搜索并执行编辑器命令</DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2 border-b px-3">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault()
                setActiveIndex((index) => Math.min(filtered.length - 1, index + 1))
              } else if (event.key === 'ArrowUp') {
                event.preventDefault()
                setActiveIndex((index) => Math.max(0, index - 1))
              } else if (event.key === 'Enter') {
                event.preventDefault()
                runAction(filtered[activeIndex])
              }
            }}
            placeholder="搜索命令…"
            aria-label="搜索命令"
            className="h-11 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          <kbd className="rounded border bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
            ESC
          </kbd>
        </div>
        <div className="max-h-80 overflow-y-auto p-1.5" role="listbox" aria-label="命令列表">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">没有匹配的命令</div>
          ) : (
            filtered.map((action, index) => (
              <button
                key={action.id}
                type="button"
                role="option"
                aria-selected={index === activeIndex}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => runAction(action)}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors',
                  index === activeIndex
                    ? 'bg-primary/10 text-foreground'
                    : 'text-muted-foreground hover:bg-muted/60'
                )}
              >
                <span className="flex size-5 shrink-0 items-center justify-center text-muted-foreground [&_svg]:size-3.5">
                  {action.icon}
                </span>
                <span className="min-w-0 flex-1 truncate">{action.label}</span>
                {action.hint ? (
                  <span className="shrink-0 text-[10px] text-muted-foreground">{action.hint}</span>
                ) : null}
              </button>
            ))
          )}
        </div>
        <div className="flex items-center justify-between border-t bg-muted/20 px-3 py-2 text-[10px] text-muted-foreground">
          <span>↑↓ 选择 · ↵ 执行</span>
          <span>Ctrl/⌘ + Shift + P</span>
        </div>
      </DialogContent>
    </Dialog>
  )
}
