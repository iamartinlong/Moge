import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  FilePenLine,
  FileText,
  Folder,
  FolderKanban,
  Loader2,
  Plus,
  Search,
  Send,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/primitives'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import {
  ManageArticleGroupsDialog,
  MoveArticleGroupDialog,
} from '@/components/articles/ArticleGroupDialogs'
import {
  apiCreateArticle,
  apiCreateArticleGroup,
  apiDeleteArticle,
  apiDeleteArticleGroup,
  apiErrorText,
  apiGetArticle,
  apiListArticleGroups,
  apiListArticles,
  apiRenameArticleGroup,
  apiSaveArticle,
  apiSetArticleGroup,
  type ArticleGroup,
  type ArticleMeta,
} from '@/lib/api'
import { copyText, formatTime } from '@/lib/utils'

type StatusFilter = 'all' | 'draft' | 'published'

export function ArticlesPage() {
  const navigate = useNavigate()
  const [items, setItems] = useState<ArticleMeta[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [status, setStatus] = useState<StatusFilter>('all')
  const [keywordInput, setKeywordInput] = useState('')
  const [keyword, setKeyword] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<ArticleMeta | null>(null)
  const [groups, setGroups] = useState<ArticleGroup[]>([])
  const [activeGroup, setActiveGroup] = useState('all')
  const [manageGroupsOpen, setManageGroupsOpen] = useState(false)
  const [groupTarget, setGroupTarget] = useState<ArticleMeta | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => {
      setKeyword(keywordInput.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [keywordInput])

  const loadGroups = useCallback(async () => {
    try {
      setGroups(await apiListArticleGroups())
    } catch (e) {
      setError(apiErrorText(e))
    }
  }, [])

  useEffect(() => {
    void loadGroups()
  }, [loadGroups])

  useEffect(() => {
    if (
      activeGroup !== 'all' &&
      activeGroup !== '__ungrouped__' &&
      !groups.some((group) => group.id === activeGroup)
    ) {
      setActiveGroup('all')
    }
  }, [groups, activeGroup])

  const selectedGroupName =
    activeGroup === 'all' || activeGroup === '__ungrouped__'
      ? ''
      : (groups.find((group) => group.id === activeGroup)?.name ?? '')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const groupParam =
        activeGroup === 'all'
          ? ''
          : activeGroup === '__ungrouped__'
            ? '__ungrouped__'
            : selectedGroupName
      const res = await apiListArticles(
        keyword,
        pageSize,
        (page - 1) * pageSize,
        status === 'all' ? '' : status,
        groupParam
      )
      setItems(res.items ?? [])
      setTotal(res.total ?? 0)
    } catch (e) {
      setError(apiErrorText(e))
    } finally {
      setLoading(false)
    }
  }, [keyword, page, pageSize, status, activeGroup, selectedGroupName])

  useEffect(() => {
    void load()
  }, [load])

  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  const toggleStatus = async (item: ArticleMeta) => {
    setBusyId(item.id)
    try {
      const detail = await apiGetArticle(item.id)
      const next = item.status === 'published' ? 'draft' : 'published'
      await apiSaveArticle({ ...detail, status: next })
      toast.success(next === 'published' ? '已标记为已发布' : '已转为草稿')
      await load()
    } catch (e) {
      toast.error(apiErrorText(e))
    } finally {
      setBusyId('')
    }
  }

  const handleImportMarkdown = async (file: File) => {
    try {
      const text = await file.text()
      const title = file.name.replace(/\.(md|markdown)$/i, '')
      await apiCreateArticle(title, text)
      toast.success(`已导入「${title}」`)
      await load()
    } catch (e) {
      toast.error(`导入失败：${apiErrorText(e)}`)
    }
  }

  const handleCopyTitle = async (item: ArticleMeta) => {
    const title = item.title || '未命名文章'
    try {
      await copyText(title)
      toast.success('已复制标题')
    } catch {
      toast.error('复制失败')
    }
  }

  const handleCreateGroup = async (name: string) => {
    try {
      const group = await apiCreateArticleGroup(name)
      toast.success(`已创建分组「${group.name}」`)
      await loadGroups()
      return true
    } catch (e) {
      toast.error(`创建分组失败：${apiErrorText(e)}`)
      return false
    }
  }

  const handleRenameGroup = async (id: string, name: string) => {
    try {
      await apiRenameArticleGroup(id, name)
      toast.success('分组已重命名')
      await loadGroups()
      await load()
      return true
    } catch (e) {
      toast.error(`重命名失败：${apiErrorText(e)}`)
      return false
    }
  }

  const handleDeleteGroup = async (id: string) => {
    try {
      await apiDeleteArticleGroup(id)
      toast.success('分组已删除，组内文章已移到未分组')
      if (activeGroup === id) setActiveGroup('all')
      await loadGroups()
      await load()
      return true
    } catch (e) {
      toast.error(`删除分组失败：${apiErrorText(e)}`)
      return false
    }
  }

  const handleMoveArticle = async (articleId: string, groupName: string) => {
    try {
      await apiSetArticleGroup(articleId, groupName)
      toast.success(groupName ? `已移到「${groupName}」` : '已移到未分组')
      await loadGroups()
      await load()
      return true
    } catch (e) {
      toast.error(`设置分组失败：${apiErrorText(e)}`)
      return false
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">文章库</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            共 {total} 篇文章，支持搜索标题、摘要与正文
          </p>
        </div>
        <div className="flex gap-2">
          <input
            ref={fileRef}
            type="file"
            accept=".md,.markdown,text/markdown"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void handleImportMarkdown(file)
              e.target.value = ''
            }}
          />
          <Button variant="outline" onClick={() => fileRef.current?.click()}>
            <Upload /> 导入 Markdown
          </Button>
          <Button onClick={() => navigate('/design')}>
            <Plus /> 新建文章
          </Button>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            重试
          </Button>
        </div>
      )}

      <div className="moge-toolbar flex flex-col justify-between gap-3 xl:flex-row xl:items-center">
        <div className="flex flex-wrap items-center gap-2">
          <Tabs
            value={status}
            onValueChange={(v) => {
              setStatus(v as StatusFilter)
              setPage(1)
            }}
          >
            <TabsList>
              <TabsTrigger value="all">全部</TabsTrigger>
              <TabsTrigger value="draft">草稿</TabsTrigger>
              <TabsTrigger value="published">已发布</TabsTrigger>
            </TabsList>
          </Tabs>
          <Select
            value={activeGroup}
            onValueChange={(value) => {
              setActiveGroup(value)
              setPage(1)
            }}
          >
            <SelectTrigger
              className="moge-chip-ctrl w-[156px] rounded-md"
              aria-label="按分组筛选文章"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部分组</SelectItem>
              <SelectItem value="__ungrouped__">未分组</SelectItem>
              {groups.map((group) => (
                <SelectItem key={group.id} value={group.id}>
                  {group.name}（{group.count}）
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="sm"
            className="moge-chip-ctrl"
            onClick={() => setManageGroupsOpen(true)}
            title="管理文章分组"
          >
            <FolderKanban />
            管理分组
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
              placeholder="搜索标题、摘要或正文…"
              className="pl-8"
            />
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40">
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="px-4 py-3 font-medium">标题</th>
                <th className="px-4 py-3 font-medium">分组</th>
                <th className="px-4 py-3 font-medium">作者</th>
                <th className="px-4 py-3 font-medium">状态</th>
                <th className="px-4 py-3 font-medium">字数</th>
                <th className="px-4 py-3 font-medium">更新时间</th>
                <th className="px-4 py-3 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody>
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-14 text-center text-muted-foreground">
                    <Loader2 className="mx-auto size-5 animate-spin" />
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-14 text-center">
                    <div className="flex flex-col items-center gap-3 text-muted-foreground">
                      <FileText className="size-8 opacity-40" />
                      {keyword || status !== 'all' || activeGroup !== 'all'
                        ? '没有匹配的文章'
                        : '还没有文章，点「新建文章」开始'}
                    </div>
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="max-w-[360px] px-4 py-3">
                      <div className="flex items-start gap-1">
                        <button
                          className="min-w-0 flex-1 truncate text-left font-medium hover:underline"
                          onClick={() => navigate(`/design/${item.id}`)}
                          title={item.title || '未命名文章'}
                        >
                          {item.title || '未命名文章'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyTitle(item)}
                          title="复制标题"
                          aria-label={`复制标题 ${item.title || '未命名文章'}`}
                          className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                        >
                          <Copy className="size-3.5" />
                        </button>
                      </div>
                      {item.summary ? (
                        <div className="mt-0.5 truncate text-xs text-muted-foreground">
                          {item.summary}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setGroupTarget(item)}
                        title="设置文章分组"
                        aria-label={`设置文章分组 ${item.title || '未命名文章'}`}
                        className="moge-group-tag inline-flex max-w-[140px] items-center gap-1 transition-colors hover:border-primary/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                      >
                        <Folder className="size-3 shrink-0" />
                        <span className="truncate">{item.group || '未分组'}</span>
                      </button>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{item.author || '-'}</td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={item.status === 'published' ? 'success' : 'secondary'}
                        className={`moge-state ${item.status === 'published' ? 'moge-state-published' : ''}`}
                      >
                        {item.status === 'published' ? '已发布' : '草稿'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-muted-foreground">
                      {item.word_count}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                      {formatTime(item.updated_at)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="gap-1.5 px-2.5"
                          onClick={() => navigate(`/design/${item.id}`)}
                          title="打开排版工作台"
                        >
                          <FilePenLine />
                          排版
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="gap-1.5 px-2.5"
                          disabled={busyId === item.id}
                          onClick={() => void toggleStatus(item)}
                        >
                          {busyId === item.id ? (
                            <Loader2 className="animate-spin" />
                          ) : item.status === 'published' ? (
                            <Undo2 />
                          ) : (
                            <Send />
                          )}
                          {item.status === 'published' ? '转草稿' : '发布'}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="gap-1.5 px-2.5 text-destructive hover:text-destructive"
                          onClick={() => setDeleteTarget(item)}
                          title="移到回收站"
                        >
                          <Trash2 />
                          删除
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="moge-pagination flex flex-wrap items-center justify-end gap-3 border-t px-4 py-3 text-sm text-muted-foreground">
          <Select
            value={String(pageSize)}
            onValueChange={(value) => {
              setPageSize(Number(value))
              setPage(1)
            }}
          >
            <SelectTrigger
              className="moge-page-size w-[104px] rounded-md"
              aria-label="每页显示行数"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[20, 50, 100].map((size) => (
                <SelectItem key={size} value={String(size)}>
                  {size} 条/页
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span>
            第 {page} / {totalPages} 页 · 共 {total} 条
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft /> 上一页
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              下一页 <ChevronRight />
            </Button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除文章"
        description={`「${deleteTarget?.title || '未命名文章'}」将移到回收站，可稍后恢复。确定删除？`}
        confirmText="移到回收站"
        destructive
        onConfirm={async () => {
          if (!deleteTarget) return
          try {
            await apiDeleteArticle(deleteTarget.id)
            toast.success('已移到回收站')
            await load()
            await loadGroups()
          } catch (e) {
            toast.error(`删除失败：${apiErrorText(e)}`)
          }
        }}
      />

      <ManageArticleGroupsDialog
        open={manageGroupsOpen}
        groups={groups}
        onOpenChange={setManageGroupsOpen}
        onCreate={handleCreateGroup}
        onRename={handleRenameGroup}
        onDelete={handleDeleteGroup}
      />

      <MoveArticleGroupDialog
        article={groupTarget}
        groups={groups}
        onOpenChange={(open) => {
          if (!open) setGroupTarget(null)
        }}
        onMove={handleMoveArticle}
      />
    </div>
  )
}
