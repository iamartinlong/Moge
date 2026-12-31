import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Loader2, Search, Shapes } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { DrawingThumbnail } from '@/components/drawings/DrawingThumbnail'
import { useAccountStore } from '@/stores/account'
import { useEditorStore } from '@/stores/editor'
import {
  apiErrorText,
  apiGetDrawing,
  apiListDrawings,
  apiUploadImage,
  type DrawingMeta,
} from '@/lib/api'
import { renderDrawingSnapshot } from '@/lib/excalidrawSnapshot'
import { formatTime } from '@/lib/utils'

const PAGE_SIZE = 9

function snapshotFileName(title: string) {
  const cleaned = title
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90)
  const base = cleaned || '绘图'
  return /\.png$/i.test(base) ? base : `${base}.png`
}

export function DrawingPickerModal({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const accountId = useAccountStore((s) => s.activeAccountId)
  const insertAtCursor = useEditorStore((s) => s.insertAtCursor)
  const [items, setItems] = useState<DrawingMeta[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [keywordInput, setKeywordInput] = useState('')
  const [keyword, setKeyword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [insertingId, setInsertingId] = useState('')

  useEffect(() => {
    if (!open) return
    setKeywordInput('')
    setKeyword('')
    setPage(1)
  }, [open])

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => {
      setKeyword(keywordInput.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [keywordInput, open])

  const load = useCallback(async () => {
    if (!open) return
    setLoading(true)
    setError('')
    try {
      const res = await apiListDrawings(
        { q: keyword, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE },
        accountId || undefined
      )
      setItems(res.items ?? [])
      setTotal(res.total ?? 0)
    } catch (e) {
      setError(apiErrorText(e))
    } finally {
      setLoading(false)
    }
  }, [accountId, keyword, open, page])

  useEffect(() => {
    void load()
  }, [load])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  const handleInsert = async (item: DrawingMeta) => {
    if (insertingId) return
    setInsertingId(item.id)
    try {
      const detail = await apiGetDrawing(item.id, accountId || undefined)
      const blob = await renderDrawingSnapshot(detail.scene)
      const file = new File([blob], snapshotFileName(detail.title), { type: 'image/png' })
      const uploaded = await apiUploadImage(file, '', '绘图', accountId || undefined)
      const alt = (uploaded.display_name || uploaded.name).replace(/\.[^.]+$/, '')
      insertAtCursor(`![${alt}](${uploaded.url})`)
      toast.success(`已插入绘图「${detail.title}」`)
      onOpenChange(false)
    } catch (e) {
      toast.error(`插入绘图失败：${apiErrorText(e)}`)
    } finally {
      setInsertingId('')
    }
  }

  const handleOpenChange = (next: boolean) => {
    if (!next && insertingId) return
    onOpenChange(next)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-3xl p-0">
        <DialogHeader className="border-b px-5 py-4">
          <DialogTitle className="flex items-center gap-2">
            <Shapes className="size-4 text-primary" /> 插入绘图
          </DialogTitle>
          <DialogDescription>
            选择当前公众号的绘图，导出为 PNG
            快照并上传到图片库，再插入到正文光标位置。插入的是快照，后续修改绘图不会自动更新文章中的图片，需要重新插入。
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3 px-5 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs text-muted-foreground">
            {keyword ? (
              <>
                搜索「<span className="font-medium text-foreground">{keyword}</span>」的结果
              </>
            ) : (
              '按最近更新时间排序'
            )}
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
              placeholder="搜索绘图标题…"
              aria-label="搜索绘图"
              className="pl-8"
              autoFocus
            />
          </div>
        </div>
        <div className="max-h-[56vh] min-h-[220px] overflow-y-auto px-5 pb-4">
          {error ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-8 text-center text-sm text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
              <span>{error}</span>
              <Button variant="outline" size="sm" onClick={() => void load()}>
                重试
              </Button>
            </div>
          ) : loading && items.length === 0 ? (
            <div className="flex min-h-[220px] items-center justify-center text-muted-foreground">
              <Loader2 className="size-5 animate-spin" />
            </div>
          ) : items.length === 0 ? (
            <div className="flex min-h-[220px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed bg-muted/20 px-4 text-center text-sm text-muted-foreground">
              <Shapes className="size-7 opacity-40" strokeWidth={1.5} />
              <div>{keyword ? '没有匹配的绘图' : '当前公众号还没有绘图'}</div>
              <div className="text-xs">
                {keyword ? '换个关键词试试' : '先到「绘图」页面新建或导入 .excalidraw 文件'}
              </div>
            </div>
          ) : (
            <div
              className={
                'grid gap-3 sm:grid-cols-2 lg:grid-cols-3' + (loading ? ' opacity-60' : '')
              }
            >
              {items.map((item) => {
                const busy = insertingId === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={!!insertingId}
                    onClick={() => void handleInsert(item)}
                    title={`插入绘图「${item.title}」`}
                    className="group overflow-hidden rounded-xl border bg-card text-left shadow-xs transition-shadow hover:shadow-md disabled:cursor-wait"
                  >
                    <div className="relative flex aspect-[16/10] items-center justify-center overflow-hidden border-b bg-muted/30 p-2">
                      <DrawingThumbnail
                        id={item.id}
                        hasThumbnail={item.has_thumbnail}
                        accountId={accountId || undefined}
                        alt={`${item.title} 缩略图`}
                      />
                      {busy && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-background/75 text-xs text-muted-foreground">
                          <Loader2 className="size-5 animate-spin" />
                          正在生成快照并插入…
                        </div>
                      )}
                    </div>
                    <div className="p-3">
                      <div className="truncate text-sm font-medium" title={item.title}>
                        {item.title || '未命名绘图'}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <span>{formatTime(item.updated_at)}</span>
                        <span aria-hidden>·</span>
                        <span>{item.element_count} 个元素</span>
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>
        <div className="flex items-center justify-between gap-2 border-t px-5 py-3 text-xs text-muted-foreground">
          <span>
            共 {total} 个绘图
            {totalPages > 1 ? `，第 ${page} / ${totalPages} 页` : ''}
          </span>
          <div className="flex items-center gap-2">
            {totalPages > 1 && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1 || loading || !!insertingId}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft /> 上一页
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages || loading || !!insertingId}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  下一页 <ChevronRight />
                </Button>
              </>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleOpenChange(false)}
              disabled={!!insertingId}
            >
              关闭
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
