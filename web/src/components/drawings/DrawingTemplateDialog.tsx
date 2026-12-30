import { useState } from 'react'
import { LayoutTemplate, Loader2, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { apiErrorText, type DrawingScene } from '@/lib/api'
import { DRAWING_TEMPLATES, type DrawingTemplate } from '@/settings/drawingTemplates'

interface PreviewElement {
  type?: string
  x?: number
  y?: number
  width?: number
  height?: number
  strokeColor?: string
  backgroundColor?: string
  strokeWidth?: number
  text?: string
  fontSize?: number
  points?: number[][]
}

function TemplatePreview({
  scene,
  markerId,
}: {
  scene: DrawingScene
  markerId: string
}) {
  const elements = (Array.isArray(scene.elements) ? scene.elements : []) as PreviewElement[]
  if (elements.length === 0) {
    return (
      <div className="flex h-full w-full items-center justify-center text-muted-foreground">
        <LayoutTemplate className="size-8 opacity-30" />
      </div>
    )
  }
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const el of elements) {
    const x = Number(el.x ?? 0)
    const y = Number(el.y ?? 0)
    const w = Number(el.width ?? 0)
    const h = Number(el.height ?? 0)
    const point = el.points?.[1]
    if (Array.isArray(point)) {
      maxX = Math.max(maxX, x + Number(point[0] ?? 0))
      maxY = Math.max(maxY, y + Number(point[1] ?? 0))
      minX = Math.min(minX, x)
      minY = Math.min(minY, y)
    } else {
      minX = Math.min(minX, x)
      minY = Math.min(minY, y)
      maxX = Math.max(maxX, x + w)
      maxY = Math.max(maxY, y + h)
    }
  }
  const padding = 24
  const viewBox = `${minX - padding} ${minY - padding} ${Math.max(1, maxX - minX + padding * 2)} ${Math.max(1, maxY - minY + padding * 2)}`

  return (
    <svg
      viewBox={viewBox}
      className="h-full w-full"
      role="img"
      aria-label="模板缩略预览"
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <marker
          id={markerId}
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#64748b" />
        </marker>
      </defs>
      {elements.map((el, index) => {
        const x = Number(el.x ?? 0)
        const y = Number(el.y ?? 0)
        const w = Number(el.width ?? 0)
        const h = Number(el.height ?? 0)
        const stroke = el.strokeColor || '#1e293b'
        const fill =
          el.backgroundColor && el.backgroundColor !== 'transparent'
            ? el.backgroundColor
            : 'none'
        if (el.type === 'rectangle') {
          return (
            <rect
              key={index}
              x={x}
              y={y}
              width={w}
              height={h}
              rx={8}
              fill={fill}
              stroke={stroke}
              strokeWidth={2}
            />
          )
        }
        if (el.type === 'ellipse') {
          return (
            <ellipse
              key={index}
              cx={x + w / 2}
              cy={y + h / 2}
              rx={w / 2}
              ry={h / 2}
              fill={fill}
              stroke={stroke}
              strokeWidth={2}
            />
          )
        }
        if (el.type === 'arrow') {
          const point = el.points?.[1]
          const dx = Array.isArray(point) ? Number(point[0] ?? 0) : w
          const dy = Array.isArray(point) ? Number(point[1] ?? 0) : h
          return (
            <line
              key={index}
              x1={x}
              y1={y}
              x2={x + dx}
              y2={y + dy}
              stroke={stroke}
              strokeWidth={2}
              markerEnd={`url(#${markerId})`}
            />
          )
        }
        if (el.type === 'text' && el.text) {
          return (
            <text
              key={index}
              x={x + w / 2}
              y={y + h / 2}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={Number(el.fontSize ?? 16)}
              fill={stroke}
            >
              {el.text}
            </text>
          )
        }
        return null
      })}
    </svg>
  )
}

export function DrawingTemplateDialog({
  open,
  onOpenChange,
  onCreate,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreate: (input: { title?: string; scene?: DrawingScene }) => Promise<void>
}) {
  const [creatingId, setCreatingId] = useState('')

  const handleSelect = async (template: DrawingTemplate | null) => {
    if (creatingId) return
    setCreatingId(template?.id ?? '__blank__')
    try {
      if (template) {
        const { normalizeExcalidrawScene } = await import('@/lib/excalidrawScene')
        const scene = normalizeExcalidrawScene(template.scene)
        await onCreate({ title: template.name, scene })
      } else {
        await onCreate({ title: '未命名绘图' })
      }
      onOpenChange(false)
    } catch (e) {
      toast.error(`新建失败：${apiErrorText(e)}`)
    } finally {
      setCreatingId('')
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && creatingId) return
        onOpenChange(next)
      }}
    >
      <DialogContent className="max-w-4xl p-0">
        <DialogHeader className="border-b px-5 py-4">
          <DialogTitle className="flex items-center gap-2">
            <LayoutTemplate className="size-4 text-primary" /> 新建绘图
          </DialogTitle>
          <DialogDescription>
            选择空白画布或内置模板开始绘制；模板会预先放入可编辑的图形与中文示例，全部为本地静态场景，不依赖外部资源。
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[64vh] overflow-y-auto p-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <button
              type="button"
              aria-label="新建空白绘图"
              disabled={!!creatingId}
              onClick={() => void handleSelect(null)}
              className="group overflow-hidden rounded-xl border bg-card text-left shadow-xs transition-shadow hover:shadow-md disabled:cursor-wait"
            >
              <div className="relative flex aspect-[16/10] items-center justify-center border-b bg-muted/30 text-muted-foreground">
                <Plus className="size-9 opacity-50" strokeWidth={1.5} />
                {creatingId === '__blank__' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-background/75 text-xs text-muted-foreground">
                    <Loader2 className="size-5 animate-spin" />
                    正在创建…
                  </div>
                )}
              </div>
              <div className="p-3">
                <div className="font-medium">空白画布</div>
                <p className="mt-1 text-xs text-muted-foreground">从空白 Excalidraw 画布开始</p>
              </div>
            </button>
            {DRAWING_TEMPLATES.map((template) => {
              const creating = creatingId === template.id
              return (
                <button
                  key={template.id}
                  type="button"
                  aria-label={`使用模板「${template.name}」`}
                  disabled={!!creatingId}
                  onClick={() => void handleSelect(template)}
                  className="group overflow-hidden rounded-xl border bg-card text-left shadow-xs transition-shadow hover:shadow-md disabled:cursor-wait"
                >
                  <div className="relative aspect-[16/10] overflow-hidden border-b bg-white p-2">
                    <TemplatePreview scene={template.scene} markerId={`tpl-arrow-${template.id}`} />
                    {creating && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-background/75 text-xs text-muted-foreground">
                        <Loader2 className="size-5 animate-spin" />
                        正在创建…
                      </div>
                    )}
                  </div>
                  <div className="p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium">{template.name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {template.scene.elements?.length ?? 0} 个元素
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{template.description}</p>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
        <div className="flex items-center justify-between border-t px-5 py-3 text-xs text-muted-foreground">
          <span>共 {DRAWING_TEMPLATES.length} 套内置模板 · 创建后仍可在编辑器中自由修改</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={!!creatingId}
          >
            关闭
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
