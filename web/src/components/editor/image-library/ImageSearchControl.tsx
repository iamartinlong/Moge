import { useEffect, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'

export function ImageSearchControl({
  value,
  onChange,
  wide = false,
}: {
  value: string
  onChange: (value: string) => void
  wide?: boolean
}) {
  const [open, setOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const wrapRef = useRef<HTMLDivElement | null>(null)

  const close = () => {
    setOpen(false)
    onChange('')
  }

  useEffect(() => {
    if (!open) return
    const timer = setTimeout(() => inputRef.current?.focus(), 140)
    return () => clearTimeout(timer)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (!wrapRef.current || wrapRef.current.contains(e.target as Node)) return
      // 失去焦点时如果已有搜索内容，保持展开状态与搜索结果不变
      if (!value.trim()) close()
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, value])

  return (
    <div
      ref={wrapRef}
      onBlur={(e) => {
        if (wrapRef.current?.contains(e.relatedTarget as Node | null)) return
        if (!value.trim()) close()
      }}
      className={cn(
        'relative flex h-8 shrink-0 items-center overflow-hidden rounded-lg border transition-all duration-300 ease-out',
        open
          ? 'border-input bg-transparent shadow-xs focus-within:ring-2 focus-within:ring-ring/50 ' +
              (wide ? 'w-64' : 'w-44')
          : 'w-8 border-transparent hover:bg-accent'
      )}
    >
      <button
        type="button"
        className="flex size-8 shrink-0 items-center justify-center text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none"
        title={open ? '收起搜索' : '搜索图片'}
        aria-label={open ? '收起搜索' : '搜索图片'}
        aria-expanded={open}
        onClick={() => {
          if (open) close()
          else setOpen(true)
        }}
      >
        <Search className="size-3.5" />
      </button>
      <input
        ref={inputRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') close()
        }}
        placeholder="搜索图片名称或关键字…"
        maxLength={100}
        tabIndex={open ? 0 : -1}
        className={cn(
          'h-full min-w-0 flex-1 bg-transparent pr-7 text-xs text-foreground outline-none placeholder:text-muted-foreground transition-opacity duration-200',
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        )}
      />
      {open && value && (
        <button
          type="button"
          className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
          title="清除搜索"
          onClick={() => {
            onChange('')
            inputRef.current?.focus()
          }}
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  )
}
