import { useEffect, useId, useRef, useState } from 'react'
import { ImagePlus, Loader2, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'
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
import { AccountAvatar } from '@/components/account/AccountAvatar'
import { useAccountStore } from '@/stores/account'
import { apiErrorText, type Account } from '@/lib/api'
import { cn } from '@/lib/utils'

const COLOR_SWATCHES = [
  '#0f766e',
  '#0369a1',
  '#4f46e5',
  '#7c3aed',
  '#be123c',
  '#c2410c',
  '#b45309',
  '#4d7c0f',
  '#475569',
]

export function AccountDialog({
  open,
  onOpenChange,
  account,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  account: Account | null
  onSaved?: (account: Account) => void
}) {
  const isEdit = !!account
  const createAccount = useAccountStore((s) => s.createAccount)
  const updateAccount = useAccountStore((s) => s.updateAccount)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const inputId = useId()

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [color, setColor] = useState(COLOR_SWATCHES[0])
  const [avatar, setAvatar] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(account?.name || '')
    setDescription(account?.description || '')
    setColor(account?.color || COLOR_SWATCHES[0])
    setAvatar(account?.avatar || '')
    setFile(null)
    setPreviewUrl(account?.avatar || '')
  }, [open, account])

  useEffect(() => {
    if (!file) return
    const url = URL.createObjectURL(file)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const save = async () => {
    const trimmed = name.trim()
    if (!trimmed) {
      toast.error('请填写公众号名称')
      return
    }
    if (Array.from(trimmed).length > 32) {
      toast.error('公众号名称最多 32 个字')
      return
    }
    setSaving(true)
    try {
      const input = {
        name: trimmed,
        description: description.trim(),
        color,
        avatar: file ? avatar : previewUrl,
      }
      const saved =
        isEdit && account
          ? await updateAccount(account.id, input, file)
          : await createAccount(input, file)
      toast.success(isEdit ? '公众号信息已保存' : `已创建并切换到「${saved.name}」`)
      onOpenChange(false)
      onSaved?.(saved)
    } catch (e) {
      toast.error(apiErrorText(e))
    } finally {
      setSaving(false)
    }
  }

  const previewAccount = {
    name: name.trim() || account?.name || '公',
    color,
    avatar: previewUrl,
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? '编辑公众号' : '新建公众号'}</DialogTitle>
          <DialogDescription>
            每个公众号拥有独立的文章、回收站与图片库；样式方案与设置全局共享。
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-lg border bg-muted/20 p-3">
            <AccountAvatar account={previewAccount} className="size-12 rounded-xl text-base" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{name.trim() || '公众号名称'}</div>
              <div className="mt-0.5 truncate text-xs text-muted-foreground">
                {description.trim() || '暂无简介'}
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/gif,image/webp"
                className="hidden"
                onChange={(e) => {
                  const picked = e.target.files?.[0] || null
                  e.target.value = ''
                  if (picked) setFile(picked)
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload /> 上传头像
              </Button>
              {previewUrl && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-muted-foreground"
                  onClick={() => {
                    setFile(null)
                    setAvatar('')
                    setPreviewUrl('')
                  }}
                >
                  <Trash2 /> 移除
                </Button>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor={`${inputId}-name`} className="text-sm font-medium">
              公众号名称
            </label>
            <Input
              id={`${inputId}-name`}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：有颜设计"
              maxLength={32}
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor={`${inputId}-desc`} className="text-sm font-medium">
              简介 <span className="font-normal text-muted-foreground">（可选）</span>
            </label>
            <Textarea
              id={`${inputId}-desc`}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="一句话描述这个公众号的定位"
              rows={2}
              maxLength={200}
            />
          </div>

          <div className="space-y-2">
            <div className="text-sm font-medium">头像底色</div>
            <div className="flex flex-wrap items-center gap-2">
              {COLOR_SWATCHES.map((item) => (
                <button
                  key={item}
                  type="button"
                  title={item}
                  aria-label={`选择底色 ${item}`}
                  onClick={() => setColor(item)}
                  className={cn(
                    'size-7 rounded-lg border-2 transition-transform hover:scale-105',
                    color.toLowerCase() === item
                      ? 'border-foreground ring-2 ring-ring/40'
                      : 'border-transparent'
                  )}
                  style={{ backgroundColor: item }}
                />
              ))}
              <label
                className="relative flex size-7 cursor-pointer items-center justify-center overflow-hidden rounded-lg border bg-muted text-muted-foreground"
                title="自定义底色"
              >
                <ImagePlus className="size-3.5" />
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="absolute inset-0 cursor-pointer opacity-0"
                />
              </label>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            取消
          </Button>
          <Button onClick={() => void save()} disabled={saving}>
            {saving && <Loader2 className="animate-spin" />}
            {isEdit ? '保存' : '创建并切换'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
