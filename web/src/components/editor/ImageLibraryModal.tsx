import { Images } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useEditorStore } from '@/stores/editor'
import { ImageLibraryManager } from './image-library/ImageLibraryManager'

export { ImageLibraryManager } from './image-library/ImageLibraryManager'

export function ImageLibraryModal({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const insertAtCursor = useEditorStore((s) => s.insertAtCursor)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl p-0">
        <DialogHeader className="border-b px-5 py-4">
          <DialogTitle className="flex items-center gap-2">
            <Images className="size-4 text-primary" /> 素材与图片库
          </DialogTitle>
          <DialogDescription>
            上传图片后点击「插入」写到光标位置。复制到公众号时会自动把本机图片转为内嵌数据，粘贴后无需再次上传。
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[64vh] overflow-y-auto p-5">
          <ImageLibraryManager
            onInsert={(item) => {
              const alt = (item.display_name || item.name).replace(/\.[^.]+$/, '')
              insertAtCursor(`![${alt}](${item.url})`)
              toast.success('已插入图片到正文')
              onOpenChange(false)
            }}
          />
        </div>
        <div className="flex items-center justify-between border-t px-5 py-3 text-xs text-muted-foreground">
          <span>点击图片即可插入到光标位置</span>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            关闭
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
