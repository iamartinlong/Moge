import { useEffect, useState } from 'react'
import { Download, Eye, History, Loader2, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import {
  ApiError,
  apiErrorText,
  apiGetDrawingVersion,
  apiListDrawingVersions,
  apiRestoreDrawingVersion,
  type DrawingDetail,
  type DrawingVersionMeta,
} from '@/lib/api'
import { renderDrawingSnapshot } from '@/lib/excalidrawSnapshot'
import { formatDateTime } from '@/lib/utils'

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function safeFilename(title: string) {
  const cleaned = title
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return cleaned || '绘图'
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function DrawingVersionDialog({
  open,
  onOpenChange,
  drawingId,
  accountId,
  resolveBaseVersion,
  onRestored,
  onConflict,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  drawingId: string
  accountId?: string
  resolveBaseVersion: () => Promise<number | null>
  onRestored: (detail: DrawingDetail) => void
  onConflict: (message: string) => void
}) {
  const [versions, setVersions] = useState<DrawingVersionMeta[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)
  const [busyKey, setBusyKey] = useState('')
  const [restoreTarget, setRestoreTarget] = useState<DrawingVersionMeta | null>(null)
  const [preview, setPreview] = useState<{ version: number; url: string } | null>(null)
  const [previewLoading, setPreviewLoading] = useState(0)

  useEffect(() => {
    if (!open) {
      setVersions([])
      setError('')
      setRestoreTarget(null)
      setPreview(null)
      setPreviewLoading(0)
      setBusyKey('')
      return
    }
    let cancelled = false
    setLoading(true)
    setError('')
    apiListDrawingVersions(drawingId, accountId)
      .then((res) => {
        if (!cancelled) setVersions(res.items ?? [])
      })
      .catch((e) => {
        if (!cancelled) setError(apiErrorText(e))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, drawingId, accountId, reloadTick])

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview.url)
    }
  }, [preview])

  const handlePreview = async (item: DrawingVersionMeta) => {
    if (previewLoading) return
    if (preview?.version === item.version) {
      setPreview(null)
      return
    }
    setPreviewLoading(item.version)
    try {
      const detail = await apiGetDrawingVersion(drawingId, item.version, accountId)
      const blob = await renderDrawingSnapshot(detail.scene)
      setPreview({ version: item.version, url: URL.createObjectURL(blob) })
    } catch (e) {
      toast.error(`预览失败：${apiErrorText(e)}`)
    } finally {
      setPreviewLoading(0)
    }
  }

  const handleDownload = async (item: DrawingVersionMeta) => {
    if (busyKey) return
    setBusyKey(`download:${item.version}`)
    try {
      const detail = await apiGetDrawingVersion(drawingId, item.version, accountId)
      const blob = new Blob([JSON.stringify(detail.scene, null, 2)], {
        type: 'application/json',
      })
      downloadBlob(blob, `${safeFilename(detail.title)}-v${item.version}.excalidraw`)
    } catch (e) {
      toast.error(`下载失败：${apiErrorText(e)}`)
    } finally {
      setBusyKey('')
    }
  }

  const handleRestoreConfirm = async () => {
    if (!restoreTarget) return
    const target = restoreTarget
    setBusyKey(`restore:${target.version}`)
    try {
      const baseVersion = await resolveBaseVersion()
      if (baseVersion === null) {
        setRestoreTarget(null)
        return
      }
      const restored = await apiRestoreDrawingVersion(
        drawingId,
        target.version,
        baseVersion,
        accountId
      )
      setRestoreTarget(null)
      onRestored(restored)
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setRestoreTarget(null)
        onConflict(apiErrorText(e))
        return
      }
      toast.error(`恢复失败：${apiErrorText(e)}`)
    } finally {
      setBusyKey('')
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="size-4 text-primary" /> 历史版本
            </DialogTitle>
            <DialogDescription>
              保存更新后旧版本会自动归档在这里，最多保留最近 20
              个版本。恢复会用所选版本创建新版本，当前内容也会先归档；历史版本不进入备份。
            </DialogDescription>
          </DialogHeader>

          {preview && (
            <div className="rounded-lg border bg-muted/20 p-3">
              <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                <span>版本 v{preview.version} 预览</span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2"
                  onClick={() => setPreview(null)}
                >
                  关闭预览
                </Button>
              </div>
              <img
                src={preview.url}
                alt={`版本 v${preview.version} 预览`}
                className="mx-auto max-h-56 rounded object-contain"
              />
            </div>
          )}

          {error ? (
            <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
              <span>{error}</span>
              <Button variant="outline" size="sm" onClick={() => setReloadTick((t) => t + 1)}>
                重试
              </Button>
            </div>
          ) : loading && versions.length === 0 ? (
            <div className="flex min-h-[160px] items-center justify-center text-muted-foreground">
              <Loader2 className="size-5 animate-spin" />
            </div>
          ) : versions.length === 0 ? (
            <div className="flex min-h-[160px] flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed bg-muted/20 px-4 text-center text-sm text-muted-foreground">
              <History className="size-6 opacity-40" strokeWidth={1.5} />
              <span>还没有历史版本</span>
              <span className="text-xs">再次保存修改后，当前版本会自动归档到这里</span>
            </div>
          ) : (
            <div className="max-h-[52vh] overflow-y-auto rounded-lg border">
              {versions.map((item) => {
                const previewing = previewLoading === item.version
                return (
                  <div
                    key={item.version}
                    className="flex flex-col gap-2 border-b p-3 last:border-0 sm:flex-row sm:items-center"
                    data-version={item.version}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-xs font-medium">
                          v{item.version}
                        </span>
                        <span className="truncate text-sm font-medium" title={item.title}>
                          {item.title || '未命名绘图'}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                        <span>{formatDateTime(item.saved_at)}</span>
                        <span aria-hidden>·</span>
                        <span>{item.element_count} 个元素</span>
                        <span aria-hidden>·</span>
                        <span>{formatBytes(item.size_bytes)}</span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant={preview?.version === item.version ? 'secondary' : 'ghost'}
                        size="sm"
                        className="h-7 px-2 text-xs"
                        disabled={!!busyKey || !!previewLoading}
                        aria-label={`预览版本 v${item.version}`}
                        onClick={() => void handlePreview(item)}
                      >
                        {previewing ? <Loader2 className="animate-spin" /> : <Eye />}
                        预览
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        disabled={!!busyKey}
                        aria-label={`下载版本 v${item.version}`}
                        onClick={() => void handleDownload(item)}
                      >
                        {busyKey === `download:${item.version}` ? (
                          <Loader2 className="animate-spin" />
                        ) : (
                          <Download />
                        )}
                        下载
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        disabled={!!busyKey}
                        aria-label={`恢复版本 v${item.version}`}
                        onClick={() => setRestoreTarget(item)}
                      >
                        {busyKey === `restore:${item.version}` ? (
                          <Loader2 className="animate-spin" />
                        ) : (
                          <RotateCcw />
                        )}
                        恢复
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!restoreTarget}
        onOpenChange={(next) => !next && setRestoreTarget(null)}
        title="恢复历史版本"
        description={
          <>
            将用版本 v{restoreTarget?.version}{' '}
            替换当前画布与标题，并生成一个新版本；当前内容会先归档为历史版本。确定恢复吗？
          </>
        }
        confirmText="恢复此版本"
        onConfirm={handleRestoreConfirm}
      />
    </>
  )
}
