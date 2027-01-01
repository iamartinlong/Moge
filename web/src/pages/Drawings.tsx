import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Shapes,
  Trash2,
  Upload,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { DrawingThumbnail } from '@/components/drawings/DrawingThumbnail'
import { DrawingTemplateDialog } from '@/components/drawings/DrawingTemplateDialog'
import { useAccountStore } from '@/stores/account'
import {
  apiClearDrawingTrash,
  apiCreateDrawing,
  apiDeleteDrawing,
  apiDuplicateDrawing,
  apiErrorText,
  apiListDrawings,
  apiListDrawingTrash,
  apiPurgeDrawing,
  apiRenameDrawing,
  apiRestoreDrawing,
  type DrawingMeta,
  type DrawingScene,
  type DrawingTrashItem,
} from '@/lib/api'
import { cn, formatTime } from '@/lib/utils'

const PAGE_SIZE = 12
const MAX_IMPORT_BYTES = 32 * 1024 * 1024

type View = 'drawings' | 'trash'

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export function DrawingsPage() {
  const navigate = useNavigate()
  const activeAccount = useAccountStore((s) => s.activeAccount)
  const accountId = useAccountStore((s) => s.activeAccountId)
  const [view, setView] = useState<View>('drawings')
  const [items, setItems] = useState<DrawingMeta[]>([])
  const [trashItems, setTrashItems] = useState<DrawingTrashItem[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [keywordInput, setKeywordInput] = useState('')
  const [keyword, setKeyword] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [renameTarget, setRenameTarget] = useState<DrawingMeta | null>(null)
  const [renameTitle, setRenameTitle] = useState('')
  const [renameSaving, setRenameSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<DrawingMeta | null>(null)
  const [purgeTarget, setPurgeTarget] = useState<DrawingTrashItem | null>(null)
  const [clearOpen, setClearOpen] = useState(false)
  const [templateOpen, setTemplateOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement | null>(null)

  const switchView = (next: View) => {
    if (next === view) return
    setView(next)
    setKeywordInput('')
    setKeyword('')
    setPage(1)
    setError('')
    setItems([])
    setTrashItems([])
    setTotal(0)
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setKeyword(keywordInput.trim())
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [keywordInput])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      if (view === 'trash') {
        const res = await apiListDrawingTrash(
          { q: keyword, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE },
          accountId || undefined
        )
        setTrashItems(res.items ?? [])
        setTotal(res.total ?? 0)
      } else {
        const res = await apiListDrawings(
          { q: keyword, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE },
          accountId || undefined
        )
        setItems(res.items ?? [])
        setTotal(res.total ?? 0)
      }
    } catch (e) {
      setError(apiErrorText(e))
    } finally {
      setLoading(false)
    }
  }, [accountId, keyword, page, view])

  useEffect(() => {
    void load()
  }, [load])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  const handleCreate = () => {
    setTemplateOpen(true)
  }

  const handleCreateFromTemplate = async (input: { title?: string; scene?: DrawingScene }) => {
    const created = await apiCreateDrawing(input, accountId || undefined)
    navigate(`/drawings/${created.id}/edit`)
  }

  const handleImport = async (file: File) => {
    if (file.size > MAX_IMPORT_BYTES) {
      toast.error('文件超过 32 MiB 上限，无法导入')
      return
    }
    setBusy('import')
    try {
      const raw = await file.text()
      let scene: any
      try {
        scene = JSON.parse(raw)
      } catch {
        throw new Error('文件不是合法的 JSON')
      }
      if (!scene || scene.type !== 'excalidraw' || !Array.isArray(scene.elements)) {
        throw new Error('不是合法的 .excalidraw 场景文件')
      }
      const { normalizeExcalidrawScene } = await import('@/lib/excalidrawScene')
      const normalized = normalizeExcalidrawScene(scene)
      const baseTitle = file.name.replace(/\.excalidraw$/i, '').trim() || '导入的绘图'
      const created = await apiCreateDrawing(
        { title: baseTitle.slice(0, 100), scene: normalized },
        accountId || undefined
      )
      toast.success(`已导入「${created.title}」`)
      navigate(`/drawings/${created.id}/edit`)
    } catch (e) {
      toast.error(`导入失败：${apiErrorText(e)}`)
    } finally {
      setBusy('')
    }
  }

  const handleDuplicate = async (item: DrawingMeta) => {
    setBusy(`duplicate:${item.id}`)
    try {
      const created = await apiDuplicateDrawing(item.id, accountId || undefined)
      toast.success(`已复制为「${created.title}」`)
      await load()
    } catch (e) {
      toast.error(apiErrorText(e))
    } finally {
      setBusy('')
    }
  }

  const handleRename = async () => {
    if (!renameTarget) return
    setRenameSaving(true)
    try {
      const updated = await apiRenameDrawing(renameTarget.id, renameTitle, accountId || undefined)
      toast.success('已重命名')
      setRenameTarget(null)
      setItems((prev) => prev.map((it) => (it.id === updated.id ? { ...it, ...updated } : it)))
      void load()
    } catch (e) {
      toast.error(apiErrorText(e))
    } finally {
      setRenameSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    try {
      await apiDeleteDrawing(deleteTarget.id, accountId || undefined)
      toast.success(`已移入回收站「${deleteTarget.title}」`, {
        action: { label: '查看回收站', onClick: () => switchView('trash') },
      })
      setDeleteTarget(null)
      if (items.length === 1 && page > 1) setPage(page - 1)
      else await load()
    } catch (e) {
      toast.error(apiErrorText(e))
    }
  }

  const handleRestore = async (item: DrawingTrashItem) => {
    setBusy(`restore:${item.id}`)
    try {
      const restored = await apiRestoreDrawing(item.id, accountId || undefined)
      toast.success(`已恢复「${restored.title || item.title || '未命名绘图'}」`, {
        action: { label: '查看绘图', onClick: () => switchView('drawings') },
      })
      if (trashItems.length === 1 && page > 1) setPage(page - 1)
      else await load()
    } catch (e) {
      toast.error(`恢复失败：${apiErrorText(e)}`)
    } finally {
      setBusy('')
    }
  }

  const handlePurge = async () => {
    if (!purgeTarget) return
    setBusy(`purge:${purgeTarget.id}`)
    try {
      await apiPurgeDrawing(purgeTarget.id, accountId || undefined)
      toast.success(`已彻底删除「${purgeTarget.title || '未命名绘图'}」`)
      setPurgeTarget(null)
      if (trashItems.length === 1 && page > 1) setPage(page - 1)
      else await load()
    } catch (e) {
      toast.error(`彻底删除失败：${apiErrorText(e)}`)
    } finally {
      setBusy('')
    }
  }

  const handleClearTrash = async () => {
    setBusy('clear')
    try {
      const res = await apiClearDrawingTrash(accountId || undefined)
      toast.success(`已清空回收站（${res.deleted} 个绘图）`)
      setClearOpen(false)
      setPage(1)
      if (view === 'trash') await load()
    } catch (e) {
      toast.error(`清空回收站失败：${apiErrorText(e)}`)
    } finally {
      setBusy('')
    }
  }

  const currentList = view === 'trash' ? trashItems : items

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">绘图</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            当前公众号：
            <span className="font-medium text-foreground">
              {activeAccount?.name || '我的公众号'}
            </span>
            。
            {view === 'trash'
              ? `回收站暂存已移入的绘图，共 ${total} 个。`
              : `管理该公众号的 Excalidraw 绘图，共 ${total} 个。`}
          </p>
        </div>
        <div className="flex gap-2">
          {view === 'drawings' ? (
            <>
              <input
                ref={fileRef}
                type="file"
                accept=".excalidraw,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) void handleImport(file)
                  e.target.value = ''
                }}
              />
              <Button
                variant="outline"
                onClick={() => fileRef.current?.click()}
                disabled={busy === 'import'}
              >
                {busy === 'import' ? <Loader2 className="animate-spin" /> : <Upload />}
                导入 .excalidraw
              </Button>
              <Button onClick={() => void handleCreate()} disabled={busy === 'create'}>
                {busy === 'create' ? <Loader2 className="animate-spin" /> : <Plus />}
                新建绘图
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => switchView('drawings')}>
                <Shapes /> 返回绘图列表
              </Button>
              <Button
                variant="destructive"
                onClick={() => setClearOpen(true)}
                disabled={trashItems.length === 0 || loading || busy === 'clear'}
              >
                {busy === 'clear' ? <Loader2 className="animate-spin" /> : <Trash2 />}
                清空回收站
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="inline-flex items-center rounded-lg border bg-muted/30 p-1 text-sm">
        <button
          type="button"
          onClick={() => switchView('drawings')}
          className={cn(
            'rounded-md px-3 py-1.5 transition-colors',
            view === 'drawings'
              ? 'bg-background font-medium text-foreground shadow-xs'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          全部绘图
        </button>
        <button
          type="button"
          onClick={() => switchView('trash')}
          className={cn(
            'rounded-md px-3 py-1.5 transition-colors',
            view === 'trash'
              ? 'bg-background font-medium text-foreground shadow-xs'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          回收站
        </button>
      </div>

      {error && (
        <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            重试
          </Button>
        </div>
      )}

      <div className="flex flex-col justify-between gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center">
        <div className="text-sm text-muted-foreground">
          {keyword ? (
            <>
              搜索「<span className="font-medium text-foreground">{keyword}</span>」的结果
            </>
          ) : view === 'trash' ? (
            '按删除时间倒序'
          ) : (
            '按最近更新时间排序'
          )}
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={keywordInput}
            onChange={(e) => setKeywordInput(e.target.value)}
            placeholder={view === 'trash' ? '搜索回收站绘图…' : '搜索绘图标题…'}
            aria-label={view === 'trash' ? '搜索回收站绘图' : '搜索绘图'}
            className="pl-8"
          />
        </div>
      </div>

      {loading && currentList.length === 0 ? (
        <div className="flex min-h-[280px] items-center justify-center rounded-xl border border-dashed bg-card/50 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
        </div>
      ) : currentList.length === 0 ? (
        view === 'trash' ? (
          <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed bg-card/50 px-4 text-center">
            <span className="flex size-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
              <Trash2 className="size-7" strokeWidth={1.5} />
            </span>
            <div className="font-medium">{keyword ? '没有匹配的回收站绘图' : '回收站是空的'}</div>
            <p className="text-sm text-muted-foreground">
              {keyword
                ? '换个关键词试试，或清空搜索条件'
                : '在绘图列表移入回收站的绘图会出现在这里'}
            </p>
          </div>
        ) : (
          <div className="flex min-h-[320px] flex-col items-center justify-center gap-4 rounded-xl border border-dashed bg-card/50 px-4 text-center">
            <span className="flex size-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
              <Shapes className="size-7" strokeWidth={1.5} />
            </span>
            <div>
              <div className="font-medium">{keyword ? '没有匹配的绘图' : '还没有绘图'}</div>
              <p className="mt-1 text-sm text-muted-foreground">
                {keyword
                  ? '换个关键词试试，或清空搜索条件'
                  : '新建一个空白画布，把流程图、架构图、思维导图存进当前公众号'}
              </p>
            </div>
            {!keyword && (
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => fileRef.current?.click()}>
                  <Upload /> 导入 .excalidraw
                </Button>
                <Button onClick={() => void handleCreate()} disabled={busy === 'create'}>
                  <Plus /> 新建绘图
                </Button>
              </div>
            )}
          </div>
        )
      ) : view === 'trash' ? (
        <div
          className={
            'grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4' +
            (loading ? ' opacity-60' : '')
          }
        >
          {trashItems.map((item) => {
            const restoring = busy === `restore:${item.id}`
            const purging = busy === `purge:${item.id}`
            return (
              <article
                key={item.id}
                className="overflow-hidden rounded-xl border bg-card shadow-xs"
              >
                <div className="flex aspect-[16/10] w-full flex-col items-center justify-center gap-2 border-b bg-muted/30 p-2 text-xs text-muted-foreground">
                  <Shapes className="size-10 opacity-25" strokeWidth={1.5} />
                  <span>删除于 {formatTime(item.deleted_at)}</span>
                </div>
                <div className="p-3.5">
                  <div className="truncate font-medium" title={item.title}>
                    {item.title || '未命名绘图'}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <span>{item.element_count} 个元素</span>
                    <span aria-hidden>·</span>
                    <span>{formatBytes(item.size_bytes)}</span>
                    <span aria-hidden>·</span>
                    <span>版本 {item.version}</span>
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      disabled={!!busy}
                      onClick={() => void handleRestore(item)}
                    >
                      {restoring ? <Loader2 className="animate-spin" /> : <RotateCcw />}
                      恢复
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive"
                      disabled={!!busy}
                      onClick={() => setPurgeTarget(item)}
                    >
                      {purging ? <Loader2 className="animate-spin" /> : <Trash2 />}
                      彻底删除
                    </Button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <div
          className={
            'grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4' +
            (loading ? ' opacity-60' : '')
          }
        >
          {items.map((item) => (
            <article
              key={item.id}
              className="group overflow-hidden rounded-xl border bg-card shadow-xs transition-shadow hover:shadow-md"
            >
              <button
                type="button"
                className="block aspect-[16/10] w-full overflow-hidden border-b bg-muted/30 p-2 text-left"
                onClick={() => navigate(`/drawings/${item.id}/edit`)}
                title={`打开「${item.title}」`}
              >
                <DrawingThumbnail
                  id={item.id}
                  hasThumbnail={item.has_thumbnail}
                  accountId={accountId || undefined}
                  alt={`${item.title} 缩略图`}
                />
              </button>
              <div className="flex items-start gap-2 p-3.5">
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left"
                  onClick={() => navigate(`/drawings/${item.id}/edit`)}
                >
                  <div className="truncate font-medium hover:underline" title={item.title}>
                    {item.title || '未命名绘图'}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <span>{formatTime(item.updated_at)}</span>
                    <span aria-hidden>·</span>
                    <span>{item.element_count} 个元素</span>
                    <span aria-hidden>·</span>
                    <span>{formatBytes(item.size_bytes)}</span>
                  </div>
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      title="更多操作"
                      disabled={busy === item.id || busy === `duplicate:${item.id}`}
                    >
                      {busy === `duplicate:${item.id}` ? (
                        <Loader2 className="animate-spin" />
                      ) : (
                        <MoreHorizontal />
                      )}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-36">
                    <DropdownMenuItem onSelect={() => navigate(`/drawings/${item.id}/edit`)}>
                      <Pencil /> 编辑
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => {
                        setRenameTarget(item)
                        setRenameTitle(item.title)
                      }}
                    >
                      <Pencil /> 重命名
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => void handleDuplicate(item)}>
                      <Copy /> 复制
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onSelect={() => setDeleteTarget(item)}
                      className="text-destructive focus:text-destructive"
                    >
                      <Trash2 /> 移入回收站
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </article>
          ))}
        </div>
      )}

      {total > 0 && (
        <div className="moge-pagination flex flex-col items-center justify-between gap-2 rounded-xl border bg-card px-4 py-3 text-sm text-muted-foreground sm:flex-row">
          <span>
            第 {page} / {totalPages} 页，共 {total} 个{view === 'trash' ? '回收站绘图' : '绘图'}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft /> 上一页
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              下一页 <ChevronRight />
            </Button>
          </div>
        </div>
      )}

      <Dialog open={!!renameTarget} onOpenChange={(open) => !open && setRenameTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>重命名绘图</DialogTitle>
            <DialogDescription>给这个绘图起一个便于检索的标题。</DialogDescription>
          </DialogHeader>
          <Input
            autoFocus
            value={renameTitle}
            maxLength={100}
            placeholder="绘图标题"
            onChange={(e) => setRenameTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !renameSaving) void handleRename()
            }}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenameTarget(null)} disabled={renameSaving}>
              取消
            </Button>
            <Button onClick={() => void handleRename()} disabled={renameSaving}>
              {renameSaving && <Loader2 className="animate-spin" />}
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="移入回收站"
        description={
          <>
            确定将「{deleteTarget?.title || '未命名绘图'}
            」移入回收站吗？可在回收站中恢复或彻底删除。
          </>
        }
        confirmText="移入回收站"
        destructive
        onConfirm={handleDelete}
      />

      <ConfirmDialog
        open={!!purgeTarget}
        onOpenChange={(open) => !open && setPurgeTarget(null)}
        title="彻底删除绘图"
        description={
          <>
            「{purgeTarget?.title || '未命名绘图'}
            」将被永久删除，场景文件与缩略图一并清理，无法恢复。确定继续？
          </>
        }
        confirmText="彻底删除"
        destructive
        onConfirm={handlePurge}
      />

      <ConfirmDialog
        open={clearOpen}
        onOpenChange={setClearOpen}
        title="清空回收站"
        description={<>将永久删除回收站中的全部 {total} 个绘图，无法恢复。确定继续？</>}
        confirmText="清空回收站"
        destructive
        onConfirm={handleClearTrash}
      />

      <DrawingTemplateDialog
        open={templateOpen}
        onOpenChange={setTemplateOpen}
        onCreate={handleCreateFromTemplate}
      />
    </div>
  )
}
