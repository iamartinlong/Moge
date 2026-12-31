import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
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
import type { UploadGroup, UploadItem } from '@/lib/api'
import { GroupSelect } from './GroupSelect'
import { NO_GROUP } from './constants'

export function ImageEditDialog({
  item,
  groups,
  onOpenChange,
  onSave,
}: {
  item: UploadItem | null
  groups: UploadGroup[]
  onOpenChange: (open: boolean) => void
  onSave: (patch: { display_name: string; keywords: string; group_id: string }) => Promise<boolean>
}) {
  const [name, setName] = useState('')
  const [keywords, setKeywords] = useState('')
  const [groupId, setGroupId] = useState(NO_GROUP)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!item) return
    setName(item.display_name || item.name)
    setKeywords(item.keywords || '')
    setGroupId(item.group_id || NO_GROUP)
  }, [item])

  const handleSave = async () => {
    if (!item || saving) return
    const trimmed = name.trim()
    if (!trimmed) {
      toast.error('请填写图片名称')
      return
    }
    setSaving(true)
    try {
      const ok = await onSave({
        display_name: trimmed,
        keywords: keywords.trim(),
        group_id: groupId === NO_GROUP ? '' : groupId,
      })
      if (ok) onOpenChange(false)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={!!item} onOpenChange={(open) => !open && !saving && onOpenChange(false)}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>编辑图片</DialogTitle>
          <DialogDescription>
            修改图片显示名称、关键字与所属分组，物理文件与引用地址保持不变。
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium">显示名称</label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              placeholder="输入图片名称"
              autoFocus
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium">
              关键字{' '}
              <span className="font-normal text-muted-foreground">
                （用于搜索，多个用逗号或空格分隔）
              </span>
            </label>
            <Input
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              maxLength={200}
              placeholder="例如：封面, 人物, 春联"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium">所属分组</label>
            <GroupSelect value={groupId} onChange={setGroupId} groups={groups} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            取消
          </Button>
          <Button onClick={() => void handleSave()} disabled={saving}>
            {saving && <Loader2 className="animate-spin" />}
            保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
