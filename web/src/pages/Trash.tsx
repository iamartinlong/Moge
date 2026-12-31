import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FileText, Loader2, RotateCcw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import {
  apiErrorText,
  apiListTrash,
  apiPurgeTrash,
  apiRestoreTrash,
  type TrashItem,
} from '@/lib/api'
import { formatDateTime } from '@/lib/utils'

export function TrashPage() {
  const navigate = useNavigate()
  const [items, setItems] = useState<TrashItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState('')
  const [purgeTarget, setPurgeTarget] = useState<TrashItem | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await apiListTrash()
      setItems(res.items ?? [])
    } catch (e) {
      setError(apiErrorText(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const restore = async (item: TrashItem) => {
    setBusyId(item.id)
    try {
      await apiRestoreTrash(item.id)
      toast.success(`已恢复「${item.title || '未命名文章'}」`, {
        action: { label: '查看文章库', onClick: () => navigate('/articles') },
      })
      await load()
    } catch (e) {
      toast.error(`恢复失败：${apiErrorText(e)}`)
    } finally {
      setBusyId('')
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">回收站</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            删除的文章会先暂存在这里，可随时恢复到文章库，或彻底删除。
          </p>
        </div>
        <Button variant="outline" onClick={() => navigate('/articles')}>
          <FileText /> 返回文章库
        </Button>
      </div>

      {error && (
        <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            重试
          </Button>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40">
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="px-4 py-3 font-medium">标题</th>
                <th className="px-4 py-3 font-medium">作者</th>
                <th className="px-4 py-3 font-medium">字数</th>
                <th className="px-4 py-3 font-medium">删除时间</th>
                <th className="px-4 py-3 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody>
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-14 text-center text-muted-foreground">
                    <Loader2 className="mx-auto size-5 animate-spin" />
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-16 text-center">
                    <div className="flex flex-col items-center gap-3 text-muted-foreground">
                      <Trash2 className="size-8 opacity-35" />
                      回收站是空的
                      <span className="text-xs">在文章库删除的文章会出现在这里</span>
                    </div>
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id} className="border-b last:border-0 hover:bg-muted/25">
                    <td className="max-w-[360px] px-4 py-3">
                      <div className="truncate font-medium">{item.title || '未命名文章'}</div>
                      {item.summary ? (
                        <div className="mt-0.5 truncate text-xs text-muted-foreground">
                          {item.summary}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{item.author || '-'}</td>
                    <td className="px-4 py-3 tabular-nums text-muted-foreground">
                      {item.word_count}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                      {formatDateTime(item.deleted_at)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busyId === item.id}
                          onClick={() => void restore(item)}
                        >
                          {busyId === item.id ? (
                            <Loader2 className="animate-spin" />
                          ) : (
                            <RotateCcw />
                          )}
                          恢复
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          onClick={() => setPurgeTarget(item)}
                        >
                          <Trash2 /> 彻底删除
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {items.length > 0 && (
          <div className="border-t px-4 py-2.5 text-xs text-muted-foreground">
            共 {items.length} 篇已删除文章 · 建议定期清理以释放空间
          </div>
        )}
      </div>

      <ConfirmDialog
        open={!!purgeTarget}
        onOpenChange={(open) => !open && setPurgeTarget(null)}
        title="彻底删除文章"
        description={`「${purgeTarget?.title || '未命名文章'}」将被永久删除，无法恢复。确定继续？`}
        confirmText="彻底删除"
        destructive
        onConfirm={async () => {
          if (!purgeTarget) return
          try {
            await apiPurgeTrash(purgeTarget.id)
            toast.success('已彻底删除')
            await load()
          } catch (e) {
            toast.error(apiErrorText(e))
          }
        }}
      />
    </div>
  )
}
