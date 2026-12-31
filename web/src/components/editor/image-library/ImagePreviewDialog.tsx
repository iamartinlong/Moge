import { useEffect, useState } from 'react'
import { Copy, Pencil } from 'lucide-react'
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
import type { UploadItem } from '@/lib/api'
import { copyText, formatDateTime } from '@/lib/utils'
import { fileSizeLabel } from './constants'

export function ImagePreviewDialog({
  item,
  groupNameById,
  onOpenChange,
  onEdit,
}: {
  item: UploadItem | null
  groupNameById: Map<string, string>
  onOpenChange: (open: boolean) => void
  onEdit: (item: UploadItem) => void
}) {
  const [dims, setDims] = useState('')

  useEffect(() => {
    setDims('')
  }, [item])

  return (
    <Dialog open={!!item} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl gap-0 p-0">
        <DialogHeader className="border-b px-5 py-4 pr-12">
          <DialogTitle className="truncate text-base">
            {item?.display_name || item?.name}
          </DialogTitle>
          <DialogDescription>
            {item &&
              [
                item.group_id ? groupNameById.get(item.group_id) || '分组' : '未分组',
                fileSizeLabel(item.size),
                formatDateTime(item.created_at),
                dims,
              ]
                .filter(Boolean)
                .join(' · ')}
            {item?.keywords && <span className="mt-1 block truncate">关键字：{item.keywords}</span>}
          </DialogDescription>
        </DialogHeader>
        <div className="checker-bg flex max-h-[68vh] min-h-[220px] items-center justify-center overflow-auto p-5">
          {item && (
            <img
              src={item.url}
              alt={item.display_name || item.name}
              className="max-h-[62vh] min-h-[120px] min-w-[160px] max-w-full rounded-md object-contain shadow-sm"
              onLoad={(e) => {
                const img = e.currentTarget
                setDims(`${img.naturalWidth} × ${img.naturalHeight}`)
              }}
            />
          )}
        </div>
        <DialogFooter className="border-t px-5 py-3">
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              if (!item) return
              try {
                await copyText(`${window.location.origin}${item.url}`)
                toast.success('图片地址已复制')
              } catch {
                toast.error('复制失败')
              }
            }}
          >
            <Copy /> 复制地址
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (!item) return
              onOpenChange(false)
              onEdit(item)
            }}
          >
            <Pencil /> 编辑名称与分组
          </Button>
          <Button size="sm" onClick={() => onOpenChange(false)}>
            关闭
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
