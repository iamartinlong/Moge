import { CheckCheck, FolderInput, Trash2, X } from 'lucide-react'
import { cn } from '@/lib/utils'

export function ImageSelectionBar({
  count,
  allVisibleSelected,
  sticky,
  onClear,
  onToggleSelectAll,
  onMove,
  onDelete,
}: {
  count: number
  allVisibleSelected: boolean
  sticky: boolean
  onClear: () => void
  onToggleSelectAll: () => void
  onMove: () => void
  onDelete: () => void
}) {
  if (count === 0) return null
  return (
    <div
      className={cn(
        sticky
          ? 'sticky bottom-2 z-30 mx-auto mt-2 w-fit'
          : 'pointer-events-none absolute inset-x-0 -top-1 z-30 flex justify-center'
      )}
    >
      <div
        className={cn(
          'selection-bar-in flex max-w-[calc(100vw-2rem)] items-center gap-2 overflow-x-auto rounded-xl border bg-popover px-3 py-2 text-popover-foreground shadow-xl',
          !sticky && 'pointer-events-auto'
        )}
      >
        <button
          type="button"
          className="flex size-6 shrink-0 items-center justify-center rounded-full border bg-background text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          title="取消选择"
          aria-label="取消选择"
          onClick={onClear}
        >
          <X className="size-3" />
        </button>
        <span className="mx-0.5 h-4 w-px shrink-0 bg-border" />
        <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-md bg-primary px-1.5 text-[11px] font-semibold tabular-nums text-primary-foreground">
          {count}
        </span>
        <span className="whitespace-nowrap text-xs font-medium">张图片已选</span>
        <span className="mx-0.5 h-4 w-px shrink-0 bg-border" />
        <button
          type="button"
          className={cn(
            'flex size-6 shrink-0 items-center justify-center rounded-md border bg-background transition-colors hover:bg-accent',
            allVisibleSelected ? 'border-primary/50 bg-primary/10 text-primary' : 'text-foreground'
          )}
          title={allVisibleSelected ? '取消全选' : '全选当前分组'}
          aria-label={allVisibleSelected ? '取消全选' : '全选当前分组'}
          onClick={onToggleSelectAll}
        >
          <CheckCheck className="size-3.5" />
        </button>
        <button
          type="button"
          className="flex size-6 shrink-0 items-center justify-center rounded-md border bg-background text-foreground transition-colors hover:bg-accent"
          title="移动到分组"
          aria-label="移动到分组"
          onClick={onMove}
        >
          <FolderInput className="size-3.5" />
        </button>
        <button
          type="button"
          className="flex size-6 shrink-0 items-center justify-center rounded-md bg-destructive text-white transition-colors hover:bg-destructive/90"
          title="删除所选"
          aria-label="删除所选"
          onClick={onDelete}
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>
    </div>
  )
}
