import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { UploadGroup } from '@/lib/api'
import { GroupSelect } from './GroupSelect'
import { NO_GROUP } from './constants'

export function MoveGroupDialog({
  open,
  count,
  groups,
  onOpenChange,
  onConfirm,
}: {
  open: boolean
  count: number
  groups: UploadGroup[]
  onOpenChange: (open: boolean) => void
  onConfirm: (groupId: string) => Promise<boolean>
}) {
  const [groupId, setGroupId] = useState(NO_GROUP)
  const [moving, setMoving] = useState(false)

  useEffect(() => {
    if (open) setGroupId(NO_GROUP)
  }, [open])

  const handleMove = async () => {
    if (moving) return
    setMoving(true)
    try {
      const ok = await onConfirm(groupId === NO_GROUP ? '' : groupId)
      if (ok) onOpenChange(false)
    } finally {
      setMoving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !moving && onOpenChange(false)}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>移动到分组</DialogTitle>
          <DialogDescription>将选中的 {count} 张图片移动到指定分组。</DialogDescription>
        </DialogHeader>
        <GroupSelect value={groupId} onChange={setGroupId} groups={groups} />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={moving}>
            取消
          </Button>
          <Button onClick={() => void handleMove()} disabled={moving}>
            {moving && <Loader2 className="animate-spin" />}
            移动
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
