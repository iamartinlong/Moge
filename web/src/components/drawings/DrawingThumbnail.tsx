import { useEffect, useState } from 'react'
import { Loader2, Shapes } from 'lucide-react'
import { apiGetDrawingThumbnail } from '@/lib/api'
import { cn } from '@/lib/utils'

export function DrawingThumbnail({
  id,
  hasThumbnail,
  accountId,
  alt,
  className,
}: {
  id: string
  hasThumbnail: boolean
  accountId?: string
  alt: string
  className?: string
}) {
  const [url, setUrl] = useState('')
  const [loading, setLoading] = useState(hasThumbnail)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    let objectUrl = ''
    setUrl('')
    setFailed(false)
    setLoading(hasThumbnail)
    if (!hasThumbnail) return
    apiGetDrawingThumbnail(id, accountId)
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob)
        if (cancelled) {
          URL.revokeObjectURL(objectUrl)
          return
        }
        setUrl(objectUrl)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [id, hasThumbnail, accountId])

  if (url && !failed) {
    return (
      <img
        src={url}
        alt={alt}
        className={cn('h-full w-full object-contain', className)}
        draggable={false}
      />
    )
  }
  return (
    <div
      className={cn(
        'flex h-full w-full items-center justify-center text-muted-foreground',
        className
      )}
    >
      {loading && hasThumbnail ? (
        <Loader2 className="size-6 animate-spin opacity-50" />
      ) : (
        <Shapes className="size-10 opacity-25" strokeWidth={1.5} />
      )}
    </div>
  )
}
