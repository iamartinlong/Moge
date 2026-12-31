import { useRef } from 'react'
import { Loader2, Upload } from 'lucide-react'
import { cn } from '@/lib/utils'

export function ImageUploadCard({
  uploading,
  dragOver,
  uploadGroupLabel,
  onFilesSelected,
}: {
  uploading: boolean
  dragOver: boolean
  uploadGroupLabel?: string
  onFilesSelected: (files: FileList | File[]) => void
}) {
  const inputRef = useRef<HTMLInputElement | null>(null)

  return (
    <div
      className={cn(
        'relative flex h-full flex-col items-center justify-center rounded-xl border-2 border-dashed bg-muted/20 text-center transition-colors',
        dragOver && 'border-primary bg-primary/5'
      )}
    >
      <div className="invisible aspect-square w-full" aria-hidden="true" />
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) onFilesSelected(e.target.files)
          e.target.value = ''
        }}
      />
      <button
        type="button"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
        className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-lg p-3 outline-none transition-colors hover:bg-primary/5 focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-wait"
        title="上传图片"
      >
        <span className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
          {uploading ? <Loader2 className="size-5 animate-spin" /> : <Upload className="size-5" />}
        </span>
        <span className="text-sm font-medium">{uploading ? '正在上传…' : '上传图片'}</span>
        <span className="text-[11px] leading-4 text-muted-foreground">
          点击选择，或拖拽图片到此
          <br />
          PNG / JPG / GIF / WEBP · ≤ 10MB
        </span>
        {uploadGroupLabel && (
          <span className="max-w-full truncate text-[11px] text-primary">
            上传到「{uploadGroupLabel}」
          </span>
        )}
      </button>
    </div>
  )
}
