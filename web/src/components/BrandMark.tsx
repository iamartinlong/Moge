import { useId } from 'react'
import { cn } from '@/lib/utils'

/**
 * 墨格 MOGE 品牌标识：
 * 渐变墨青底 + 版式网格块 + 一点朱砂橙，寓意「落笔有章，排版有格」。
 */
export function BrandMark({ className }: { className?: string }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8 shrink-0', className)} aria-hidden="true">
      <defs>
        <linearGradient
          id={`moge-bg-${id}`}
          x1="2"
          y1="2"
          x2="30"
          y2="30"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#16A394" />
          <stop offset="1" stopColor="#0B5F57" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill={`url(#moge-bg-${id})`} />
      <rect x="7.5" y="7.5" width="7.5" height="7.5" rx="2" fill="#FFFFFF" fillOpacity="0.96" />
      <rect x="17.5" y="7.5" width="7" height="7.5" rx="2" fill="#FFFFFF" fillOpacity="0.55" />
      <rect x="7.5" y="17.5" width="17" height="3.2" rx="1.6" fill="#FFFFFF" fillOpacity="0.82" />
      <rect x="7.5" y="22.8" width="9.5" height="3.2" rx="1.6" fill="#FFFFFF" fillOpacity="0.55" />
      <circle cx="23.5" cy="24.4" r="2.1" fill="#F2A65A" />
    </svg>
  )
}

export function BrandLockup({
  compact = false,
  inverted = false,
  className,
}: {
  compact?: boolean
  inverted?: boolean
  className?: string
}) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <BrandMark className={compact ? 'size-7' : 'size-8'} />
      {!compact && (
        <div className="flex min-w-0 flex-col leading-tight">
          <span
            className={cn(
              'flex items-baseline gap-1.5 text-sm font-semibold tracking-wide',
              inverted && 'text-white'
            )}
          >
            墨格
            <span
              className={cn(
                'text-[10px] font-semibold tracking-[0.18em]',
                inverted ? 'text-white/60' : 'text-muted-foreground'
              )}
            >
              MOGE
            </span>
          </span>
          <span
            className={cn(
              'truncate text-[11px]',
              inverted ? 'text-white/55' : 'text-muted-foreground'
            )}
          >
            微信文章编辑器
          </span>
        </div>
      )}
    </div>
  )
}
