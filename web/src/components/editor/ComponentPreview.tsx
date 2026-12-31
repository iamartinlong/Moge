import { useMemo } from 'react'
import { createPortal } from 'react-dom'
import { renderMarkdown } from '@/lib/markdownEngine'
import type { ComponentConfig } from '@/packages/index.d'
import { useEditorStore } from '@/stores/editor'

const PREVIEW_WIDTH = 300
const PREVIEW_MAX_HEIGHT = 340

export function ComponentPreview({ item, rect }: { item: ComponentConfig; rect: DOMRect }) {
  const theme = useEditorStore((s) => s.theme)
  const primaryColor = useEditorStore((s) => s.primaryColor)
  const fontSize = useEditorStore((s) => s.fontSize)
  const fontFamily = useEditorStore((s) => s.fontFamily)
  const isUseIndent = useEditorStore((s) => s.isUseIndent)
  const legend = useEditorStore((s) => s.legend)
  const citeStatus = useEditorStore((s) => s.isCiteStatus)
  const cssConfig = useEditorStore((s) => s.cssConfig)

  const previewHtml = useMemo(() => {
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

  if (typeof document === 'undefined') return null

  const left = Math.max(12, Math.min(rect.right + 8, window.innerWidth - PREVIEW_WIDTH - 12))
  const top = Math.max(12, Math.min(rect.top, window.innerHeight - PREVIEW_MAX_HEIGHT - 12))
  const isMermaid = item.key.startsWith('Mermaid')

  return createPortal(
    <div
      role="tooltip"
      aria-label={`${item.title} 示例预览`}
      className="pointer-events-none fixed z-50 rounded-xl border bg-popover text-popover-foreground shadow-lg"
      style={{ left, top, width: PREVIEW_WIDTH }}
    >
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
        <span className="truncate text-xs font-semibold">{item.title}</span>
        <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
          {item.key}
        </span>
      </div>
      <div className="max-h-[260px] overflow-hidden px-3 py-2.5 text-sm">
        {isMermaid ? (
          <div className="mb-1 text-[10px] text-muted-foreground">
            Mermaid 图表会在插入后按当前主题渲染
          </div>
        ) : null}
        <div dangerouslySetInnerHTML={{ __html: previewHtml }} />
      </div>
      <div className="border-t px-3 py-1.5 text-[10px] text-muted-foreground">
        点击卡片插入到光标位置
      </div>
    </div>,
    document.body
  )
}
