import { useEffect, useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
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
import type { UploadGroup } from '@/lib/api'

export function ManageGroupsDialog({
  open,
  groups,
  countInGroup,
  onOpenChange,
  onRename,
  onDelete,
}: {
  open: boolean
  groups: UploadGroup[]
  countInGroup: (groupId: string) => number
  onOpenChange: (open: boolean) => void
  onRename: (id: string, name: string) => Promise<boolean>
  onDelete: (id: string) => Promise<boolean>
}) {
  const [editingId, setEditingId] = useState('')
  const [editingName, setEditingName] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState('')

  useEffect(() => {
    if (!open) return
    setEditingId('')
    setEditingName('')
    setConfirmDeleteId('')
  }, [open])

  const handleRename = async (id: string) => {
    const ok = await onRename(id, editingName)
    if (ok) {
      setEditingId('')
      setEditingName('')
    }
  }

  const handleDelete = async (id: string) => {
    const ok = await onDelete(id)
    if (ok) setConfirmDeleteId('')
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>管理分组</DialogTitle>
          <DialogDescription>
            可重命名或删除分组；删除分组不会删除图片，组内图片会移到「未分组」。
          </DialogDescription>
        </DialogHeader>
        {groups.length === 0 ? (
          <div className="rounded-lg border bg-muted/20 py-8 text-center text-sm text-muted-foreground">
            还没有分组，点击上方「新建」创建
          </div>
        ) : (
          <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
            {groups.map((group) => {
              const editing = editingId === group.id
              const confirming = confirmDeleteId === group.id
              return (
                <div
                  key={group.id}
                  className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2"
                >
                  {editing ? (
                    <>
                      <Input
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        maxLength={24}
                        className="h-8 flex-1 text-sm"
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void handleRename(group.id)
                          if (e.key === 'Escape') setEditingId('')
                        }}
                      />
                      <Button
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => void handleRename(group.id)}
                      >
                        保存
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => setEditingId('')}
                      >
                        取消
                      </Button>
                    </>
                  ) : (
                    <>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{group.name}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {countInGroup(group.id)} 张图片
                        </div>
                      </div>
                      {confirming ? (
                        <>
                          <span className="text-xs text-destructive">确认删除？</span>
                          <Button
                            variant="destructive"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={() => void handleDelete(group.id)}
                          >
                            删除
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={() => setConfirmDeleteId('')}
                          >
                            取消
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="size-7"
                            title="重命名分组"
                            onClick={() => {
                              setEditingId(group.id)
                              setEditingName(group.name)
                              setConfirmDeleteId('')
                            }}
                          >
                            <Pencil className="!size-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="size-7 text-destructive hover:text-destructive"
                            title="删除分组"
                            onClick={() => {
                              setConfirmDeleteId(group.id)
                              setEditingId('')
                            }}
                          >
                            <Trash2 className="!size-3.5" />
                          </Button>
                        </>
                      )}
                    </>
                  )}
                </div>
              )
            })}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            关闭
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
