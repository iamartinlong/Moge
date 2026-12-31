import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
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
import { UNGROUPED } from './constants'

export function useImageLibrary() {
  const [items, setItems] = useState<UploadItem[]>([])
  const [groups, setGroups] = useState<UploadGroup[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [activeGroup, setActiveGroup] = useState('all')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<string[]>([])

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
    if (
      activeGroup !== 'all' &&
      activeGroup !== UNGROUPED &&
      !groups.some((group) => group.id === activeGroup)
    ) {
      setActiveGroup('all')
    }
  }, [groups, activeGroup])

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
  }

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

  const renameUpload = async (name: string, displayName: string): Promise<boolean> => {
    const trimmed = displayName.trim()
    if (!trimmed) {
      toast.error('图片名称不能为空')
      return false
    }
    const original = items.find((item) => item.name === name)
    if (trimmed === (original?.display_name || original?.name)) return true
    try {
      const updated = await apiUpdateUpload(name, { display_name: trimmed })
      setItems((prev) => prev.map((item) => (item.name === name ? updated : item)))
      return true
    } catch (e) {
      toast.error(apiErrorText(e))
      return false
    }
  }

  const saveItemEdit = async (
    name: string,
    patch: { display_name: string; keywords: string; group_id: string }
  ): Promise<boolean> => {
    try {
      await apiUpdateUpload(name, patch)
      toast.success('图片信息已保存')
      await load(true)
      return true
    } catch (e) {
      toast.error(apiErrorText(e))
      return false
    }
  }

  const moveSelected = async (targetGroupId: string): Promise<boolean> => {
    if (!selected.length) return false
    try {
      const res = await apiMoveUploads(selected, targetGroupId)
      toast.success(`已移动 ${res.moved} 张图片`)
      setSelected([])
      await load(true)
      return true
    } catch (e) {
      toast.error(apiErrorText(e))
      return false
    }
  }

  const createGroup = async (name: string): Promise<boolean> => {
    const trimmed = name.trim()
    if (!trimmed) {
      toast.error('请填写分组名称')
      return false
    }
    try {
      const created = await apiCreateUploadGroup(trimmed)
      toast.success(`已新建分组「${created.name}」`)
      await load(true)
      setActiveGroup(created.id)
      setSelected([])
      return true
    } catch (e) {
      toast.error(apiErrorText(e))
      return false
    }
  }

  const renameGroup = async (id: string, name: string): Promise<boolean> => {
    const trimmed = name.trim()
    if (!trimmed) {
      toast.error('请填写分组名称')
      return false
    }
    try {
      await apiRenameUploadGroup(id, trimmed)
      toast.success('分组已重命名')
      await load(true)
      return true
    } catch (e) {
      toast.error(apiErrorText(e))
      return false
    }
  }

  const deleteGroup = async (id: string): Promise<boolean> => {
    try {
      await apiDeleteUploadGroup(id)
      toast.success('已删除分组，组内图片已移到未分组')
      if (activeGroup === id) setActiveGroup('all')
      await load(true)
      return true
    } catch (e) {
      toast.error(apiErrorText(e))
      return false
    }
  }

  const deleteUploads = async (targets: UploadItem[]): Promise<boolean> => {
    if (!targets.length) return false
    try {
      if (targets.length === 1) {
        await apiDeleteUpload(targets[0].name)
      } else {
        await apiBatchDeleteUploads(targets.map((item) => item.name))
      }
      toast.success(targets.length > 1 ? `已删除 ${targets.length} 张图片` : '已删除图片')
      setSelected((prev) => prev.filter((name) => !targets.some((item) => item.name === name)))
      await load(true)
      return true
    } catch (e) {
      toast.error(apiErrorText(e))
      return false
    }
  }

  return {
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
    reload: load,
  }
}
