import { cn } from '@/lib/utils'
import type { Account } from '@/lib/api'

export function AccountAvatar({
  account,
  className,
  textClassName,
}: {
  account: Pick<Account, 'name' | 'color' | 'avatar'> | null | undefined
  className?: string
  textClassName?: string
}) {
  const name = account?.name?.trim() || '公'
  const color = account?.color || '#0f766e'
  if (account?.avatar) {
    return (
      <img
        src={account.avatar}
        alt={name}
        className={cn('size-8 shrink-0 rounded-lg object-cover', className)}
      />
    )
  }
  return (
    <span
      className={cn(
        'flex size-8 shrink-0 items-center justify-center rounded-lg text-xs font-semibold text-white',
        className
      )}
      style={{ backgroundColor: color }}
      aria-hidden="true"
    >
      <span className={textClassName}>{Array.from(name)[0]?.toUpperCase()}</span>
    </span>
  )
}
