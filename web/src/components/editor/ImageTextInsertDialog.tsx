import { useEffect, useState } from 'react'
import { Check, Images, Loader2 } from 'lucide-react'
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

export function buildImageTextMarkdown(
  item: UploadItem,
  options: { title: string; body: string; position: 'left' | 'right'; ratio: number }
): string {
  const lines = [
    '```ImageText01',
    `image: ${item.url}`,
    `alt: ${altOf(item)
      .replace(/[\r\n]/g, ' ')
      .trim()}`,
    `position: ${options.position}`,
    `ratio: ${options.ratio}`,
  ]
  if (options.title.trim()) lines.push(`title: ${options.title.trim()}`)
  if (options.body.trim()) lines.push(options.body.trim())
  lines.push('```')
  return lines.join('\n')
}

export function ImageTextInsertDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const insertAtCursor = useEditorStore((s) => s.insertAtCursor)
  const [items, setItems] = useState<UploadItem[]>([])
  const [selected, setSelected] = useState('')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [position, setPosition] = useState<'left' | 'right'>('left')
  const [ratio, setRatio] = useState('35')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setSelected('')
    setTitle('')
    setBody('')
    setPosition('left')
    setRatio('35')
    setError('')
    setLoading(true)
    apiListUploads()
      .then((res) => setItems(res.items ?? []))
      .catch((e) => setError(apiErrorText(e)))
      .finally(() => setLoading(false))
  }, [open])

  const selectedItem = items.find((item) => item.name === selected)

  const insert = () => {
    if (!selectedItem) {
      toast.warning('请选择一张图片')
      return
    }
    insertAtCursor(
      buildImageTextMarkdown(selectedItem, {
        title,
        body,
        position,
        ratio: Number(ratio) || 35,
      })
    )
    toast.success('已插入图文混排')
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Images className="size-4 text-primary" /> 插入图文混排
          </DialogTitle>
          <DialogDescription>
            从当前公众号图片库选择一张图片，搭配标题与说明文字；复制到公众号时会自动内嵌本机图片。
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="max-h-52 min-h-[110px] overflow-y-auto rounded-lg border bg-muted/20 p-2">
            {loading ? (
              <div className="flex h-24 items-center justify-center text-muted-foreground">
                <Loader2 className="size-5 animate-spin" />
              </div>
            ) : error ? (
              <div className="flex h-24 items-center justify-center text-sm text-destructive">
                {error}
              </div>
            ) : items.length === 0 ? (
              <div className="flex h-24 items-center justify-center text-sm text-muted-foreground">
                图片库还没有图片，请先上传图片
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                {items.map((item) => {
                  const active = selected === item.name
                  return (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => setSelected(item.name)}
                      title={altOf(item)}
                      className={cn(
                        'relative aspect-[4/3] overflow-hidden rounded-lg border bg-background transition-all',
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
                          'absolute right-1 top-1 flex size-4 items-center justify-center rounded-full border bg-background/90',
                          active
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border text-transparent'
                        )}
                      >
                        <Check className="size-2.5" />
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground/80">图片位置</label>
              <Select
                value={position}
                onValueChange={(value) => setPosition(value as 'left' | 'right')}
              >
                <SelectTrigger className="h-8 text-xs" aria-label="图片位置">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="left">左图右文</SelectItem>
                  <SelectItem value="right">右图左文</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground/80">图片宽度</label>
              <Select value={ratio} onValueChange={setRatio}>
                <SelectTrigger className="h-8 text-xs" aria-label="图片宽度">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="30">30%</SelectItem>
                  <SelectItem value="35">35%</SelectItem>
                  <SelectItem value="40">40%</SelectItem>
                  <SelectItem value="45">45%</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="标题/要点（可选）"
            maxLength={64}
            className="h-8 text-xs"
          />
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="说明文字（可选，支持 Markdown）"
            rows={3}
            maxLength={300}
            className="min-h-16 text-xs"
          />
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button disabled={!selectedItem} onClick={insert}>
            插入图文
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
