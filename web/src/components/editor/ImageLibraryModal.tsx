import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CheckCheck,
  CirclePlus,
  Copy,
  FolderInput,
  Images,
  Loader2,
  MoreHorizontal,
  Pencil,
  Search,
  Settings2,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Checkbox } from '@/components/ui/primitives'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import {
  apiBatchDeleteUploads,
  apiCreateUploadGroup,
  apiDeleteUpload,
  apiDeleteUploadGroup,
  apiErrorText,
  apiListUploadGroups,
  apiListUploads,
  apiMoveUploads,
  apiRenameUploadGroup,
  apiUpdateUpload,
  apiUploadImage,
  type UploadGroup,
  type UploadItem,
} from '@/lib/api'
import { cn, copyText, formatDateTime, formatTimeAgo } from '@/lib/utils'
import { useEditorStore } from '@/stores/editor'

const UNGROUPED = '__ungrouped__'
const NO_GROUP = '__none__'

function fileSizeLabel(size: number) {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / 1024 / 1024).toFixed(2)} MB`
}

function GroupSelect({
  value,
  onChange,
  groups,
  className,
}: {
  value: string
  onChange: (value: string) => void
  groups: UploadGroup[]
  className?: string
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className={cn('rounded-md', className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NO_GROUP}>未分组</SelectItem>
        {groups.map((group) => (
          <SelectItem key={group.id} value={group.id}>
            {group.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function ImageLibraryManager({
  onInsert,
  className,
  showHeader = false,
}: {
  onInsert?: (item: UploadItem) => void
  className?: string
  showHeader?: boolean
}) {
  const [items, setItems] = useState<UploadItem[]>([])
  const [groups, setGroups] = useState<UploadGroup[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [activeGroup, setActiveGroup] = useState('all')
  const [search, setSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [selected, setSelected] = useState<string[]>([])
  const [deleteTargets, setDeleteTargets] = useState<UploadItem[]>([])
  const inputRef = useRef<HTMLInputElement | null>(null)
  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const searchWrapRef = useRef<HTMLDivElement | null>(null)

  const [editTarget, setEditTarget] = useState<UploadItem | null>(null)
  const [editName, setEditName] = useState('')
  const [editKeywords, setEditKeywords] = useState('')
  const [editGroupId, setEditGroupId] = useState(NO_GROUP)
  const [savingEdit, setSavingEdit] = useState(false)

  const [actionsOpen, setActionsOpen] = useState<string | null>(null)
  const [inlineName, setInlineName] = useState<{ name: string; value: string } | null>(null)
  const [savingInline, setSavingInline] = useState(false)
  const [preview, setPreview] = useState<UploadItem | null>(null)
  const [previewDims, setPreviewDims] = useState('')

  const [moveOpen, setMoveOpen] = useState(false)
  const [moveGroupId, setMoveGroupId] = useState(NO_GROUP)
  const [moving, setMoving] = useState(false)

  const [newGroupOpen, setNewGroupOpen] = useState(false)
  const [newGroupName, setNewGroupName] = useState('')
  const [creatingGroup, setCreatingGroup] = useState(false)

  const [manageOpen, setManageOpen] = useState(false)
  const [editingGroupId, setEditingGroupId] = useState('')
  const [editingGroupName, setEditingGroupName] = useState('')
  const [confirmDeleteGroupId, setConfirmDeleteGroupId] = useState('')

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    setError('')
    try {
      const [uploads, groupList] = await Promise.all([apiListUploads(), apiListUploadGroups()])
      const nextItems = uploads.items ?? []
      setItems(nextItems)
      setGroups(groupList)
      setSelected((prev) => prev.filter((name) => nextItems.some((item) => item.name === name)))
    } catch (e) {
      setError(apiErrorText(e))
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!searchOpen) return
    const timer = setTimeout(() => searchInputRef.current?.focus(), 140)
    return () => clearTimeout(timer)
  }, [searchOpen])

  useEffect(() => {
    if (!searchOpen) return
    const onPointerDown = (e: PointerEvent) => {
      if (!searchWrapRef.current || searchWrapRef.current.contains(e.target as Node)) return
      // 失去焦点时如果已有搜索内容，保持展开状态与搜索结果不变
      if (!search.trim()) closeSearch()
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [searchOpen, search])

  const closeSearch = () => {
    setSearchOpen(false)
    setSearch('')
  }

  const searchControl = (
    <div
      ref={searchWrapRef}
      onBlur={(e) => {
        if (searchWrapRef.current?.contains(e.relatedTarget as Node | null)) return
        if (!search.trim()) closeSearch()
      }}
      className={cn(
        'relative flex h-8 shrink-0 items-center overflow-hidden rounded-lg border transition-all duration-300 ease-out',
        searchOpen
          ? 'border-input bg-transparent shadow-xs focus-within:ring-2 focus-within:ring-ring/50 ' +
              (showHeader ? 'w-64' : 'w-44')
          : 'w-8 border-transparent hover:bg-accent'
      )}
    >
      <button
        type="button"
        className="flex size-8 shrink-0 items-center justify-center text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none"
        title={searchOpen ? '收起搜索' : '搜索图片'}
        aria-label={searchOpen ? '收起搜索' : '搜索图片'}
        aria-expanded={searchOpen}
        onClick={() => {
          if (searchOpen) closeSearch()
          else setSearchOpen(true)
        }}
      >
        <Search className="size-3.5" />
      </button>
      <input
        ref={searchInputRef}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') closeSearch()
        }}
        placeholder="搜索图片名称或关键字…"
        maxLength={100}
        tabIndex={searchOpen ? 0 : -1}
        className={cn(
          'h-full min-w-0 flex-1 bg-transparent pr-7 text-xs text-foreground outline-none placeholder:text-muted-foreground transition-opacity duration-200',
          searchOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
        )}
      />
      {searchOpen && search && (
        <button
          type="button"
          className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
          title="清除搜索"
          onClick={() => {
            setSearch('')
            searchInputRef.current?.focus()
          }}
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  )

  useEffect(() => {
    if (
      activeGroup !== 'all' &&
      activeGroup !== UNGROUPED &&
      !groups.some((group) => group.id === activeGroup)
    ) {
      setActiveGroup('all')
    }
  }, [groups, activeGroup])

  const currentUploadGroupId = activeGroup !== 'all' && activeGroup !== UNGROUPED ? activeGroup : ''

  const uploadFiles = async (files: FileList | File[]) => {
    const list = Array.from(files)
    if (!list.length) return
    setUploading(true)
    let success = 0
    for (const file of list) {
      try {
        await apiUploadImage(file, currentUploadGroupId)
        success++
      } catch (e) {
        toast.error(`${file.name} 上传失败：${apiErrorText(e)}`)
      }
    }
    setUploading(false)
    if (success > 0) {
      toast.success(`已上传 ${success} 张图片`)
      await load(true)
    }
  }

  const groupNameById = useMemo(() => new Map(groups.map((g) => [g.id, g.name])), [groups])
  const ungroupedCount = useMemo(() => items.filter((item) => !item.group_id).length, [items])
  const countInGroup = useCallback(
    (groupId: string) => items.filter((item) => item.group_id === groupId).length,
    [items]
  )
  const visibleItems = useMemo(() => {
    if (activeGroup === 'all') return items
    if (activeGroup === UNGROUPED) return items.filter((item) => !item.group_id)
    return items.filter((item) => item.group_id === activeGroup)
  }, [items, activeGroup])

  const searchTokens = useMemo(
    () => search.trim().toLowerCase().split(/\s+/).filter(Boolean),
    [search]
  )
  const matchedItems = useMemo(() => {
    if (!searchTokens.length) return visibleItems
    return visibleItems.filter((item) => {
      const haystack =
        `${item.display_name || ''} ${item.name} ${item.keywords || ''}`.toLowerCase()
      return searchTokens.every((token) => haystack.includes(token))
    })
  }, [visibleItems, searchTokens])

  const allVisibleSelected =
    matchedItems.length > 0 && matchedItems.every((item) => selected.includes(item.name))

  const toggleSelect = (name: string) => {
    setSelected((prev) => (prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]))
  }

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleNames = new Set(matchedItems.map((item) => item.name))
      setSelected((prev) => prev.filter((name) => !visibleNames.has(name)))
    } else {
      setSelected((prev) =>
        Array.from(new Set([...prev, ...matchedItems.map((item) => item.name)]))
      )
    }
  }

  const switchGroup = (next: string) => {
    setActiveGroup(next)
    setSelected([])
    setActionsOpen(null)
  }

  const openEdit = (item: UploadItem) => {
    setEditTarget(item)
    setEditName(item.display_name || item.name)
    setEditKeywords(item.keywords || '')
    setEditGroupId(item.group_id || NO_GROUP)
  }

  const openPreview = (item: UploadItem) => {
    setPreview(item)
    setPreviewDims('')
  }

  const commitInlineName = async () => {
    if (!inlineName || savingInline) return
    const target = inlineName.name
    const trimmed = inlineName.value.trim()
    if (!trimmed) {
      toast.error('图片名称不能为空')
      setInlineName(null)
      return
    }
    const original = items.find((item) => item.name === target)
    if (trimmed === (original?.display_name || original?.name)) {
      setInlineName(null)
      return
    }
    setSavingInline(true)
    try {
      const updated = await apiUpdateUpload(target, { display_name: trimmed })
      setItems((prev) => prev.map((item) => (item.name === target ? updated : item)))
      if (preview?.name === target) setPreview(updated)
      setInlineName(null)
    } catch (e) {
      toast.error(apiErrorText(e))
    } finally {
      setSavingInline(false)
    }
  }

  const saveEdit = async () => {
    if (!editTarget) return
    const trimmed = editName.trim()
    if (!trimmed) {
      toast.error('请填写图片名称')
      return
    }
    setSavingEdit(true)
    try {
      await apiUpdateUpload(editTarget.name, {
        display_name: trimmed,
        group_id: editGroupId === NO_GROUP ? '' : editGroupId,
        keywords: editKeywords.trim(),
      })
      toast.success('图片信息已保存')
      setEditTarget(null)
      await load(true)
    } catch (e) {
      toast.error(apiErrorText(e))
    } finally {
      setSavingEdit(false)
    }
  }

  const openMoveSelected = () => {
    if (!selected.length) return
    setMoveGroupId(NO_GROUP)
    setMoveOpen(true)
  }

  const moveSelected = async () => {
    if (!selected.length) return
    setMoving(true)
    try {
      const res = await apiMoveUploads(selected, moveGroupId === NO_GROUP ? '' : moveGroupId)
      toast.success(`已移动 ${res.moved} 张图片`)
      setMoveOpen(false)
      setSelected([])
      await load(true)
    } catch (e) {
      toast.error(apiErrorText(e))
    } finally {
      setMoving(false)
    }
  }

  const createGroup = async () => {
    const name = newGroupName.trim()
    if (!name) {
      toast.error('请填写分组名称')
      return
    }
    setCreatingGroup(true)
    try {
      const created = await apiCreateUploadGroup(name)
      toast.success(`已新建分组「${created.name}」`)
      setNewGroupOpen(false)
      setNewGroupName('')
      await load(true)
      setActiveGroup(created.id)
      setSelected([])
    } catch (e) {
      toast.error(apiErrorText(e))
    } finally {
      setCreatingGroup(false)
    }
  }

  const saveGroupRename = async (id: string) => {
    const name = editingGroupName.trim()
    if (!name) {
      toast.error('请填写分组名称')
      return
    }
    try {
      await apiRenameUploadGroup(id, name)
      toast.success('分组已重命名')
      setEditingGroupId('')
      setEditingGroupName('')
      await load(true)
    } catch (e) {
      toast.error(apiErrorText(e))
    }
  }

  const deleteGroup = async (id: string) => {
    try {
      await apiDeleteUploadGroup(id)
      toast.success('已删除分组，组内图片已移到未分组')
      setConfirmDeleteGroupId('')
      if (activeGroup === id) setActiveGroup('all')
      await load(true)
    } catch (e) {
      toast.error(apiErrorText(e))
    }
  }

  const tabButton = (key: string, label: string, count: number) => (
    <button
      key={key}
      type="button"
      onClick={() => switchGroup(key)}
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1 text-xs transition-colors',
        activeGroup === key
          ? 'border-primary/60 bg-primary/10 font-medium text-primary'
          : 'border-transparent text-muted-foreground hover:bg-muted hover:text-foreground'
      )}
    >
      <span>{label}</span>
      <span className="tabular-nums opacity-75">({count})</span>
    </button>
  )

  return (
    <div className={cn('relative space-y-4', className)}>
      {showHeader && (
        <div className="flex items-center gap-1.5">
          <span className="flex shrink-0 items-center gap-2 text-sm font-medium">
            <Images className="size-4 text-primary" /> 全部素材
          </span>
          {searchControl}
          {search.trim() && (
            <span className="whitespace-nowrap text-xs text-muted-foreground">
              找到 {matchedItems.length} 张
            </span>
          )}
        </div>
      )}

      {/* 分组标签栏 */}
      <div className="flex items-center gap-2">
        <span className="shrink-0 text-xs font-medium text-muted-foreground">分组</span>
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {tabButton('all', '全部图片', items.length)}
          {tabButton(UNGROUPED, '未分组', ungroupedCount)}
          {groups.map((group) => tabButton(group.id, group.name, countInGroup(group.id)))}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {!showHeader && searchControl}
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={() => {
              setNewGroupName('')
              setNewGroupOpen(true)
            }}
          >
            <CirclePlus className="!size-3.5" /> 新建
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={() => {
              setEditingGroupId('')
              setConfirmDeleteGroupId('')
              setManageOpen(true)
            }}
          >
            <Settings2 className="!size-3.5" /> 管理
          </Button>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            重试
          </Button>
        </div>
      )}

      {loading ? (
        <div className="flex h-32 items-center justify-center text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
        </div>
      ) : (
        <>
          <div
            className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5"
            onDragOver={(e) => {
              e.preventDefault()
              setDragOver(true)
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragOver(false)
            }}
            onDrop={(e) => {
              e.preventDefault()
              setDragOver(false)
              if (e.dataTransfer.files?.length) void uploadFiles(e.dataTransfer.files)
            }}
          >
            <div
              className={cn(
                'relative flex h-full flex-col items-center justify-center rounded-xl border-2 border-dashed bg-muted/20 text-center transition-colors',
                dragOver && 'border-primary bg-primary/5'
              )}
            >
              <div className="invisible aspect-square w-full" aria-hidden="true" />
              <input
                ref={inputRef}
                type="file"
                accept="image/png,image/jpeg,image/gif,image/webp"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) void uploadFiles(e.target.files)
                  e.target.value = ''
                }}
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => inputRef.current?.click()}
                className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-lg p-3 outline-none transition-colors hover:bg-primary/5 focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-wait"
                title="上传图片"
              >
                <span className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
                  {uploading ? (
                    <Loader2 className="size-5 animate-spin" />
                  ) : (
                    <Upload className="size-5" />
                  )}
                </span>
                <span className="text-sm font-medium">{uploading ? '正在上传…' : '上传图片'}</span>
                <span className="text-[11px] leading-4 text-muted-foreground">
                  点击选择，或拖拽图片到此
                  <br />
                  PNG / JPG / GIF / WEBP · ≤ 10MB
                </span>
                {currentUploadGroupId && (
                  <span className="max-w-full truncate text-[11px] text-primary">
                    上传到「{groupNameById.get(currentUploadGroupId) || '分组'}」
                  </span>
                )}
              </button>
            </div>

            {matchedItems.map((item) => {
              const isSelected = selected.includes(item.name)
              const groupName = item.group_id ? groupNameById.get(item.group_id) : ''
              return (
                <div
                  key={item.name}
                  className={cn(
                    'group flex flex-col overflow-hidden rounded-xl border bg-card shadow-xs transition-shadow hover:shadow-md',
                    isSelected && 'border-primary ring-2 ring-primary/25'
                  )}
                  onMouseLeave={() => {
                    if (actionsOpen === item.name) setActionsOpen(null)
                  }}
                >
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => (onInsert ? onInsert(item) : openPreview(item))}
                      className="checker-bg relative block aspect-square w-full overflow-hidden"
                      title={onInsert ? '点击插入到正文' : '点击预览图片'}
                    >
                      <img
                        src={item.url}
                        alt={item.display_name || item.name}
                        loading="lazy"
                        className="size-full object-contain transition-transform duration-200 group-hover:scale-105"
                      />
                      <span className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity group-hover:opacity-100">
                        <span className="rounded-full bg-white px-3 py-1 text-xs font-medium text-zinc-900 shadow">
                          {onInsert ? '插入正文' : '点击预览'}
                        </span>
                      </span>
                    </button>
                    <span
                      className="absolute left-2 top-2 z-10 flex items-center"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={() => toggleSelect(item.name)}
                        aria-label={`选择图片 ${item.display_name || item.name}`}
                        className="border-white/90 bg-white/90 shadow-sm data-[state=checked]:border-primary data-[state=checked]:bg-primary"
                      />
                    </span>
                    {groupName && activeGroup === 'all' && (
                      <span className="pointer-events-none absolute right-2 top-2 max-w-[70%] truncate rounded-full bg-black/55 px-2 py-0.5 text-[10px] text-white">
                        {groupName}
                      </span>
                    )}
                  </div>
                  <div className="border-t px-2 py-1.5">
                    <div className="min-w-0">
                      {inlineName?.name === item.name ? (
                        <Input
                          value={inlineName.value}
                          onChange={(e) =>
                            setInlineName({ name: item.name, value: e.target.value })
                          }
                          maxLength={100}
                          disabled={savingInline}
                          autoFocus
                          className="h-6 min-h-6 w-full rounded px-1 py-0 text-[11px] font-medium leading-4"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              e.currentTarget.blur()
                            } else if (e.key === 'Escape') {
                              e.preventDefault()
                              setInlineName(null)
                            }
                          }}
                          onBlur={() => void commitInlineName()}
                          onClick={(e) => e.stopPropagation()}
                        />
                      ) : (
                        <button
                          type="button"
                          className="flex h-6 w-full items-center rounded px-1 text-left text-[11px] font-medium leading-4 hover:bg-muted"
                          title={
                            item.keywords
                              ? `${item.display_name || item.name} · 关键字：${item.keywords} · 点击重命名`
                              : '点击重命名'
                          }
                          onClick={() =>
                            setInlineName({
                              name: item.name,
                              value: item.display_name || item.name,
                            })
                          }
                        >
                          <span className="truncate">{item.display_name || item.name}</span>
                        </button>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-1">
                      <div
                        className="min-w-0 flex-1 truncate px-1 text-[10px] leading-4 text-muted-foreground"
                        title={`${formatDateTime(item.created_at)} · ${fileSizeLabel(item.size)}`}
                      >
                        {fileSizeLabel(item.size)} · {formatTimeAgo(item.created_at)}
                      </div>
                      <div className="flex shrink-0 items-center">
                        {actionsOpen !== item.name && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="size-7 text-muted-foreground group-hover:hidden group-focus-within:hidden"
                            title="更多操作"
                            aria-label={`更多操作 ${item.display_name || item.name}`}
                            onClick={() => setActionsOpen(item.name)}
                          >
                            <MoreHorizontal className="!size-4" />
                          </Button>
                        )}
                        <div
                          className={cn(
                            'items-center',
                            actionsOpen === item.name
                              ? 'flex'
                              : 'hidden group-hover:flex group-focus-within:flex'
                          )}
                        >
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="size-7"
                            title="复制图片地址"
                            onClick={async () => {
                              setActionsOpen(null)
                              try {
                                await copyText(`${window.location.origin}${item.url}`)
                                toast.success('图片地址已复制')
                              } catch {
                                toast.error('复制失败')
                              }
                            }}
                          >
                            <Copy className="!size-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="size-7"
                            title="重命名 / 修改分组"
                            onClick={() => {
                              setActionsOpen(null)
                              openEdit(item)
                            }}
                          >
                            <Pencil className="!size-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="size-7 text-destructive hover:text-destructive"
                            title="删除图片"
                            onClick={() => {
                              setActionsOpen(null)
                              setDeleteTargets([item])
                            }}
                          >
                            <Trash2 className="!size-3.5" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
          {visibleItems.length === 0 && items.length > 0 && (
            <div className="text-center text-xs text-muted-foreground">
              当前分组暂无图片，可上传或从其他分组移入
            </div>
          )}
          {visibleItems.length > 0 && matchedItems.length === 0 && (
            <div className="text-center text-xs text-muted-foreground">
              没有找到匹配「{search.trim()}」的图片
            </div>
          )}
        </>
      )}

      {/* 选中状态浮动条 */}
      {selected.length > 0 && (
        <div
          className={cn(
            onInsert
              ? 'sticky bottom-2 z-30 mx-auto mt-2 w-fit'
              : 'pointer-events-none absolute inset-x-0 -top-1 z-30 flex justify-center'
          )}
        >
          <div
            className={cn(
              'selection-bar-in flex max-w-[calc(100vw-2rem)] items-center gap-2 overflow-x-auto rounded-xl border bg-popover px-3 py-2 text-popover-foreground shadow-xl',
              !onInsert && 'pointer-events-auto'
            )}
          >
            <button
              type="button"
              className="flex size-6 shrink-0 items-center justify-center rounded-full border bg-background text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              title="取消选择"
              aria-label="取消选择"
              onClick={() => setSelected([])}
            >
              <X className="size-3" />
            </button>
            <span className="mx-0.5 h-4 w-px shrink-0 bg-border" />
            <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-md bg-primary px-1.5 text-[11px] font-semibold tabular-nums text-primary-foreground">
              {selected.length}
            </span>
            <span className="whitespace-nowrap text-xs font-medium">张图片已选</span>
            <span className="mx-0.5 h-4 w-px shrink-0 bg-border" />
            <button
              type="button"
              className={cn(
                'flex size-6 shrink-0 items-center justify-center rounded-md border bg-background transition-colors hover:bg-accent',
                allVisibleSelected
                  ? 'border-primary/50 bg-primary/10 text-primary'
                  : 'text-foreground'
              )}
              title={allVisibleSelected ? '取消全选' : '全选当前分组'}
              aria-label={allVisibleSelected ? '取消全选' : '全选当前分组'}
              onClick={toggleSelectAllVisible}
            >
              <CheckCheck className="size-3.5" />
            </button>
            <button
              type="button"
              className="flex size-6 shrink-0 items-center justify-center rounded-md border bg-background text-foreground transition-colors hover:bg-accent"
              title="移动到分组"
              aria-label="移动到分组"
              onClick={openMoveSelected}
            >
              <FolderInput className="size-3.5" />
            </button>
            <button
              type="button"
              className="flex size-6 shrink-0 items-center justify-center rounded-md bg-destructive text-white transition-colors hover:bg-destructive/90"
              title="删除所选"
              aria-label="删除所选"
              onClick={() => setDeleteTargets(items.filter((item) => selected.includes(item.name)))}
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 图片预览 */}
      <Dialog open={!!preview} onOpenChange={(open) => !open && setPreview(null)}>
        <DialogContent className="max-w-3xl gap-0 p-0">
          <DialogHeader className="border-b px-5 py-4 pr-12">
            <DialogTitle className="truncate text-base">
              {preview?.display_name || preview?.name}
            </DialogTitle>
            <DialogDescription>
              {preview &&
                [
                  preview.group_id ? groupNameById.get(preview.group_id) || '分组' : '未分组',
                  fileSizeLabel(preview.size),
                  formatDateTime(preview.created_at),
                  previewDims,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              {preview?.keywords && (
                <span className="mt-1 block truncate">关键字：{preview.keywords}</span>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="checker-bg flex max-h-[68vh] min-h-[220px] items-center justify-center overflow-auto p-5">
            {preview && (
              <img
                src={preview.url}
                alt={preview.display_name || preview.name}
                className="max-h-[62vh] min-h-[120px] min-w-[160px] max-w-full rounded-md object-contain shadow-sm"
                onLoad={(e) => {
                  const img = e.currentTarget
                  setPreviewDims(`${img.naturalWidth} × ${img.naturalHeight}`)
                }}
              />
            )}
          </div>
          <DialogFooter className="border-t px-5 py-3">
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                if (!preview) return
                try {
                  await copyText(`${window.location.origin}${preview.url}`)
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
                if (!preview) return
                const item = preview
                setPreview(null)
                openEdit(item)
              }}
            >
              <Pencil /> 编辑名称与分组
            </Button>
            <Button size="sm" onClick={() => setPreview(null)}>
              关闭
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 重命名 / 修改分组 */}
      <Dialog
        open={!!editTarget}
        onOpenChange={(open) => !open && !savingEdit && setEditTarget(null)}
      >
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
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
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
                value={editKeywords}
                onChange={(e) => setEditKeywords(e.target.value)}
                maxLength={200}
                placeholder="例如：封面, 人物, 春联"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">所属分组</label>
              <GroupSelect value={editGroupId} onChange={setEditGroupId} groups={groups} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditTarget(null)} disabled={savingEdit}>
              取消
            </Button>
            <Button onClick={() => void saveEdit()} disabled={savingEdit}>
              {savingEdit && <Loader2 className="animate-spin" />}
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 批量移动分组 */}
      <Dialog open={moveOpen} onOpenChange={(open) => !open && !moving && setMoveOpen(false)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>移动到分组</DialogTitle>
            <DialogDescription>将选中的 {selected.length} 张图片移动到指定分组。</DialogDescription>
          </DialogHeader>
          <GroupSelect value={moveGroupId} onChange={setMoveGroupId} groups={groups} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setMoveOpen(false)} disabled={moving}>
              取消
            </Button>
            <Button onClick={() => void moveSelected()} disabled={moving}>
              {moving && <Loader2 className="animate-spin" />}
              移动
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 新建分组 */}
      <Dialog
        open={newGroupOpen}
        onOpenChange={(open) => !open && !creatingGroup && setNewGroupOpen(false)}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>新建分组</DialogTitle>
            <DialogDescription>按主题或用途给图片分组，最多 24 个字。</DialogDescription>
          </DialogHeader>
          <Input
            value={newGroupName}
            onChange={(e) => setNewGroupName(e.target.value)}
            maxLength={24}
            placeholder="例如：封面 / 插图 / 手机图片"
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter') void createGroup()
            }}
          />
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setNewGroupOpen(false)}
              disabled={creatingGroup}
            >
              取消
            </Button>
            <Button onClick={() => void createGroup()} disabled={creatingGroup}>
              {creatingGroup && <Loader2 className="animate-spin" />}
              创建
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 分组管理 */}
      <Dialog open={manageOpen} onOpenChange={(open) => !open && setManageOpen(false)}>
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
                const editing = editingGroupId === group.id
                const confirming = confirmDeleteGroupId === group.id
                return (
                  <div
                    key={group.id}
                    className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2"
                  >
                    {editing ? (
                      <>
                        <Input
                          value={editingGroupName}
                          onChange={(e) => setEditingGroupName(e.target.value)}
                          maxLength={24}
                          className="h-8 flex-1 text-sm"
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') void saveGroupRename(group.id)
                            if (e.key === 'Escape') setEditingGroupId('')
                          }}
                        />
                        <Button
                          size="sm"
                          className="h-7 px-2 text-xs"
                          onClick={() => void saveGroupRename(group.id)}
                        >
                          保存
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          onClick={() => setEditingGroupId('')}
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
                              onClick={() => void deleteGroup(group.id)}
                            >
                              删除
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              onClick={() => setConfirmDeleteGroupId('')}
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
                                setEditingGroupId(group.id)
                                setEditingGroupName(group.name)
                                setConfirmDeleteGroupId('')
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
                                setConfirmDeleteGroupId(group.id)
                                setEditingGroupId('')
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
            <Button variant="outline" onClick={() => setManageOpen(false)}>
              关闭
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteTargets.length > 0}
        onOpenChange={(open) => !open && setDeleteTargets([])}
        title={deleteTargets.length > 1 ? `删除 ${deleteTargets.length} 张图片` : '删除图片'}
        description={
          deleteTargets.length > 1
            ? '删除后正文中已引用这些图片的地址将无法显示。确定删除所选图片？'
            : '删除后正文中已引用该图片的地址将无法显示。确定删除这张图片？'
        }
        confirmText="删除"
        destructive
        onConfirm={async () => {
          if (!deleteTargets.length) return
          try {
            if (deleteTargets.length === 1) {
              await apiDeleteUpload(deleteTargets[0].name)
            } else {
              await apiBatchDeleteUploads(deleteTargets.map((item) => item.name))
            }
            toast.success(
              deleteTargets.length > 1 ? `已删除 ${deleteTargets.length} 张图片` : '已删除图片'
            )
            setSelected((prev) =>
              prev.filter((name) => !deleteTargets.some((item) => item.name === name))
            )
            setDeleteTargets([])
            await load(true)
          } catch (e) {
            toast.error(apiErrorText(e))
          }
        }}
      />
    </div>
  )
}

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
