import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import type { UploadItem } from '@/lib/api'

export function ImageDeleteConfirmDialog({
  targets,
  onOpenChange,
  onConfirm,
}: {
  targets: UploadItem[]
  onOpenChange: (open: boolean) => void
  onConfirm: (targets: UploadItem[]) => Promise<void>
}) {
  return (
    <ConfirmDialog
      open={targets.length > 0}
      onOpenChange={onOpenChange}
      title={targets.length > 1 ? `删除 ${targets.length} 张图片` : '删除图片'}
      description={
        targets.length > 1
          ? '删除后正文中已引用这些图片的地址将无法显示。确定删除所选图片？'
          : '删除后正文中已引用该图片的地址将无法显示。确定删除这张图片？'
      }
      confirmText="删除"
      destructive
      onConfirm={async () => {
        if (!targets.length) return
        await onConfirm(targets)
      }}
    />
  )
}
