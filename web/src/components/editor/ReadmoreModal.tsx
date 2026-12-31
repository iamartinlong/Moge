import { useEffect, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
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
import { useEditorStore, type ReadmoreData } from '@/stores/editor'

export function ReadmoreModal({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const readmore = useEditorStore((s) => s.readmore)
  const updateReadmore = useEditorStore((s) => s.updateReadmore)
  const insertAtCursor = useEditorStore((s) => s.insertAtCursor)
  const [draft, setDraft] = useState<ReadmoreData>(readmore)

  useEffect(() => {
    if (open) setDraft(JSON.parse(JSON.stringify(readmore)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const updateRow = (index: number, patch: Partial<{ title: string; url: string }>) => {
    setDraft((prev) => ({
      ...prev,
      data: prev.data.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    }))
  }

  const insert = () => {
    updateReadmore(draft)
    const lines = draft.data
      .filter((row) => row.title.trim())
      .map((row) => `- [${row.title.trim()}](${row.url.trim()})`)
    if (lines.length) {
      insertAtCursor(`---\n\n#### ${draft.name || '推荐阅读'}\n\n${lines.join('\n')}`)
    }
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>推荐阅读</DialogTitle>
          <DialogDescription>维护文末的推荐阅读列表，插入后仍可在正文中继续编辑</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <label className="text-sm font-medium">栏目标题</label>
            <Input
              value={draft.name}
              onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="推荐阅读"
            />
          </div>
          <div className="max-h-[42vh] space-y-2 overflow-y-auto">
            {draft.data.map((row, index) => (
              <div key={index} className="flex gap-2">
                <Input
                  value={row.title}
                  onChange={(e) => updateRow(index, { title: e.target.value })}
                  placeholder="文章标题"
                />
                <Input
                  value={row.url}
                  onChange={(e) => updateRow(index, { url: e.target.value })}
                  placeholder="文章链接"
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="shrink-0 text-destructive hover:text-destructive"
                  onClick={() =>
                    setDraft((prev) => ({ ...prev, data: prev.data.filter((_, i) => i !== index) }))
                  }
                  title="删除"
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setDraft((prev) => ({ ...prev, data: [...prev.data, { title: '', url: '' }] }))
            }
          >
            <Plus /> 添加一条
          </Button>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button onClick={insert}>插入推荐阅读</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
