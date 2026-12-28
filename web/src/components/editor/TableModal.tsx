import { useState } from 'react'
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
import { createTable } from '@/utils/markdown'
import { useEditorStore } from '@/stores/editor'

export function TableModal({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const insertAtCursor = useEditorStore((s) => s.insertAtCursor)
  const [rows, setRows] = useState(3)
  const [cols, setCols] = useState(3)

  const insert = () => {
    const table = createTable({ rows: Math.max(1, rows), cols: Math.max(1, cols), data: {} })
    insertAtCursor(table)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>插入表格</DialogTitle>
          <DialogDescription>生成一个 Markdown 表格并插入到光标位置</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-sm font-medium">行数</label>
            <Input
              type="number"
              min={1}
              max={20}
              value={rows}
              onChange={(e) => setRows(Number(e.target.value) || 1)}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium">列数</label>
            <Input
              type="number"
              min={1}
              max={10}
              value={cols}
              onChange={(e) => setCols(Number(e.target.value) || 1)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button onClick={insert}>插入表格</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
