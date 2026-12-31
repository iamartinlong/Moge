import { useCallback, useEffect, useState } from 'react'
import { Loader2, Palette, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Badge, Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import {
  apiCreatePreset,
  apiDeletePreset,
  apiErrorText,
  apiListPresets,
  apiUpdatePreset,
  type Preset,
} from '@/lib/api'
import { formatTime } from '@/lib/utils'
import DEFAULT_CSS_CONTENT from '@/assets/example/themes/default/theme-css.txt?raw'

export function PresetsPage() {
  const [items, setItems] = useState<Preset[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<Preset | null>(null)
  const [isNew, setIsNew] = useState(false)
  const [name, setName] = useState('')
  const [css, setCss] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Preset | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setItems(await apiListPresets())
    } catch (e) {
      setError(apiErrorText(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const openCreate = () => {
    setIsNew(true)
    setName('')
    setCss(DEFAULT_CSS_CONTENT)
    setEditing({
      id: '',
      name: '',
      css: '',
      style: {},
      built_in: false,
      created_at: '',
      updated_at: '',
    })
  }

  const openEdit = (preset: Preset) => {
    setIsNew(false)
    setName(preset.name)
    setCss(preset.css)
    setEditing(preset)
  }

  const save = async () => {
    const trimmed = name.trim()
    if (!trimmed) {
      toast.error('请填写方案名称')
      return
    }
    setSaving(true)
    try {
      if (isNew) {
        await apiCreatePreset({ name: trimmed, css, style: {} })
        toast.success('已新建样式方案')
      } else if (editing) {
        await apiUpdatePreset(editing.id, { ...editing, name: trimmed, css })
        toast.success('已保存样式方案')
      }
      setEditing(null)
      await load()
    } catch (e) {
      toast.error(apiErrorText(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">样式方案</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            管理公众号排版使用的自定义 CSS
            方案（全局共享，所有公众号可用），进入排版工作台后可直接切换预览。
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus /> 新建方案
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

      {loading ? (
        <div className="flex h-40 items-center justify-center text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
        </div>
      ) : items.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 py-14 text-sm text-muted-foreground">
          <Palette className="size-8 opacity-40" />
          还没有样式方案
          <Button size="sm" onClick={openCreate}>
            <Plus /> 新建方案
          </Button>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {items.map((preset) => (
            <Card key={preset.id} className="flex flex-col">
              <div className="flex items-start justify-between gap-3 p-5 pb-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="truncate font-semibold">{preset.name}</h2>
                    {preset.built_in && <Badge variant="secondary">内置</Badge>}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    更新于 {formatTime(preset.updated_at)}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => openEdit(preset)}
                    title="编辑"
                  >
                    <Pencil />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={preset.built_in || items.length <= 1}
                    onClick={() => setDeleteTarget(preset)}
                    title={preset.built_in ? '内置方案不可删除' : '删除'}
                    className="text-destructive hover:text-destructive"
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
              <pre className="mx-5 mb-4 max-h-28 overflow-hidden whitespace-pre-wrap rounded-lg bg-muted/60 p-3 font-mono text-[11px] leading-5 text-muted-foreground">
                {preset.css.trim().slice(0, 240) || '/* 暂无 CSS */'}
              </pre>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="flex max-h-[88vh] max-w-2xl flex-col">
          <DialogHeader>
            <DialogTitle>{isNew ? '新建样式方案' : '编辑样式方案'}</DialogTitle>
            <DialogDescription>
              自定义 CSS 会覆盖对应元素的主题样式，可使用 var(--md-primary-color) 引用文章主色。
            </DialogDescription>
          </DialogHeader>
          <div className="flex min-h-0 flex-1 flex-col gap-3">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">方案名称</label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：商务蓝 / 简约黑白"
              />
            </div>
            <div className="flex min-h-0 flex-1 flex-col gap-1.5">
              <label className="text-sm font-medium">CSS 样式</label>
              <Textarea
                value={css}
                onChange={(e) => setCss(e.target.value)}
                spellCheck={false}
                className="min-h-[320px] flex-1 font-mono text-xs leading-5"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)} disabled={saving}>
              取消
            </Button>
            <Button onClick={() => void save()} disabled={saving}>
              {saving && <Loader2 className="animate-spin" />}
              {isNew ? '创建方案' : '保存修改'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除样式方案"
        description={`「${deleteTarget?.name}」将从库中删除，且不可恢复。确定删除？`}
        confirmText="删除"
        destructive
        onConfirm={async () => {
          if (!deleteTarget) return
          try {
            await apiDeletePreset(deleteTarget.id)
            toast.success('已删除样式方案')
            await load()
          } catch (e) {
            toast.error(apiErrorText(e))
          }
        }}
      />
    </div>
  )
}
