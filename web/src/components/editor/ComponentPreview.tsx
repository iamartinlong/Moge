import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Loader2 } from 'lucide-react'
import { hydrateComponents } from '@/lib/componentRuntime'
import { renderMarkdown } from '@/lib/markdownEngine'
import {
  buildMermaidPreviewCacheKey,
  getMermaidPreviewCache,
  setMermaidPreviewCache,
} from '@/lib/mermaidPreviewCache'
import type { ComponentConfig } from '@/packages/index.d'
import { useEditorStore } from '@/stores/editor'

const PREVIEW_WIDTH = 300
const MERMAID_PREVIEW_WIDTH = 400
const PREVIEW_MAX_HEIGHT = 380

type PreviewState = {
  status: 'loading' | 'ready' | 'error'
  html: string
}

export function ComponentPreview({ item, rect }: { item: ComponentConfig; rect: DOMRect }) {
  const theme = useEditorStore((s) => s.theme)
  const primaryColor = useEditorStore((s) => s.primaryColor)
  const fontSize = useEditorStore((s) => s.fontSize)
  const fontFamily = useEditorStore((s) => s.fontFamily)
  const isUseIndent = useEditorStore((s) => s.isUseIndent)
  const legend = useEditorStore((s) => s.legend)
  const citeStatus = useEditorStore((s) => s.isCiteStatus)
  const cssConfig = useEditorStore((s) => s.cssConfig)

  const baseHtml = useMemo(() => {
    const activeCss =
      cssConfig.tabs.find((tab) => tab.name === cssConfig.active)?.content ??
      cssConfig.tabs[0]?.content
    return renderMarkdown(item.insert, {
      theme,
      primaryColor,
      fontSize,
      fontFamily,
      isUseIndent,
      legend,
      citeStatus,
      css: activeCss,
    })
  }, [
    item.insert,
    theme,
    primaryColor,
    fontSize,
    fontFamily,
    isUseIndent,
    legend,
    citeStatus,
    cssConfig,
  ])

  const isMermaid = baseHtml.includes('data-component="mermaid"')
  const cacheKey = useMemo(
    () =>
      isMermaid
        ? buildMermaidPreviewCacheKey(item.insert, {
            theme,
            primaryColor,
            fontFamily,
            fontSize,
          })
        : '',
    [isMermaid, item.insert, theme, primaryColor, fontFamily, fontSize]
  )

  const [state, setState] = useState<PreviewState>(() => {
    if (!isMermaid) return { status: 'ready', html: baseHtml }
    const cached = getMermaidPreviewCache(cacheKey)
    return cached !== undefined
      ? { status: 'ready', html: cached }
      : { status: 'loading', html: '' }
  })

  useEffect(() => {
    if (!isMermaid) {
      setState({ status: 'ready', html: baseHtml })
      return
    }
    const cached = getMermaidPreviewCache(cacheKey)
    if (cached !== undefined) {
      setState({ status: 'ready', html: cached })
      return
    }

    const controller = new AbortController()
    setState({ status: 'loading', html: '' })
    const holder = document.createElement('div')
    holder.innerHTML = baseHtml
    void hydrateComponents(holder, {
      theme,
      primaryColor,
      fontFamily,
      fontSize,
      signal: controller.signal,
      showErrors: false,
    })
      .then(() => {
        if (controller.signal.aborted) return
        if (holder.querySelector('[data-mermaid-pending], [data-mermaid-rendering]')) {
          setState({ status: 'error', html: baseHtml })
          return
        }
        const html = holder.innerHTML
        setMermaidPreviewCache(cacheKey, html)
        setState({ status: 'ready', html })
      })
      .catch(() => {
        if (controller.signal.aborted) return
        setState({ status: 'error', html: baseHtml })
      })
    return () => controller.abort()
  }, [isMermaid, baseHtml, cacheKey, theme, primaryColor, fontFamily, fontSize])

  if (typeof document === 'undefined') return null

  const previewWidth = isMermaid ? MERMAID_PREVIEW_WIDTH : PREVIEW_WIDTH
  const left = Math.max(12, Math.min(rect.right + 8, window.innerWidth - previewWidth - 12))
  const top = Math.max(12, Math.min(rect.top, window.innerHeight - PREVIEW_MAX_HEIGHT - 12))

  return createPortal(
    <div
      role="tooltip"
      aria-label={`${item.title} 示例预览`}
      className="pointer-events-none fixed z-50 rounded-xl border bg-popover text-popover-foreground shadow-lg"
      style={{ left, top, width: previewWidth }}
    >
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
        <span className="truncate text-xs font-semibold">{item.title}</span>
        <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
          {item.key}
        </span>
      </div>
      <div
        className={
          isMermaid
            ? 'max-h-[320px] min-h-[140px] overflow-hidden px-3 py-2.5 text-sm'
            : 'max-h-[260px] overflow-hidden px-3 py-2.5 text-sm'
        }
      >
        {state.status === 'loading' ? (
          <div
            role="status"
            aria-live="polite"
            className="flex min-h-[120px] flex-col items-center justify-center gap-2 text-[11px] text-muted-foreground"
          >
            <Loader2 className="size-4 animate-spin" />
            Mermaid 渲染中…
          </div>
        ) : state.status === 'error' ? (
          <div>
            <div className="mb-1.5 text-[10px] text-destructive">图表预览渲染失败，以下为源码</div>
            <div dangerouslySetInnerHTML={{ __html: state.html }} />
          </div>
        ) : (
          <div dangerouslySetInnerHTML={{ __html: state.html }} />
        )}
      </div>
      <div className="border-t px-3 py-1.5 text-[10px] text-muted-foreground">
        点击卡片插入到光标位置
      </div>
    </div>,
    document.body
  )
}
