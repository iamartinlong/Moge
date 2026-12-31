import { useState } from 'react'
import { CirclePlus, Images, Loader2, Settings2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { UploadItem } from '@/lib/api'
import { cn } from '@/lib/utils'
import { ImageCard } from './ImageCard'
import { ImageDeleteConfirmDialog } from './ImageDeleteConfirmDialog'
import { ImageEditDialog } from './ImageEditDialog'
import { ImagePreviewDialog } from './ImagePreviewDialog'
import { ImageSearchControl } from './ImageSearchControl'
import { ImageSelectionBar } from './ImageSelectionBar'
import { ImageUploadCard } from './ImageUploadCard'
import { ManageGroupsDialog } from './ManageGroupsDialog'
import { MoveGroupDialog } from './MoveGroupDialog'
import { NewGroupDialog } from './NewGroupDialog'
import { UNGROUPED } from './constants'
import { useImageLibrary } from './useImageLibrary'

export function ImageLibraryManager({
  onInsert,
  className,
  showHeader = false,
}: {
  onInsert?: (item: UploadItem) => void
  className?: string
  showHeader?: boolean
}) {
  const lib = useImageLibrary()
  const {
    items,
    groups,
    loading,
    error,
    uploading,
    activeGroup,
    switchGroup,
    search,
    setSearch,
    selected,
    setSelected,
    toggleSelect,
    toggleSelectAllVisible,
    allVisibleSelected,
    ungroupedCount,
    countInGroup,
    groupNameById,
    visibleItems,
    matchedItems,
    currentUploadGroupId,
    uploadFiles,
    renameUpload,
    saveItemEdit,
    moveSelected,
    createGroup,
    renameGroup,
    deleteGroup,
    deleteUploads,
    reload,
  } = lib

  const [preview, setPreview] = useState<UploadItem | null>(null)
  const [editTarget, setEditTarget] = useState<UploadItem | null>(null)
  const [moveOpen, setMoveOpen] = useState(false)
  const [newGroupOpen, setNewGroupOpen] = useState(false)
  const [manageOpen, setManageOpen] = useState(false)
  const [deleteTargets, setDeleteTargets] = useState<UploadItem[]>([])
  const [dragOver, setDragOver] = useState(false)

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
          <ImageSearchControl value={search} onChange={setSearch} wide />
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
          {!showHeader && <ImageSearchControl value={search} onChange={setSearch} />}
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={() => setNewGroupOpen(true)}
          >
            <CirclePlus className="!size-3.5" /> 新建
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={() => setManageOpen(true)}
          >
            <Settings2 className="!size-3.5" /> 管理
          </Button>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={() => void reload()}>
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
            <ImageUploadCard
              uploading={uploading}
              dragOver={dragOver}
              uploadGroupLabel={
                currentUploadGroupId ? groupNameById.get(currentUploadGroupId) || '分组' : undefined
              }
              onFilesSelected={(files) => void uploadFiles(files)}
            />

            {matchedItems.map((item) => (
              <ImageCard
                key={item.name}
                item={item}
                selected={selected.includes(item.name)}
                activeGroup={activeGroup}
                groupLabel={item.group_id ? groupNameById.get(item.group_id) : undefined}
                onInsert={onInsert}
                onToggleSelect={() => toggleSelect(item.name)}
                onPreview={setPreview}
                onEdit={setEditTarget}
                onDelete={(target) => setDeleteTargets([target])}
                onRename={renameUpload}
              />
            ))}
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

      <ImageSelectionBar
        count={selected.length}
        allVisibleSelected={allVisibleSelected}
        sticky={!!onInsert}
        onClear={() => setSelected([])}
        onToggleSelectAll={toggleSelectAllVisible}
        onMove={() => selected.length > 0 && setMoveOpen(true)}
        onDelete={() => setDeleteTargets(items.filter((item) => selected.includes(item.name)))}
      />

      <ImagePreviewDialog
        item={preview}
        groupNameById={groupNameById}
        onOpenChange={(open) => !open && setPreview(null)}
        onEdit={setEditTarget}
      />

      <ImageEditDialog
        item={editTarget}
        groups={groups}
        onOpenChange={(open) => !open && setEditTarget(null)}
        onSave={(patch) =>
          editTarget ? saveItemEdit(editTarget.name, patch) : Promise.resolve(false)
        }
      />

      <MoveGroupDialog
        open={moveOpen}
        count={selected.length}
        groups={groups}
        onOpenChange={setMoveOpen}
        onConfirm={moveSelected}
      />

      <NewGroupDialog open={newGroupOpen} onOpenChange={setNewGroupOpen} onCreate={createGroup} />

      <ManageGroupsDialog
        open={manageOpen}
        groups={groups}
        countInGroup={countInGroup}
        onOpenChange={setManageOpen}
        onRename={renameGroup}
        onDelete={deleteGroup}
      />

      <ImageDeleteConfirmDialog
        targets={deleteTargets}
        onOpenChange={(open) => !open && setDeleteTargets([])}
        onConfirm={async (targets) => {
          const ok = await deleteUploads(targets)
          if (ok) setDeleteTargets([])
        }}
      />
    </div>
  )
}
