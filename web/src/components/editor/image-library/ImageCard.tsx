import { useState } from 'react'
import { Copy, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/primitives'
import type { UploadItem } from '@/lib/api'
import { cn, copyText, formatDateTime, formatTimeAgo } from '@/lib/utils'
import { fileSizeLabel } from './constants'

export function ImageCard({
  item,
  selected,
  activeGroup,
  groupLabel,
  onInsert,
  onToggleSelect,
  onPreview,
  onEdit,
  onDelete,
  onRename,
}: {
  item: UploadItem
  selected: boolean
  activeGroup: string
  groupLabel?: string
  onInsert?: (item: UploadItem) => void
  onToggleSelect: () => void
  onPreview: (item: UploadItem) => void
  onEdit: (item: UploadItem) => void
  onDelete: (item: UploadItem) => void
  onRename: (name: string, displayName: string) => Promise<boolean>
}) {
  const [actionsOpen, setActionsOpen] = useState(false)
  const [inlineName, setInlineName] = useState<string | null>(null)
  const [savingInline, setSavingInline] = useState(false)

  const commitInlineName = async () => {
    if (inlineName === null || savingInline) return
    const trimmed = inlineName.trim()
    if (!trimmed) {
      toast.error('图片名称不能为空')
      setInlineName(null)
      return
    }
    if (trimmed === (item.display_name || item.name)) {
      setInlineName(null)
      return
    }
    setSavingInline(true)
    try {
      const ok = await onRename(item.name, trimmed)
      if (ok) setInlineName(null)
    } finally {
      setSavingInline(false)
    }
  }

  return (
    <div
      className={cn(
        'group flex flex-col overflow-hidden rounded-xl border bg-card shadow-xs transition-shadow hover:shadow-md',
        selected && 'border-primary ring-2 ring-primary/25'
      )}
      onMouseLeave={() => setActionsOpen(false)}
    >
      <div className="relative">
        <button
          type="button"
          onClick={() => (onInsert ? onInsert(item) : onPreview(item))}
          className="checker-bg relative block aspect-square w-full overflow-hidden"
          title={onInsert ? '点击插入到正文' : '点击预览图片'}
        >
          <img
            src={item.url}
            alt={item.display_name || item.name}
            loading="lazy"
            className="size-full object-contain transition-transform duration-200 group-hover:scale-105"
          />
          <span className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity group-hover:opacity-100">
            <span className="rounded-full bg-white px-3 py-1 text-xs font-medium text-zinc-900 shadow">
              {onInsert ? '插入正文' : '点击预览'}
            </span>
          </span>
        </button>
        <span
          className="absolute left-2 top-2 z-10 flex items-center"
          onClick={(e) => e.stopPropagation()}
        >
          <Checkbox
            checked={selected}
            onCheckedChange={onToggleSelect}
            aria-label={`选择图片 ${item.display_name || item.name}`}
            className="border-white/90 bg-white/90 shadow-sm data-[state=checked]:border-primary data-[state=checked]:bg-primary"
          />
        </span>
        {groupLabel && activeGroup === 'all' && (
          <span className="pointer-events-none absolute right-2 top-2 max-w-[70%] truncate rounded-full bg-black/55 px-2 py-0.5 text-[10px] text-white">
            {groupLabel}
          </span>
        )}
      </div>
      <div className="border-t px-2 py-1.5">
        <div className="min-w-0">
          {inlineName !== null ? (
            <Input
              value={inlineName}
              onChange={(e) => setInlineName(e.target.value)}
              maxLength={100}
              disabled={savingInline}
              autoFocus
              className="h-6 min-h-6 w-full rounded px-1 py-0 text-[11px] font-medium leading-4"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  e.currentTarget.blur()
                } else if (e.key === 'Escape') {
                  e.preventDefault()
                  setInlineName(null)
                }
              }}
              onBlur={() => void commitInlineName()}
              onClick={(e) => e.stopPropagation()}
            />
          ) : (
            <button
              type="button"
              className="flex h-6 w-full items-center rounded px-1 text-left text-[11px] font-medium leading-4 hover:bg-muted"
              title={
                item.keywords
                  ? `${item.display_name || item.name} · 关键字：${item.keywords} · 点击重命名`
                  : '点击重命名'
              }
              onClick={() => setInlineName(item.display_name || item.name)}
            >
              <span className="truncate">{item.display_name || item.name}</span>
            </button>
          )}
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-1">
          <div
            className="min-w-0 flex-1 truncate px-1 text-[10px] leading-4 text-muted-foreground"
            title={`${formatDateTime(item.created_at)} · ${fileSizeLabel(item.size)}`}
          >
            {fileSizeLabel(item.size)} · {formatTimeAgo(item.created_at)}
          </div>
          <div className="flex shrink-0 items-center">
            {!actionsOpen && (
              <Button
                variant="ghost"
                size="icon-sm"
                className="size-7 text-muted-foreground group-hover:hidden group-focus-within:hidden"
                title="更多操作"
                aria-label={`更多操作 ${item.display_name || item.name}`}
                onClick={() => setActionsOpen(true)}
              >
                <MoreHorizontal className="!size-4" />
              </Button>
            )}
            <div
              className={cn(
                'items-center',
                actionsOpen ? 'flex' : 'hidden group-hover:flex group-focus-within:flex'
              )}
            >
              <Button
                variant="ghost"
                size="icon-sm"
                className="size-7"
                title="复制图片地址"
                onClick={async () => {
                  setActionsOpen(false)
                  try {
                    await copyText(`${window.location.origin}${item.url}`)
                    toast.success('图片地址已复制')
                  } catch {
                    toast.error('复制失败')
                  }
                }}
              >
                <Copy className="!size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                className="size-7"
                title="重命名 / 修改分组"
                onClick={() => {
                  setActionsOpen(false)
                  onEdit(item)
                }}
              >
                <Pencil className="!size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                className="size-7 text-destructive hover:text-destructive"
                title="删除图片"
                onClick={() => {
                  setActionsOpen(false)
                  onDelete(item)
                }}
              >
                <Trash2 className="!size-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
