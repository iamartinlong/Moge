import { AlertTriangle, CheckCircle2, Copy, Info, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { PreflightIssue, PreflightResult } from '@/lib/preflight'
import { copyText } from '@/lib/utils'

const SEVERITY_META: Record<
  PreflightIssue['severity'],
  { label: string; icon: typeof AlertTriangle; className: string }
> = {
  error: {
    label: '必须处理',
    icon: XCircle,
    className: 'text-destructive',
  },
  warning: {
    label: '建议检查',
    icon: AlertTriangle,
    className: 'text-warning',
  },
  info: {
    label: '提示',
    icon: Info,
    className: 'text-muted-foreground',
  },
}

export function PreflightDialog({
  open,
  result,
  onOpenChange,
  onCopyAnyway,
  onExportHtml,
}: {
  open: boolean
  result: PreflightResult
  onOpenChange: (open: boolean) => void
  onCopyAnyway: () => void
  onExportHtml: () => void
}) {
  const handleCopyUrls = async () => {
    if (!result.externalImageUrls.length) return
    try {
      await copyText(result.externalImageUrls.join('\n'))
      toast.success(`已复制 ${result.externalImageUrls.length} 个外链图片地址`)
    } catch {
      toast.error('复制失败')
    }
  }

  const errorCount = result.issues.filter((item) => item.severity === 'error').length

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CheckCircle2 className="size-4 text-primary" /> 发布前检查
          </DialogTitle>
          <DialogDescription>
            复制到公众号前检查图片地址、表格与链接风险。检查不等于公众号兼容性认证，粘贴后仍建议在手机预览中核对。
          </DialogDescription>
        </DialogHeader>

        {result.issues.length === 0 ? (
          <div className="rounded-lg border bg-muted/20 px-4 py-8 text-center text-sm text-muted-foreground">
            未发现需要预先处理的项目。
          </div>
        ) : (
          <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
            {result.issues.map((issue) => {
              const meta = SEVERITY_META[issue.severity]
              const Icon = meta.icon
              return (
                <div key={issue.key} className="flex gap-2.5 rounded-lg border bg-card px-3 py-2.5">
                  <Icon className={`mt-0.5 size-4 shrink-0 ${meta.className}`} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium">
                      <span>{issue.title}</span>
                      <span className={`text-[10px] font-normal ${meta.className}`}>
                        {meta.label}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] leading-5 text-muted-foreground">
                      {issue.detail}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {result.externalImageUrls.length > 0 ? (
          <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted/20 px-3 py-2 text-[11px] text-muted-foreground">
            <span>共检测到 {result.externalImageUrls.length} 个外链图片地址</span>
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={() => void handleCopyUrls()}
            >
              <Copy className="!size-3" /> 复制地址清单
            </Button>
          </div>
        ) : null}

        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            关闭
          </Button>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onExportHtml}>
              导出 HTML
            </Button>
            <Button variant={errorCount > 0 ? 'secondary' : 'default'} onClick={onCopyAnyway}>
              仍然复制到公众号
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
