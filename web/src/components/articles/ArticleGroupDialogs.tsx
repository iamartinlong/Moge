import { useEffect, useState } from 'react'
import { FolderPlus, Pencil, Trash2 } from 'lucide-react'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { ArticleGroup, ArticleMeta } from '@/lib/api'

const UNGROUPED_VALUE = '__none__'

export function ManageArticleGroupsDialog({
  open,
  groups,
  onOpenChange,
  onCreate,
  onRename,
  onDelete,
}: {
  open: boolean
  groups: ArticleGroup[]
  onOpenChange: (open: boolean) => void
  onCreate: (name: string) => Promise<boolean>
  onRename: (id: string, name: string) => Promise<boolean>
  onDelete: (id: string) => Promise<boolean>
}) {
  const [newName, setNewName] = useState('')
  const [creating, setCreating] = useState(false)
  const [editingId, setEditingId] = useState('')
  const [editingName, setEditingName] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState('')

  useEffect(() => {
    if (!open) return
    setNewName('')
    setCreating(false)
    setEditingId('')
    setEditingName('')
    setConfirmDeleteId('')
  }, [open])

  const handleCreate = async () => {
    if (!newName.trim() || creating) return
    setCreating(true)
    try {
      const ok = await onCreate(newName)
      if (ok) setNewName('')
    } finally {
      setCreating(false)
    }
  }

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
          <DialogTitle>管理文章分组</DialogTitle>
          <DialogDescription>
            可新建、重命名或删除分组；删除分组不会删除文章，组内文章会移到「未分组」。
          </DialogDescription>
        </DialogHeader>

        <div className="flex gap-2">
          <Input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="新分组名称（1-24 字）"
            maxLength={24}
            className="h-8 flex-1 text-sm"
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleCreate()
            }}
          />
          <Button
            size="sm"
            className="h-8 px-3 text-xs"
            disabled={!newName.trim() || creating}
            onClick={() => void handleCreate()}
          >
            <FolderPlus />
            新建
          </Button>
        </div>

        {groups.length === 0 ? (
          <div className="rounded-lg border bg-muted/20 py-8 text-center text-sm text-muted-foreground">
            还没有分组，输入名称创建第一个分组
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
                          {group.count} 篇文章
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
                            aria-label={`重命名分组 ${group.name}`}
                            onClick={() => {
                              setEditingId(group.id)
                              setEditingName(group.name)
                              setConfirmDeleteId('')
                            }}
                          >
                            <Pencil />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="size-7 text-destructive hover:text-destructive"
                            title="删除分组"
                            aria-label={`删除分组 ${group.name}`}
                            onClick={() => {
                              setConfirmDeleteId(group.id)
                              setEditingId('')
                            }}
                          >
                            <Trash2 />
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
      </DialogContent>
    </Dialog>
  )
}

export function MoveArticleGroupDialog({
  articles,
  groups,
  onOpenChange,
  onMove,
}: {
  articles: ArticleMeta[]
  groups: ArticleGroup[]
  onOpenChange: (open: boolean) => void
  onMove: (ids: string[], groupName: string) => Promise<boolean>
}) {
  const [value, setValue] = useState(UNGROUPED_VALUE)
  const [busy, setBusy] = useState(false)
  const first = articles[0]

  useEffect(() => {
    if (articles.length === 0) return
    const matched = groups.find((group) => group.name === first.group)
    setValue(matched?.id ?? UNGROUPED_VALUE)
    setBusy(false)
  }, [articles.length, first?.group, groups])

  const submit = async () => {
    if (articles.length === 0 || busy) return
    const groupName =
      value === UNGROUPED_VALUE ? '' : (groups.find((group) => group.id === value)?.name ?? '')
    setBusy(true)
    try {
      const ok = await onMove(
        articles.map((item) => item.id),
        groupName
      )
      if (ok) onOpenChange(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={articles.length > 0} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{articles.length > 1 ? '批量设置分组' : '设置文章分组'}</DialogTitle>
          <DialogDescription>
            {articles.length > 1
              ? `已选 ${articles.length} 篇文章将移动到所选分组。`
              : `「${first?.title || '未命名文章'}」将移动到所选分组。`}
          </DialogDescription>
        </DialogHeader>
        <Select value={value} onValueChange={setValue}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={UNGROUPED_VALUE}>未分组</SelectItem>
            {groups.map((group) => (
              <SelectItem key={group.id} value={group.id}>
                {group.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button disabled={busy} onClick={() => void submit()}>
            {busy ? '保存中…' : '保存'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
