import { CheckCheck, FolderInput, Trash2, X } from 'lucide-react'
import { cn } from '@/lib/utils'

export function ArticleSelectionBar({
  count,
  allVisibleSelected,
  busy,
  onClear,
  onToggleSelectAll,
  onMove,
  onDelete,
}: {
  count: number
  allVisibleSelected: boolean
  busy: boolean
  onClear: () => void
  onToggleSelectAll: () => void
  onMove: () => void
  onDelete: () => void
}) {
  if (count === 0) return null
  return (
    <div className="pointer-events-auto selection-bar-in flex max-w-[calc(100vw-2rem)] items-center gap-2 overflow-x-auto rounded-xl border bg-popover px-3 py-2 text-popover-foreground shadow-xl">
      <button
        type="button"
        className="flex size-6 shrink-0 items-center justify-center rounded-full border bg-background text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        title="取消选择"
        aria-label="取消选择"
        disabled={busy}
        onClick={onClear}
      >
        <X className="size-3" />
      </button>
      <span className="mx-0.5 h-4 w-px shrink-0 bg-border" />
      <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-md bg-primary px-1.5 text-[11px] font-semibold tabular-nums text-primary-foreground">
        {count}
      </span>
      <span className="whitespace-nowrap text-xs font-medium">篇文章已选</span>
      <span className="mx-0.5 h-4 w-px shrink-0 bg-border" />
      <button
        type="button"
        className={cn(
          'flex size-6 shrink-0 items-center justify-center rounded-md border bg-background transition-colors hover:bg-accent disabled:opacity-50',
          allVisibleSelected ? 'border-primary/50 bg-primary/10 text-primary' : 'text-foreground'
        )}
        title={allVisibleSelected ? '取消全选' : '全选本页'}
        aria-label={allVisibleSelected ? '取消全选' : '全选本页'}
        disabled={busy}
        onClick={onToggleSelectAll}
      >
        <CheckCheck className="size-3.5" />
      </button>
      <button
        type="button"
        className="flex size-6 shrink-0 items-center justify-center rounded-md border bg-background text-foreground transition-colors hover:bg-accent disabled:opacity-50"
        title="移动到分组"
        aria-label="移动到分组"
        disabled={busy}
        onClick={onMove}
      >
        <FolderInput className="size-3.5" />
      </button>
      <button
        type="button"
        className="flex size-6 shrink-0 items-center justify-center rounded-md bg-destructive text-white transition-colors hover:bg-destructive/90 disabled:opacity-50"
        title="移到回收站"
        aria-label="移到回收站"
        disabled={busy}
        onClick={onDelete}
      >
        <Trash2 className="size-3.5" />
      </button>
    </div>
  )
}
