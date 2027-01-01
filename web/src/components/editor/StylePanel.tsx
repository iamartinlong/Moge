import { useMemo, useState } from 'react'
import { Code2, Minus, Palette, Plus, RotateCcw, SlidersHorizontal, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/primitives'
import {
  codeBlockThemeOptions,
  colorOptions,
  fontFamilyOptions,
  fontSizeOptions,
  legendOptions,
} from '@/settings/markdown/style'
import { themeOptions } from '@/settings/markdown/theme'
import { CURATED_STYLE_PRESETS } from '@/settings/markdown/stylePresets'
import { BACKGROUND_PATTERNS } from '@/lib/backgroundPatterns'
import { useEditorStore, type ThemeKey } from '@/stores/editor'
import { cn } from '@/lib/utils'

function toHex(color: string) {
  if (/^#[0-9a-f]{6}$/i.test(color)) return color
  if (/^#[0-9a-f]{3}$/i.test(color)) {
    const r = color[1]
    const g = color[2]
    const b = color[3]
    return `#${r}${r}${g}${g}${b}${b}`
  }
  const m = color.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i)
  if (m) {
    return (
      '#' +
      [m[1], m[2], m[3]]
        .map((v) =>
          Math.max(0, Math.min(255, Number(v)))
            .toString(16)
            .padStart(2, '0')
        )
        .join('')
    )
  }
  return '#0f766e'
}

function Section({
  title,
  children,
  className,
}: {
  title?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <section className={cn('space-y-2.5', className)}>
      {title && (
        <div className="text-[11px] font-semibold tracking-wide text-muted-foreground">{title}</div>
      )}
      {children}
    </section>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs text-foreground/80">{label}</span>
      <div className="min-w-0 shrink-0">{children}</div>
    </div>
  )
}

function SwitchRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string
  hint?: string
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <div className="min-w-0">
        <div className="text-xs text-foreground/80">{label}</div>
        {hint && <div className="mt-0.5 text-[10px] leading-4 text-muted-foreground">{hint}</div>}
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  )
}

const BG_PRESETS = ['', '#ffffff', '#faf8f2', '#f4f7fb', '#f2f8f4', '#fbf5f2']

export function StylePanel({
  onOpenCss,
  className,
}: {
  onOpenCss: () => void
  className?: string
}) {
  const s = useEditorStore()
  const [tab, setTab] = useState<'basic' | 'detail' | 'page'>('basic')
  const [newPreset, setNewPreset] = useState('')
  const currentPreset = s.presets.find((p) => p.id === s.activePresetId)
  const colorSwatches = useMemo(() => {
    const seen = new Set<string>()
    return colorOptions
      .map((o) => ({ value: o.value, label: o.label }))
      .filter((o) => {
        if (seen.has(o.value)) return false
        seen.add(o.value)
        return true
      })
  }, [])

  const createPreset = () => {
    if (!newPreset.trim()) return
    void s.createPreset(newPreset).then((id) => {
      if (id) {
        setNewPreset('')
        toast.success('已新建样式方案')
      } else {
        toast.error('新建失败，请确认后端已启动')
      }
    })
  }

  return (
    <aside
      className={cn(
        'moge-style-panel flex w-[296px] shrink-0 flex-col overflow-hidden rounded-xl border bg-card shadow-sm',
        className
      )}
    >
      <div className="flex h-12 shrink-0 items-center gap-2 border-b px-3">
        <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <SlidersHorizontal className="size-3.5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold leading-tight">样式设置</div>
          <div className="text-[10px] text-muted-foreground">调整排版样式并实时预览</div>
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          className="size-7 text-muted-foreground"
          onClick={onOpenCss}
          title="自定义 CSS"
        >
          <Code2 className="!size-3.5" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className="size-7 text-muted-foreground hover:text-destructive"
          onClick={() => {
            s.resetStyle()
            toast.success('已重置当前样式')
          }}
          title="重置样式"
        >
          <RotateCcw className="!size-3.5" />
        </Button>
      </div>

      <div className="border-b p-2">
        <div className="flex rounded-lg bg-muted/60 p-0.5">
          {[
            { key: 'basic' as const, label: '排版' },
            { key: 'detail' as const, label: '细节' },
            { key: 'page' as const, label: '页面' },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={cn(
                'flex-1 rounded-md px-2 py-1 text-xs font-medium transition-colors',
                tab === item.key
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="editor-scroll flex-1 space-y-5 overflow-y-auto p-3.5">
        {tab === 'basic' && (
          <>
            <Section title="精选风格">
              <div className="grid grid-cols-2 gap-1.5">
                {CURATED_STYLE_PRESETS.map((preset) => {
                  const active =
                    s.theme === preset.theme &&
                    toHex(s.primaryColor) === toHex(preset.color) &&
                    s.fontSize === preset.fontSize &&
                    s.fontFamily === preset.fontFamily &&
                    s.isUseIndent === preset.isUseIndent &&
                    s.legend === preset.legend
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        s.applyCuratedStyle(preset)
                        toast.success(`已应用「${preset.name}」风格`)
                      }}
                      title={preset.desc}
                      className={cn(
                        'rounded-lg border px-2 py-1.5 text-left transition-colors',
                        active
                          ? 'border-primary bg-primary/10'
                          : 'border-border bg-background hover:border-primary/40 hover:bg-muted/40'
                      )}
                    >
                      <span className="flex items-center gap-1.5">
                        <span
                          className="size-2 shrink-0 rounded-full"
                          style={{ backgroundColor: preset.color }}
                        />
                        <span
                          className={cn(
                            'truncate text-[11px] font-medium',
                            active ? 'text-primary' : 'text-foreground'
                          )}
                        >
                          {preset.name}
                        </span>
                      </span>
                      <span className="mt-0.5 block truncate text-[10px] text-muted-foreground">
                        {preset.desc}
                      </span>
                    </button>
                  )
                })}
              </div>
            </Section>

            <Section title="主题风格">
              <div className="grid grid-cols-5 gap-1">
                {themeOptions.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => s.themChanged(opt.value as ThemeKey)}
                    className={cn(
                      'rounded-lg border px-1 py-1.5 text-center text-[11px] transition-colors',
                      s.theme === opt.value
                        ? 'border-primary bg-primary/10 font-medium text-primary'
                        : 'border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </Section>

            <Section title="主题主色">
              <div className="grid grid-cols-8 gap-1.5">
                {colorSwatches.map((color) => {
                  const active = toHex(s.primaryColor) === toHex(color.value)
                  return (
                    <button
                      key={`${color.label}-${color.value}`}
                      type="button"
                      title={color.label}
                      onClick={() => s.colorChanged(color.value)}
                      className={cn(
                        'relative size-6 rounded-full ring-1 ring-black/10 transition-transform hover:scale-110',
                        active && 'ring-2 ring-primary ring-offset-2 ring-offset-card'
                      )}
                      style={{ backgroundColor: color.value }}
                    >
                      {active && <span className="sr-only">当前主色</span>}
                    </button>
                  )
                })}
              </div>
              <div className="flex items-center gap-2 rounded-lg border bg-muted/30 px-2.5 py-1.5">
                <label className="relative size-6 cursor-pointer overflow-hidden rounded-full ring-1 ring-black/10">
                  <span
                    className="absolute inset-0"
                    style={{
                      background:
                        'conic-gradient(#ef4444, #f59e0b, #22c55e, #06b6d4, #3b82f6, #a855f7, #ef4444)',
                    }}
                  />
                  <input
                    type="color"
                    value={toHex(s.primaryColor)}
                    onChange={(e) => s.colorChanged(e.target.value)}
                    className="absolute inset-0 cursor-pointer opacity-0"
                    title="自定义主色"
                  />
                </label>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] text-muted-foreground">自定义主色</div>
                  <div className="font-mono text-[11px] font-medium uppercase">
                    {toHex(s.primaryColor)}
                  </div>
                </div>
              </div>
            </Section>

            <Section title="字体与字号">
              <div className="space-y-2.5 rounded-lg border bg-muted/20 p-2.5">
                <Row label="字体">
                  <Select value={s.fontFamily} onValueChange={(value) => s.fontChanged(value)}>
                    <SelectTrigger className="h-7 w-[170px] rounded-md px-2 text-[11px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {fontFamilyOptions.map((opt) => (
                        <SelectItem key={opt.label} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Row>
                <div className="space-y-1.5">
                  <div className="text-xs text-foreground/80">字号</div>
                  <div className="grid grid-cols-6 gap-1">
                    {fontSizeOptions.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => s.sizeChanged(opt.value)}
                        title={opt.desc}
                        className={cn(
                          'rounded-md border py-1 text-[11px] transition-colors',
                          s.fontSize === opt.value
                            ? 'border-primary bg-primary/10 font-medium text-primary'
                            : 'border-border bg-background text-muted-foreground hover:text-foreground'
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <SwitchRow
                  label="段落首行缩进"
                  hint="开启后正文段落首行缩进 2 个字符"
                  checked={s.isUseIndent}
                  onChange={s.setUseIndent}
                />
              </div>
            </Section>
          </>
        )}

        {tab === 'detail' && (
          <>
            <Section title="图文细节">
              <div className="space-y-1 rounded-lg border bg-muted/20 p-2.5">
                <Row label="图注来源">
                  <Select value={s.legend} onValueChange={(value) => s.setLegend(value)}>
                    <SelectTrigger className="h-7 w-[140px] rounded-md px-2 text-[11px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {legendOptions.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Row>
                <SwitchRow
                  label="外链接转底部引用"
                  hint="公众号不支持外链点击时使用"
                  checked={s.isCiteStatus}
                  onChange={s.setCiteStatus}
                />
                <SwitchRow
                  label="Mac 风格代码块"
                  checked={s.isMacCodeBlock}
                  onChange={s.setMacCodeBlock}
                />
                <Row label="代码高亮主题">
                  <Select value={s.codeBlockTheme} onValueChange={s.codeBlockThemeChanged}>
                    <SelectTrigger className="h-7 w-[150px] rounded-md px-2 text-[11px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {codeBlockThemeOptions.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Row>
              </div>
            </Section>

            <Section title="样式方案">
              <div className="space-y-2.5 rounded-lg border bg-muted/20 p-2.5">
                <Select value={s.activePresetId} onValueChange={s.selectPreset}>
                  <SelectTrigger className="h-8 rounded-md text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {s.presets.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                        {p.built_in ? '（内置）' : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="flex gap-1.5">
                  <Input
                    value={newPreset}
                    onChange={(e) => setNewPreset(e.target.value)}
                    placeholder="新方案名称"
                    className="h-8 text-xs"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') createPreset()
                    }}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!newPreset.trim()}
                    onClick={createPreset}
                    title="新建样式方案"
                    className="h-8 w-8 p-0"
                  >
                    <Plus />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!currentPreset || currentPreset.built_in || s.presets.length <= 1}
                    onClick={() =>
                      void s
                        .removePreset(s.activePresetId)
                        .then((ok) => ok && toast.success('已删除'))
                    }
                    title="删除当前方案"
                    className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                  >
                    <Trash2 />
                  </Button>
                </div>
                <div className="text-[10px] text-muted-foreground">
                  {s.presetOffline
                    ? '后端未连接，改动仅存本地'
                    : s.presetSavedAt
                      ? `已保存 ${s.presetSavedAt}`
                      : 'CSS 修改会自动保存到服务端'}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 w-full text-xs"
                  onClick={onOpenCss}
                >
                  <Code2 /> 编辑自定义 CSS
                </Button>
              </div>
            </Section>
          </>
        )}

        {tab === 'page' && (
          <>
            <Section title="页面背景">
              <div className="space-y-2.5 rounded-lg border bg-muted/20 p-2.5">
                <div className="flex flex-wrap gap-1.5">
                  {BG_PRESETS.map((color) => (
                    <button
                      key={color || 'transparent'}
                      type="button"
                      title={color || '透明'}
                      onClick={() => s.updateBackground({ background: color })}
                      className={cn(
                        'size-7 rounded-lg border ring-1 ring-black/5 transition-transform hover:scale-105',
                        s.background.background === color && 'ring-2 ring-primary ring-offset-1'
                      )}
                      style={{
                        backgroundColor: color || '#ffffff',
                        backgroundImage: color
                          ? undefined
                          : 'linear-gradient(45deg, #e5e7eb 25%, transparent 25%, transparent 75%, #e5e7eb 75%), linear-gradient(45deg, #e5e7eb 25%, transparent 25%, transparent 75%, #e5e7eb 75%)',
                        backgroundSize: color ? undefined : '8px 8px',
                        backgroundPosition: color ? undefined : '0 0, 4px 4px',
                      }}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <label className="relative size-8 shrink-0 cursor-pointer overflow-hidden rounded-lg border bg-background">
                    <input
                      type="color"
                      value={toHex(s.background.background || '#ffffff')}
                      onChange={(e) => s.updateBackground({ background: e.target.value })}
                      className="absolute -inset-1 cursor-pointer"
                    />
                  </label>
                  <Input
                    value={s.background.background}
                    onChange={(e) => s.updateBackground({ background: e.target.value })}
                    placeholder="透明（留空）或 #faf8f2"
                    className="h-8 text-xs"
                  />
                  {s.background.background && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="h-8 w-8 shrink-0"
                      onClick={() => s.updateBackground({ background: '' })}
                      title="清除背景色"
                    >
                      <Minus />
                    </Button>
                  )}
                </div>
              </div>
            </Section>

            <Section title="背景纹理">
              <div className="grid grid-cols-4 gap-1.5">
                {BACKGROUND_PATTERNS.map((pattern) => {
                  const active = (s.background.pattern || 'none') === pattern.id
                  return (
                    <button
                      key={pattern.id}
                      type="button"
                      title={pattern.label}
                      onClick={() => s.updateBackground({ pattern: pattern.id })}
                      className={cn(
                        'flex flex-col items-center gap-1 rounded-lg border px-1 py-1.5 text-[10px] transition-colors',
                        active
                          ? 'border-primary bg-primary/10 font-medium text-primary'
                          : 'border-border bg-background text-muted-foreground hover:border-primary/40'
                      )}
                    >
                      <span
                        className="size-8 rounded-md border ring-1 ring-black/5"
                        style={{
                          backgroundColor: pattern.swatch,
                          backgroundImage:
                            pattern.id === 'none'
                              ? undefined
                              : pattern.style?.match(/background-image:(.*?);/)?.[1],
                          backgroundSize: pattern.style?.match(/background-size:(.*?);/)?.[1],
                        }}
                      />
                      {pattern.label}
                    </button>
                  )
                })}
              </div>
              <p className="text-[10px] leading-4 text-muted-foreground">
                纹理通过 CSS 背景实现，公众号可能过滤；需要完全保真请使用导出 HTML。
              </p>
            </Section>

            <Section title="边距与背景图">
              <div className="space-y-2.5 rounded-lg border bg-muted/20 p-2.5">
                <Row label="内边距 (px)">
                  <Input
                    type="number"
                    min={0}
                    max={80}
                    value={s.background.padding}
                    onChange={(e) => s.updateBackground({ padding: Number(e.target.value) || 0 })}
                    className="h-8 w-24 text-xs"
                  />
                </Row>
                <div className="space-y-1.5">
                  <div className="text-xs text-foreground/80">背景图 URL</div>
                  <Input
                    value={s.background.backgroundImage}
                    onChange={(e) => s.updateBackground({ backgroundImage: e.target.value })}
                    placeholder="https://..."
                    className="h-8 text-xs"
                  />
                </div>
              </div>
            </Section>

            <Section title="文末作者介绍">
              <div className="space-y-2.5 rounded-lg border bg-muted/20 p-2.5">
                <SwitchRow
                  label="显示文末作者介绍"
                  hint="随预览、复制和导出 HTML 一起输出，不写入 Markdown 正文"
                  checked={s.authorIntroEnabled}
                  onChange={s.setAuthorIntroEnabled}
                />
                <Textarea
                  value={s.authorIntro}
                  onChange={(e) => s.setAuthorIntro(e.target.value)}
                  placeholder="例如：我是墨格作者，分享公众号排版与内容创作方法。"
                  rows={3}
                  maxLength={500}
                  className="min-h-16 text-xs"
                  aria-label="文末作者介绍"
                />
              </div>
            </Section>

            <div className="flex items-start gap-2 rounded-lg border border-dashed bg-muted/20 px-3 py-2.5 text-[11px] leading-5 text-muted-foreground">
              <Palette className="mt-0.5 size-3.5 shrink-0" />
              背景色与背景图会应用到复制/导出的文章外层，适合做节日特辑或品牌统一底色。
            </div>
          </>
        )}
      </div>
    </aside>
  )
}
