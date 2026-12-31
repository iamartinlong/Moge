import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  CheckCircle2,
  FilePenLine,
  FileText,
  LayoutTemplate,
  Loader2,
  Plus,
  TrendingUp,
} from 'lucide-react'
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { apiDashboard, apiErrorText, type DashboardData } from '@/lib/api'
import { useAuthStore } from '@/stores/auth'
import { useAccountStore } from '@/stores/account'
import { formatTime } from '@/lib/utils'

export function DashboardPage() {
  const { user } = useAuthStore()
  const activeAccount = useAccountStore((s) => s.activeAccount)
  const navigate = useNavigate()
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setData(await apiDashboard())
    } catch (e) {
      setError(apiErrorText(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const stats = data
    ? [
        { label: '全部文章', value: data.total, desc: '文章库中的全部内容', icon: FileText },
        { label: '草稿', value: data.drafts, desc: '仍在打磨中的文章', icon: FilePenLine },
        { label: '已发布', value: data.published, desc: '已完成发布的文章', icon: CheckCircle2 },
        {
          label: '近 7 天更新',
          value: data.updated_last_7d,
          desc: '最近一周有改动的文章',
          icon: TrendingUp,
        },
      ]
    : []

  const maxTrend = Math.max(1, ...(data?.trend.map((t) => t.count) ?? [0]))

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">概览</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            欢迎回来{user?.username ? `，${user.username}` : ''}。当前公众号：
            <span className="font-medium text-foreground">
              {activeAccount?.name || '我的公众号'}
            </span>
            ，这里是你今天的内容工作台。
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => navigate('/templates')}>
            <LayoutTemplate /> 从模板创建
          </Button>
          <Button onClick={() => navigate('/design')}>
            <Plus /> 新建文章
          </Button>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            重试
          </Button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {loading && !data
          ? Array.from({ length: 4 }).map((_, i) => (
              <Card key={i} className="animate-pulse">
                <CardHeader className="gap-3">
                  <div className="h-4 w-24 rounded bg-muted" />
                  <div className="h-8 w-16 rounded bg-muted" />
                  <div className="h-3 w-32 rounded bg-muted" />
                </CardHeader>
              </Card>
            ))
          : stats.map((stat) => {
              const Icon = stat.icon
              return (
                <Card key={stat.label}>
                  <CardHeader className="gap-2">
                    <div className="flex items-center justify-between">
                      <CardDescription>{stat.label}</CardDescription>
                      <span className="flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                        <Icon className="size-4" />
                      </span>
                    </div>
                    <CardTitle className="text-3xl tabular-nums">{stat.value}</CardTitle>
                    <div className="text-xs text-muted-foreground">{stat.desc}</div>
                  </CardHeader>
                </Card>
              )
            })}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="text-base">近 7 天更新趋势</CardTitle>
              <CardDescription className="mt-1">按文章最后更新时间统计</CardDescription>
            </div>
            <Badge variant="outline">7 天</Badge>
          </CardHeader>
          <CardContent>
            {data ? (
              <div className="flex h-44 items-end gap-2 pt-2">
                {data.trend.map((point) => {
                  const height = Math.max(6, Math.round((point.count / maxTrend) * 140))
                  return (
                    <div key={point.date} className="flex flex-1 flex-col items-center gap-2">
                      <div className="flex h-[140px] w-full items-end">
                        <div
                          className="w-full rounded-t-md bg-primary/80 transition-all hover:bg-primary"
                          style={{ height: `${height}px` }}
                          title={`${point.date}: ${point.count} 篇`}
                        />
                      </div>
                      <span className="text-[11px] text-muted-foreground">
                        {point.date.slice(5)}
                      </span>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="flex h-44 items-center justify-center text-sm text-muted-foreground">
                {loading ? <Loader2 className="size-4 animate-spin" /> : '暂无数据'}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="grid gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">快捷入口</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              <Button
                variant="outline"
                className="justify-between"
                onClick={() => navigate('/templates')}
              >
                <span className="flex items-center gap-2">
                  <LayoutTemplate className="size-4" /> 浏览文章模板
                </span>
                <ArrowRight className="size-4" />
              </Button>
              <Button
                variant="outline"
                className="justify-between"
                onClick={() => navigate('/backup')}
              >
                <span className="flex items-center gap-2">
                  <FileText className="size-4" /> 备份与导入
                </span>
                <ArrowRight className="size-4" />
              </Button>
              <Button
                variant="outline"
                className="justify-between"
                onClick={() => navigate('/mcp-access')}
              >
                <span className="flex items-center gap-2">
                  <TrendingUp className="size-4" /> MCP 接入
                </span>
                <ArrowRight className="size-4" />
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">样式方案</CardTitle>
              <CardDescription>当前可用的排版样式方案</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-semibold tabular-nums">{data?.presets ?? '-'}</div>
              <Link
                to="/presets"
                className="mt-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
              >
                管理样式方案 <ArrowRight className="size-3.5" />
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="text-base">最近文章</CardTitle>
            <CardDescription className="mt-1">最近编辑过的文章</CardDescription>
          </div>
          <Button variant="ghost" size="sm" onClick={() => navigate('/articles')}>
            查看全部 <ArrowRight />
          </Button>
        </CardHeader>
        <CardContent>
          {loading && !data ? (
            <div className="flex h-32 items-center justify-center text-muted-foreground">
              <Loader2 className="size-5 animate-spin" />
            </div>
          ) : data && data.recent.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="px-2 py-2.5 font-medium">标题</th>
                    <th className="px-2 py-2.5 font-medium">状态</th>
                    <th className="px-2 py-2.5 font-medium">作者</th>
                    <th className="px-2 py-2.5 font-medium">字数</th>
                    <th className="px-2 py-2.5 font-medium">更新时间</th>
                    <th className="px-2 py-2.5 text-right font-medium">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recent.map((article) => (
                    <tr key={article.id} className="border-b last:border-0 hover:bg-muted/40">
                      <td className="max-w-[320px] px-2 py-2.5">
                        <button
                          className="truncate font-medium hover:underline"
                          onClick={() => navigate(`/design/${article.id}`)}
                        >
                          {article.title || '未命名文章'}
                        </button>
                      </td>
                      <td className="px-2 py-2.5">
                        <Badge variant={article.status === 'published' ? 'success' : 'secondary'}>
                          {article.status === 'published' ? '已发布' : '草稿'}
                        </Badge>
                      </td>
                      <td className="px-2 py-2.5 text-muted-foreground">{article.author || '-'}</td>
                      <td className="px-2 py-2.5 tabular-nums text-muted-foreground">
                        {article.word_count}
                      </td>
                      <td className="px-2 py-2.5 text-muted-foreground">
                        {formatTime(article.updated_at)}
                      </td>
                      <td className="px-2 py-2.5 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => navigate(`/design/${article.id}`)}
                        >
                          排版
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-3 py-10 text-sm text-muted-foreground">
              <FileText className="size-8 opacity-40" />
              还没有文章，点「新建文章」开始创作
              <Button size="sm" onClick={() => navigate('/design')}>
                <Plus /> 新建文章
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
