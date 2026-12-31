import { useEffect, useRef } from 'react'
import { ClipboardCopy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

export function ManualCopyDialog({
  open,
  html,
  onOpenChange,
}: {
  open: boolean
  html: string
  onOpenChange: (open: boolean) => void
}) {
  const contentRef = useRef<HTMLDivElement | null>(null)

  const selectAll = () => {
    const el = contentRef.current
    if (!el) return
    const range = document.createRange()
    range.selectNodeContents(el)
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
  }

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(selectAll, 80)
    return () => window.clearTimeout(timer)
  }, [open, html])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ClipboardCopy className="size-4 text-primary" /> 手动复制排版内容
          </DialogTitle>
          <DialogDescription>
            浏览器阻止了自动写入剪贴板。下方内容已自动选中，请按 Ctrl/⌘ + C
            复制，然后到公众号后台粘贴。
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[52vh] overflow-y-auto rounded-lg border bg-white p-3">
          <div
            ref={contentRef}
            contentEditable
            suppressContentEditableWarning
            className="preview-paper text-sm outline-none"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={selectAll}>
            全选内容
          </Button>
          <Button onClick={() => onOpenChange(false)}>关闭</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
