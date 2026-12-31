import { useEffect, useState } from 'react'
import { Check, Images, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { apiErrorText, apiListUploads, type UploadItem } from '@/lib/api'
import { useEditorStore } from '@/stores/editor'
import { cn } from '@/lib/utils'

function altOf(item: UploadItem): string {
  return (item.display_name || item.name).replace(/\.[^.]+$/, '')
}

export function buildGalleryMarkdown(items: UploadItem[], mode: 'swipe' | 'vertical'): string {
  const lines = items.map((item) => {
    const alt = altOf(item)
      .replace(/[\\[\]\n]/g, ' ')
      .replace(/\n/g, ' ')
      .trim()
    return `![${alt}](${item.url})`
  })
  return ['```Gallery01', `mode: ${mode}`, ...lines, '```'].join('\n')
}

export function GalleryInsertDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const insertAtCursor = useEditorStore((s) => s.insertAtCursor)
  const [items, setItems] = useState<UploadItem[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [mode, setMode] = useState<'swipe' | 'vertical'>('swipe')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setSelected([])
    setMode('swipe')
    setError('')
    setLoading(true)
    apiListUploads()
      .then((res) => setItems(res.items ?? []))
      .catch((e) => setError(apiErrorText(e)))
      .finally(() => setLoading(false))
  }, [open])

  const toggle = (name: string) => {
    setSelected((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]
    )
  }

  const selectedItems = items.filter((item) => selected.includes(item.name))

  const insert = () => {
    if (selectedItems.length < 2) {
      toast.warning('请至少选择两张图片')
      return
    }
    insertAtCursor(buildGalleryMarkdown(selectedItems, mode))
    toast.success(
      `已插入图片画廊（${selectedItems.length} 张 · ${mode === 'swipe' ? '左右滑动' : '竖排显示'}）`
    )
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Images className="size-4 text-primary" /> 插入图片画廊
          </DialogTitle>
          <DialogDescription>
            从当前公众号图片库选择至少两张图片，插入可左右滑动或竖排展示的画廊组件；复制到公众号时会自动内嵌本机图片。
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-muted-foreground">
            已选 {selectedItems.length} 张 · 点击图片选择/取消
          </div>
          <Select value={mode} onValueChange={(value) => setMode(value as 'swipe' | 'vertical')}>
            <SelectTrigger className="h-8 w-[150px] text-xs" aria-label="画廊排布方式">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="swipe">左右滑动</SelectItem>
              <SelectItem value="vertical">竖排显示</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="max-h-[52vh] min-h-[140px] overflow-y-auto rounded-lg border bg-muted/20 p-2">
          {loading ? (
            <div className="flex h-40 items-center justify-center text-muted-foreground">
              <Loader2 className="size-5 animate-spin" />
            </div>
          ) : error ? (
            <div className="flex h-40 items-center justify-center text-sm text-destructive">
              {error}
            </div>
          ) : items.length === 0 ? (
            <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">
              图片库还没有图片，请先上传图片
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {items.map((item) => {
                const active = selected.includes(item.name)
                return (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => toggle(item.name)}
                    title={altOf(item)}
                    className={cn(
                      'group relative aspect-[4/3] overflow-hidden rounded-lg border bg-background transition-all',
                      active
                        ? 'border-primary ring-2 ring-primary/30'
                        : 'border-border hover:border-primary/40'
                    )}
                  >
                    <img
                      src={item.url}
                      alt={altOf(item)}
                      loading="lazy"
                      className="size-full object-cover"
                    />
                    <span
                      className={cn(
                        'absolute right-1.5 top-1.5 flex size-5 items-center justify-center rounded-full border bg-background/90',
                        active
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border text-transparent'
                      )}
                    >
                      <Check className="size-3" />
                    </span>
                    <span className="absolute inset-x-0 bottom-0 truncate bg-black/50 px-1.5 py-1 text-left text-[10px] text-white">
                      {altOf(item)}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button disabled={selectedItems.length < 2} onClick={insert}>
            插入画廊
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
