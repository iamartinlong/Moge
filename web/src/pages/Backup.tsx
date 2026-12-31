import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArchiveRestore,
  Database,
  Download,
  FileUp,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { Checkbox } from '@/components/ui/primitives'
import { useAccountStore } from '@/stores/account'
import {
  apiCreateArticle,
  apiDownloadBackup,
  apiErrorText,
  apiHealth,
  apiImportBackup,
  apiReindex,
  type HealthInfo,
} from '@/lib/api'

export function BackupPage() {
  const navigate = useNavigate()
  const activeAccount = useAccountStore((s) => s.activeAccount)
  const accountId = useAccountStore((s) => s.activeAccountId)
  const [health, setHealth] = useState<HealthInfo | null>(null)
  const [busy, setBusy] = useState('')
  const [pendingBackup, setPendingBackup] = useState<File | null>(null)
  const [restoreConfig, setRestoreConfig] = useState(false)
  const backupInputRef = useRef<HTMLInputElement | null>(null)
  const markdownInputRef = useRef<HTMLInputElement | null>(null)

  const loadHealth = useCallback(async () => {
    try {
      setHealth(await apiHealth())
    } catch {
      setHealth(null)
    }
  }, [])

  useEffect(() => {
    void loadHealth()
  }, [loadHealth])

  const downloadBackup = async () => {
    setBusy('download')
    try {
      const blob = await apiDownloadBackup()
      const now = new Date()
      const pad = (n: number) => String(n).padStart(2, '0')
      const filename = `moge-backup-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.zip`
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      link.click()
      URL.revokeObjectURL(url)
      toast.success('备份已下载')
    } catch (e) {
      toast.error(`备份下载失败：${apiErrorText(e)}`)
    } finally {
      setBusy('')
    }
  }

  const importBackup = async (file: File) => {
    setBusy('import')
    try {
      const res = await apiImportBackup(file, restoreConfig)
      toast.success(
        `已导入 ${res.imported_articles} 篇文章、${res.imported_drawings ?? 0} 个绘图` +
          (res.config_restored ? '，并已恢复全局样式方案与设置' : '，全局样式方案与设置保持不变') +
          `；原库已存为 ${res.safety_backup}`
      )
      setRestoreConfig(false)
      const thumbnailIds = res.imported_drawing_ids ?? []
      if (thumbnailIds.length > 0) {
        void (async () => {
          try {
            const { regenerateDrawingThumbnails } = await import('@/lib/excalidrawScene')
            const { generated } = await regenerateDrawingThumbnails(
              thumbnailIds,
              accountId || undefined
            )
            if (generated > 0) toast.success(`已重建 ${generated} 个绘图缩略图`)
          } catch {
            // 缩略图是派生数据，失败时下次在编辑器中打开绘图会再次补生成
          }
        })()
      }
      await loadHealth()
    } catch (e) {
      toast.error(`导入失败：${apiErrorText(e)}`)
    } finally {
      setBusy('')
    }
  }

  const importMarkdown = async (file: File) => {
    setBusy('markdown')
    try {
      const text = await file.text()
      const title = file.name.replace(/\.(md|markdown)$/i, '')
      const created = await apiCreateArticle(title, text)
      toast.success(`已导入「${created.title}」`, {
        action: { label: '去排版', onClick: () => navigate(`/design/${created.id}`) },
      })
      await loadHealth()
    } catch (e) {
      toast.error(`导入失败：${apiErrorText(e)}`)
    } finally {
      setBusy('')
    }
  }

  const reindex = async () => {
    setBusy('reindex')
    try {
      const res = await apiReindex()
      toast.success(`索引已重建：${res.articles} 篇文章，全文检索${res.fts ? '可用' : '不可用'}`)
      await loadHealth()
    } catch (e) {
      toast.error(apiErrorText(e))
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">导入与备份</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          当前公众号：
          <span className="font-medium text-foreground">{activeAccount?.name || '我的公众号'}</span>
          。文章以 Markdown 文件为唯一真相源，绘图以 .excalidraw
          场景文件保存；备份与导入作用于当前公众号的文章与绘图；样式方案与全局设置随包保存，但导入时默认不覆盖，需显式勾选恢复。备份不包含图片库素材、公众号列表与访问令牌。
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <span className="flex size-8 items-center justify-center rounded-lg bg-muted">
                <Download className="size-4" />
              </span>
              <div>
                <CardTitle className="text-base">下载当前公众号备份</CardTitle>
                <CardDescription>
                  打包当前公众号文章 md、绘图场景、全局样式方案与设置
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <Button onClick={() => void downloadBackup()} disabled={busy === 'download'}>
              {busy === 'download' ? <Loader2 className="animate-spin" /> : <Download />}
              下载备份包
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <span className="flex size-8 items-center justify-center rounded-lg bg-muted">
                <ArchiveRestore className="size-4" />
              </span>
              <div>
                <CardTitle className="text-base">导入到当前公众号</CardTitle>
                <CardDescription>
                  同名文章与绘图覆盖到当前公众号；默认保留现有全局样式方案与设置，导入前自动保留安全快照
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <input
              ref={backupInputRef}
              type="file"
              accept=".zip,application/zip"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) setPendingBackup(file)
                e.target.value = ''
              }}
            />
            <Button
              variant="outline"
              onClick={() => backupInputRef.current?.click()}
              disabled={busy === 'import'}
            >
              {busy === 'import' ? <Loader2 className="animate-spin" /> : <Upload />}
              选择备份包
            </Button>
            <label className="mt-3 flex cursor-pointer items-start gap-2 text-xs leading-5 text-muted-foreground">
              <Checkbox
                checked={restoreConfig}
                onCheckedChange={(v) => setRestoreConfig(v === true)}
                className="mt-0.5"
              />
              <span>同时恢复备份中的全局样式方案与设置（会覆盖所有公众号的全局配置）</span>
            </label>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <span className="flex size-8 items-center justify-center rounded-lg bg-muted">
                <FileUp className="size-4" />
              </span>
              <div>
                <CardTitle className="text-base">导入 Markdown</CardTitle>
                <CardDescription>把本地 .md 文件导入为文章草稿</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <input
              ref={markdownInputRef}
              type="file"
              accept=".md,.markdown,text/markdown"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) void importMarkdown(file)
                e.target.value = ''
              }}
            />
            <Button
              variant="outline"
              onClick={() => markdownInputRef.current?.click()}
              disabled={busy === 'markdown'}
            >
              {busy === 'markdown' ? <Loader2 className="animate-spin" /> : <FileUp />}
              选择 Markdown 文件
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <span className="flex size-8 items-center justify-center rounded-lg bg-muted">
                <Database className="size-4" />
              </span>
              <div>
                <CardTitle className="text-base">系统状态与索引</CardTitle>
                <CardDescription>
                  {health
                    ? `版本 ${health.version} · ${health.articles} 篇文章 · 全文检索${health.fts ? '可用' : '不可用'}`
                    : '正在读取系统状态…'}
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex items-center gap-2">
            <Button variant="outline" onClick={() => void loadHealth()}>
              <RefreshCw /> 刷新状态
            </Button>
            <Button variant="outline" onClick={() => void reindex()} disabled={busy === 'reindex'}>
              {busy === 'reindex' ? <Loader2 className="animate-spin" /> : <Database />}
              重建索引
            </Button>
          </CardContent>
        </Card>
      </div>

      <div className="flex items-start gap-2 rounded-lg border bg-muted/30 px-4 py-3 text-xs leading-5 text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" />
        建议定期下载备份包并保存到其他磁盘。导入备份后，文章会立刻出现在文章库中；账号密码与 MCP
        访问令牌不会被备份覆盖。
      </div>

      <ConfirmDialog
        open={!!pendingBackup}
        onOpenChange={(open) => !open && setPendingBackup(null)}
        title="导入备份"
        description={
          <span>
            当前公众号中的同名文章将被备份包覆盖，包外文章保留；
            {restoreConfig
              ? ' 同时会用备份包整体替换全局样式方案与设置（影响所有公众号）。'
              : ' 全局样式方案与设置保持不变。'}
            导入前服务端会自动留一份安全备份。确定继续？
          </span>
        }
        confirmText="开始导入"
        onConfirm={async () => {
          if (pendingBackup) await importBackup(pendingBackup)
          setPendingBackup(null)
        }}
      />
    </div>
  )
}
