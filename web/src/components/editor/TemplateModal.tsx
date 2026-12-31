import { useEffect, useMemo, useState } from 'react'
import { Check, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/primitives'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { ARTICLE_TEMPLATES, type ArticleTemplate } from '@/lib/articleTemplates'
import { renderMarkdown } from '@/lib/markdownEngine'
import { useEditorStore } from '@/stores/editor'
import { cn } from '@/lib/utils'

export function TemplateModal({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const store = useEditorStore()
  const [activeId, setActiveId] = useState(ARTICLE_TEMPLATES[0].id)
  const [keyword, setKeyword] = useState('')
  const [applyAccent, setApplyAccent] = useState(true)
  const [confirmReplace, setConfirmReplace] = useState<ArticleTemplate | null>(null)

  useEffect(() => {
    if (!open) {
      setKeyword('')
      // 预览期间全局渲染器被切到模板配色，关闭时恢复当前文章样式
      store.refreshPreview()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const current = ARTICLE_TEMPLATES.find((t) => t.id === activeId) || ARTICLE_TEMPLATES[0]
  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    if (!q) return ARTICLE_TEMPLATES
    return ARTICLE_TEMPLATES.filter((tpl) =>
      [tpl.name, tpl.summary, tpl.category, tpl.accentName, ...tpl.tags].some((t) =>
        t.toLowerCase().includes(q)
      )
    )
  }, [keyword])

  const activeCss =
    store.cssConfig.tabs.find((tab) => tab.name === store.cssConfig.active)?.content || ''
  const previewAccent = applyAccent ? current.accent : store.primaryColor

  const previewHtml = useMemo(() => {
    if (!open) return ''
    return renderMarkdown(current.content, {
      theme: store.theme,
      primaryColor: previewAccent,
      fontSize: store.fontSize,
      fontFamily: store.fontFamily,
      isUseIndent: store.isUseIndent,
      legend: store.legend,
      citeStatus: store.isCiteStatus,
      css: activeCss,
    })
  }, [
    open,
    current,
    previewAccent,
    store.theme,
    store.fontSize,
    store.fontFamily,
    store.isUseIndent,
    store.legend,
    store.isCiteStatus,
    activeCss,
  ])

  const apply = (tpl: ArticleTemplate, mode: 'append' | 'replace') => {
    store.applyTemplate(tpl, mode, applyAccent)
    onOpenChange(false)
  }

  const tryReplace = (tpl: ArticleTemplate) => {
    const existing = (store.editorContent || '').trim()
    if (!existing) {
      apply(tpl, 'replace')
      return
    }
    setConfirmReplace(tpl)
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-[1040px] p-0">
          <DialogHeader className="border-b px-5 py-4">
            <DialogTitle>文章模板</DialogTitle>
            <DialogDescription className="sr-only">
              选择文章模板并预览，可插入到文末或替换当前内容
            </DialogDescription>
          </DialogHeader>

          <div className="flex h-[min(64vh,600px)] min-h-[380px] gap-4 px-5">
            <aside className="flex w-[280px] shrink-0 flex-col gap-2.5">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="搜索模板 / 场景 / 标签"
                  className="h-8 pl-8 text-xs"
                />
              </div>
              <div className="flex-1 space-y-2 overflow-y-auto pr-1">
                {filtered.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveId(item.id)}
                    className={cn(
                      'flex w-full gap-2.5 rounded-lg border border-l-[3px] p-2.5 text-left transition-all hover:shadow-sm',
                      item.id === activeId ? 'bg-muted/60 shadow-sm' : 'bg-card hover:border-border'
                    )}
                    style={{
                      borderLeftColor: item.id === activeId ? item.accent : 'transparent',
                    }}
                  >
                    <span
                      className="mt-1.5 size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.accent }}
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">{item.name}</span>
                      <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
                        {item.summary}
                      </span>
                      <span className="mt-1 flex flex-wrap gap-1">
                        {[item.category, ...item.tags].map((tag) => (
                          <span
                            key={tag}
                            className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground"
                          >
                            {tag}
                          </span>
                        ))}
                      </span>
                    </span>
                  </button>
                ))}
                {filtered.length === 0 && (
                  <p className="py-8 text-center text-xs text-muted-foreground">
                    没有找到匹配的模板
                  </p>
                )}
              </div>
            </aside>

            <section className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border bg-muted/40">
              <header className="flex items-center justify-between gap-3 border-b bg-background px-3.5 py-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    {current.name}
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-normal text-muted-foreground">
                      {current.category}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-xs text-muted-foreground">
                    {current.summary}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                  <span
                    className="size-3 rounded-full ring-1 ring-black/10"
                    style={{ backgroundColor: current.accent }}
                  />
                  {current.accentName} {current.accent}
                </div>
              </header>
              <div className="flex-1 overflow-y-auto p-4">
                <div
                  className="preview-paper mx-auto w-full max-w-[390px] rounded-xl p-5 shadow-sm"
                  style={{ ['--md-primary-color' as string]: previewAccent }}
                  dangerouslySetInnerHTML={{ __html: previewHtml }}
                />
              </div>
            </section>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <label className="flex cursor-pointer items-center gap-1.5 text-xs">
                <Checkbox
                  checked={applyAccent}
                  onCheckedChange={(v) => setApplyAccent(v === true)}
                />
                插入时套用推荐主色
              </label>
              <span className="hidden text-xs text-muted-foreground sm:inline">
                模板中的【】为占位内容，插入后直接替换即可
              </span>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
                取消
              </Button>
              <Button variant="outline" size="sm" onClick={() => tryReplace(current)}>
                替换当前内容
              </Button>
              <Button size="sm" onClick={() => apply(current, 'append')}>
                <Check /> 插入到文末
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!confirmReplace}
        onOpenChange={(open) => !open && setConfirmReplace(null)}
        title="替换当前正文"
        description={`当前正文将被「${confirmReplace?.name}」模板整体替换，文章标题与元信息保留。确定继续？`}
        confirmText="替换"
        onConfirm={() => {
          if (confirmReplace) apply(confirmReplace, 'replace')
          setConfirmReplace(null)
        }}
      />
    </>
  )
}
