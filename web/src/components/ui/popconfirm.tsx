import { useRef, useState, type ReactNode } from 'react'
import { Button } from './button'
import { Popover, PopoverContent, PopoverTrigger } from './popover'

export function Popconfirm({
  children,
  title,
  description,
  confirmText = '确定',
  cancelText = '取消',
  destructive = false,
  onConfirm,
  side = 'bottom',
  align = 'end',
}: {
  children: ReactNode
  title: string
  description?: string
  confirmText?: string
  cancelText?: string
  destructive?: boolean
  onConfirm: () => void | Promise<void>
  side?: 'top' | 'right' | 'bottom' | 'left'
  align?: 'start' | 'center' | 'end'
}) {
  const [open, setOpen] = useState(false)
  const cancelRef = useRef<HTMLButtonElement | null>(null)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        align={align}
        side={side}
        role="alertdialog"
        aria-label={title}
        className="w-64 p-3"
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          cancelRef.current?.focus()
        }}
      >
        <div className="text-xs font-semibold text-foreground">{title}</div>
        {description ? (
          <div className="mt-1 text-[11px] leading-5 text-muted-foreground">{description}</div>
        ) : null}
        <div className="mt-3 flex justify-end gap-1.5">
          <Button
            ref={cancelRef}
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={() => setOpen(false)}
          >
            {cancelText}
          </Button>
          <Button
            type="button"
            variant={destructive ? 'destructive' : 'default'}
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={() => {
              setOpen(false)
              void onConfirm()
            }}
          >
            {confirmText}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
