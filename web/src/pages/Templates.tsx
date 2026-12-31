import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Eye, Search, Sparkles } from 'lucide-react'
import { Badge } from '@/components/ui/card'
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
import { ARTICLE_TEMPLATES, type ArticleTemplate } from '@/lib/articleTemplates'
import { renderMarkdown } from '@/lib/markdownEngine'
import { fontFamilyOptions } from '@/settings/markdown/style'
import DEFAULT_CSS_CONTENT from '@/assets/example/themes/default/theme-css.txt?raw'

function renderTemplatePreview(tpl: ArticleTemplate, accent: string) {
  return renderMarkdown(tpl.content, {
    theme: 'default',
    primaryColor: accent,
    fontSize: '15px',
    fontFamily: fontFamilyOptions[0].value,
    isUseIndent: false,
    legend: 'alt',
    citeStatus: false,
    css: DEFAULT_CSS_CONTENT,
  })
}

export function TemplatesPage() {
  const navigate = useNavigate()
  const [keyword, setKeyword] = useState('')
  const [category, setCategory] = useState('全部')
  const [preview, setPreview] = useState<ArticleTemplate | null>(null)
  const [useAccent, setUseAccent] = useState(true)

  const categories = useMemo(
    () => ['全部', ...Array.from(new Set(ARTICLE_TEMPLATES.map((t) => t.category)))],
    []
  )

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return ARTICLE_TEMPLATES.filter((tpl) => {
      if (category !== '全部' && tpl.category !== category) return false
      if (!q) return true
      return [tpl.name, tpl.summary, tpl.category, tpl.accentName, ...tpl.tags].some((text) =>
        text.toLowerCase().includes(q)
      )
    })
  }, [keyword, category])

  const previewHtml = useMemo(() => {
    if (!preview) return ''
    return renderTemplatePreview(preview, useAccent ? preview.accent : '#0f766e')
  }, [preview, useAccent])

  const handleUseTemplate = (tpl: ArticleTemplate) => {
    setPreview(null)
    navigate(`/design?template=${encodeURIComponent(tpl.id)}`)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">文章模板</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            精选场景模板，套用推荐主色后可直接开始创作，正文里的【】替换成你的内容即可。
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                category === cat
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground hover:bg-accent hover:text-accent-foreground'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
        <div className="relative w-full lg:w-64">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜索模板 / 场景 / 标签"
            className="pl-8"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border bg-card py-16 text-center text-sm text-muted-foreground">
          没有找到匹配的模板
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((tpl) => (
            <div
              key={tpl.id}
              className="flex flex-col overflow-hidden rounded-xl border bg-card shadow-xs transition-shadow hover:shadow-md"
              style={{ borderTopColor: tpl.accent, borderTopWidth: 3 }}
            >
              <div className="flex items-start gap-3 p-5 pb-3">
                <span
                  className="mt-1 size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: tpl.accent }}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-semibold">{tpl.name}</h2>
                    <Badge variant="secondary">{tpl.category}</Badge>
                  </div>
                  <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{tpl.summary}</p>
                </div>
              </div>
              <div className="mt-auto flex items-center justify-between gap-2 border-t bg-muted/20 px-5 py-3">
                <div className="flex flex-wrap gap-1.5 text-[11px] text-muted-foreground">
                  {tpl.tags.map((tag) => (
                    <span key={tag} className="rounded bg-muted px-1.5 py-0.5">
                      {tag}
                    </span>
                  ))}
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <Button variant="outline" size="sm" onClick={() => setPreview(tpl)}>
                    <Eye /> 预览
                  </Button>
                  <Button size="sm" onClick={() => handleUseTemplate(tpl)}>
                    <Sparkles /> 使用
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={!!preview} onOpenChange={(open) => !open && setPreview(null)}>
        <DialogContent className="max-w-4xl p-0">
          <DialogHeader className="border-b px-6 py-4">
            <DialogTitle className="flex items-center gap-2">
              {preview?.name}
              {preview && <Badge variant="secondary">{preview.category}</Badge>}
            </DialogTitle>
            <DialogDescription>{preview?.summary}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 px-6 pb-5 lg:grid-cols-[1fr_280px]">
            <div className="max-h-[65vh] overflow-y-auto rounded-xl bg-muted/50 p-4">
              <div
                className="preview-paper mx-auto w-full max-w-[420px] rounded-xl p-5 shadow-sm"
                style={{
                  ['--md-primary-color' as string]: preview
                    ? useAccent
                      ? preview.accent
                      : '#0f766e'
                    : undefined,
                }}
                dangerouslySetInnerHTML={{ __html: previewHtml }}
              />
            </div>
            <div className="flex flex-col gap-4 py-1">
              <div>
                <div className="text-xs font-medium text-muted-foreground">推荐主色</div>
                <div className="mt-2 flex items-center gap-2 text-sm">
                  <span
                    className="size-4 rounded-full ring-1 ring-black/10"
                    style={{ backgroundColor: preview?.accent }}
                  />
                  {preview?.accentName} {preview?.accent}
                </div>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <Checkbox checked={useAccent} onCheckedChange={(v) => setUseAccent(v === true)} />
                使用推荐主色
              </label>
              <p className="text-xs leading-5 text-muted-foreground">
                使用模板会创建一篇草稿并进入排版工作台。模板里的【】是占位内容，插入后直接替换即可。
              </p>
              <div className="mt-auto flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => setPreview(null)}>
                  关闭
                </Button>
                <Button className="flex-1" onClick={() => preview && handleUseTemplate(preview)}>
                  <Sparkles /> 用此模板新建
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
