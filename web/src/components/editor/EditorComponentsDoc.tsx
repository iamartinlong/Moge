import { useCallback, useEffect, useState } from 'react'
import { BookOpenText, Copy, Download, ExternalLink, Loader2, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { apiErrorText } from '@/lib/api'
import { componentCount } from '@/packages/registry'
import { copyText, cn } from '@/lib/utils'

const LLMS_PATH = '/llms.txt'
const LLMS_FILE_NAME = 'llms.txt'

export function EditorComponentsDoc({ className }: { className?: string }) {
  const [content, setContent] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const fileUrl = `${window.location.origin}${LLMS_PATH}`

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch(LLMS_PATH, { credentials: 'same-origin' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setContent(await res.text())
    } catch (e) {
      setError(apiErrorText(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const copyContent = async () => {
    if (!content) return
    try {
      await copyText(content)
      toast.success('组件 llms.txt 已复制')
    } catch {
      toast.error('复制失败，请使用「打开原始文件」查看')
    }
  }

  const copyUrl = async () => {
    try {
      await copyText(fileUrl)
      toast.success('文件地址已复制')
    } catch {
      toast.error('复制失败，请手动复制')
    }
  }

  const download = () => {
    if (!content) return
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = LLMS_FILE_NAME
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className={cn('grid gap-4 xl:grid-cols-[380px_1fr]', className)}>
      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <BookOpenText className="size-5" />
              </span>
              <div>
                <CardTitle className="text-base">编辑器组件 llms.txt</CardTitle>
                <CardDescription className="mt-1 font-mono text-xs">/llms.txt</CardDescription>
              </div>
            </div>
            <Badge variant="secondary">Agent 指南</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p className="text-xs leading-5 text-muted-foreground">
            汇总 {componentCount} 个编辑器组件的
            Key、语法与完整示例，以及图片、Mermaid、标题层级等排版规范，方便 Agent 通过 MCP
            创建带自定义组件排版的文章。
          </p>
          <div className="flex flex-wrap gap-1.5">
            {[`${componentCount} 个组件`, 'Markdown 语法', 'Agent 可读'].map((tag) => (
              <Badge key={tag} variant="outline">
                {tag}
              </Badge>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => void copyContent()} disabled={!content || loading}>
              <Copy /> 复制 llms.txt
            </Button>
            <Button size="sm" variant="outline" onClick={download} disabled={!content || loading}>
              <Download /> 下载 llms.txt
            </Button>
            <Button size="sm" variant="outline" asChild>
              <a href={LLMS_PATH} target="_blank" rel="noreferrer">
                <ExternalLink /> 打开原始文件
              </a>
            </Button>
          </div>
          <div className="space-y-2 rounded-lg border bg-muted/30 p-3 text-xs leading-5 text-muted-foreground">
            <div className="font-medium text-foreground">使用方式</div>
            <p>
              让 Agent
              读取当前文件地址，作为编写自定义排版组件的规范；或下载后放入项目上下文/自定义指令。
            </p>
            <div className="flex items-center gap-1.5 rounded-md border bg-background px-2 py-1.5 font-mono text-[11px]">
              <span className="min-w-0 flex-1 truncate">{fileUrl}</span>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => void copyUrl()}
                title="复制文件地址"
              >
                <Copy />
              </Button>
            </div>
            <p>
              组件使用 Markdown 围栏代码块书写，例如 <code>```Card01</code>
              ；每个组件的字段顺序可参考文件中的完整示例。
            </p>
          </div>
        </CardContent>
      </Card>

      <Card className="min-w-0">
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="text-base">llms.txt 预览</CardTitle>
            <CardDescription>Agent 可直接读取的编辑器组件说明</CardDescription>
          </div>
          <Badge variant="outline" className="font-mono text-[10px]">
            llms.txt
          </Badge>
        </CardHeader>
        <CardContent className="min-w-0">
          {loading ? (
            <div className="flex h-40 items-center justify-center text-muted-foreground">
              <Loader2 className="size-5 animate-spin" />
            </div>
          ) : error ? (
            <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
              <span>加载 llms.txt 失败：{error}</span>
              <Button variant="outline" size="sm" onClick={() => void load()}>
                <RefreshCw /> 重试
              </Button>
            </div>
          ) : (
            <pre className="max-h-[560px] w-full max-w-full overflow-auto whitespace-pre-wrap break-words rounded-lg border bg-muted/40 p-4 font-mono text-xs leading-5">
              {content}
            </pre>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
