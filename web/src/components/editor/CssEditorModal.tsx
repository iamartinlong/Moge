import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useActiveCss, useEditorStore } from '@/stores/editor'

export function CssEditorModal({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const activeCss = useActiveCss()
  const activePresetId = useEditorStore((s) => s.activePresetId)
  const presets = useEditorStore((s) => s.presets)
  const presetOffline = useEditorStore((s) => s.presetOffline)
  const presetSavedAt = useEditorStore((s) => s.presetSavedAt)
  const setCssContent = useEditorStore((s) => s.setCssContent)
  const selectPreset = useEditorStore((s) => s.selectPreset)
  const [value, setValue] = useState(activeCss)
  const activePreset = presets.find((p) => p.id === activePresetId)

  useEffect(() => {
    if (open) setValue(activeCss)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activePresetId])

  useEffect(() => {
    if (open) setValue(activeCss)
    // 同步外部重置样式等操作
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCss])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>自定义样式</DialogTitle>
          <DialogDescription>
            当前方案：{activePreset?.name || '默认方案'}
            {activePreset?.built_in ? '（内置）' : ''}。修改会自动保存并实时刷新预览。
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-2">
          {presets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => selectPreset(preset.id)}
              className={`rounded-full px-2.5 py-1 text-xs transition-colors ${
                preset.id === activePresetId
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground hover:bg-accent'
              }`}
            >
              {preset.name}
            </button>
          ))}
          <span className="ml-auto text-[11px] text-muted-foreground">
            {presetOffline
              ? '后端未连接，改动仅存本地'
              : presetSavedAt
                ? `已保存 ${presetSavedAt}`
                : ''}
          </span>
        </div>
        <textarea
          value={value}
          onChange={(e) => {
            const next = e.target.value
            setValue(next)
            setCssContent(next)
          }}
          spellCheck={false}
          className="h-[min(52vh,440px)] w-full resize-none rounded-lg border bg-muted/30 p-3 font-mono text-xs leading-5 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          placeholder="/* 在这里编写自定义 CSS */"
        />
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>关闭</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
