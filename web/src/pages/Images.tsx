import { ImageLibraryManager } from '@/components/editor/ImageLibraryModal'
import { useAccountStore } from '@/stores/account'

export function ImagesPage() {
  const activeAccount = useAccountStore((s) => s.activeAccount)
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">图片库</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          当前公众号：
          <span className="font-medium text-foreground">{activeAccount?.name || '我的公众号'}</span>
          。管理该公众号的文章素材图片，上传后在排版工作台通过「插入 →
          图片库」选择图片，复制到公众号时会自动转为内嵌图片。
        </p>
      </div>

      <div className="rounded-xl border bg-card p-4 shadow-xs">
        <ImageLibraryManager showHeader />
      </div>
    </div>
  )
}
