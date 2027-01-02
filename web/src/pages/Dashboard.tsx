import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArchiveRestore,
  ArrowRight,
  CheckCircle2,
  FilePenLine,
  FileText,
  LayoutTemplate,
  Plug,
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

      <div className="moge-kpi-grid grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => (
              <Card key={i}>
                <CardHeader className="gap-2">
                  <div className="flex items-center justify-between">
                    <span className="moge-skel h-4 w-24" />
                    <span className="flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                      <span className="moge-skel size-4" />
                    </span>
                  </div>
                  <span
                    className={i === 0 ? 'moge-skel h-[53px] w-16' : 'moge-skel h-[34px] w-16'}
                  />
                  <span className="moge-skel h-4 w-32" />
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
                    <CardTitle className="moge-kpi-value text-3xl tabular-nums">
                      {stat.value}
                    </CardTitle>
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
            {loading ? (
              <div className="flex h-44 items-end gap-2 pt-2" aria-hidden="true">
                {[42, 84, 56, 98, 70, 112, 60].map((h, i) => (
                  <div key={i} className="flex flex-1 flex-col items-center gap-2">
                    <div className="flex h-[140px] w-full items-end">
                      <span
                        className="moge-skel w-full"
                        style={{ height: `${h}px`, borderRadius: '6px 6px 0 0' }}
                      />
                    </div>
                    <span className="moge-skel h-4 w-8" />
                  </div>
                ))}
              </div>
            ) : data ? (
              <div className="flex h-44 items-end gap-2 pt-2">
                {data.trend.map((point) => {
                  const height = Math.max(6, Math.round((point.count / maxTrend) * 140))
                  return (
                    <div key={point.date} className="flex flex-1 flex-col items-center gap-2">
                      <div className="flex h-[140px] w-full items-end">
                        <div
                          className="moge-trend-bar w-full transition-all hover:brightness-110"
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
                暂无数据
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">快捷入口</CardTitle>
          </CardHeader>
          <CardContent className="moge-quick">
            <button
              type="button"
              onClick={() => navigate('/templates')}
              className="moge-quick-hero text-left"
            >
              <div className="moge-quick-hero-top">
                <LayoutTemplate className="size-4" />
                <ArrowRight className="size-4" />
              </div>
              <div className="moge-quick-title">浏览文章模板</div>
              <div className="moge-quick-desc">套用排版样式，直接开始创作</div>
              <div className="moge-quick-lines">
                <i />
                <i />
                <i />
              </div>
            </button>
            <div className="moge-quick-pair">
              <button
                type="button"
                onClick={() => navigate('/backup')}
                className="moge-quick-mini text-left"
              >
                <ArchiveRestore className="size-4" />
                <b>备份与导入</b>
                <small>归档与恢复</small>
              </button>
              <button
                type="button"
                onClick={() => navigate('/mcp-access')}
                className="moge-quick-mini text-left"
              >
                <Plug className="size-4" />
                <b>MCP 接入</b>
                <small>令牌与工具</small>
              </button>
            </div>
            <Link to="/presets" className="moge-quick-foot">
              <span>样式方案</span>
              <span>
                {loading ? (
                  <span className="moge-skel moge-skel-inline h-3 w-6" />
                ) : (
                  (data?.presets ?? '-')
                )}{' '}
                套 <ArrowRight className="ml-1 inline size-3" />
              </span>
            </Link>
          </CardContent>
        </Card>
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
          {loading ? (
            <div className="moge-recent" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <div key={i} className="moge-recent-item">
                  <span className="moge-skel h-[21px] w-2/5" />
                  <div className="moge-recent-meta">
                    <span className="moge-skel h-[17px] w-56" />
                  </div>
                </div>
              ))}
            </div>
          ) : data && data.recent.length > 0 ? (
            <div className="moge-recent">
              {data.recent.map((article) => (
                <button
                  key={article.id}
                  type="button"
                  className="moge-recent-item w-full text-left"
                  onClick={() => navigate(`/design/${article.id}`)}
                >
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="moge-recent-title truncate">
                      {article.title || '未命名文章'}
                    </span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">排版 →</span>
                  </div>
                  <div className="moge-recent-meta">
                    <span className="inline-flex items-center gap-1.5">
                      <i
                        className="inline-block size-1.5 rounded-full"
                        style={{
                          background:
                            article.status === 'published' ? 'var(--success)' : 'var(--warning)',
                        }}
                      />
                      {article.status === 'published' ? '已发布' : '草稿'}
                    </span>
                    <span className="moge-recent-sep">·</span>
                    <span>{article.author || '-'}</span>
                    <span className="moge-recent-sep">·</span>
                    <span className="tabular-nums">{article.word_count} 字</span>
                    <span className="moge-recent-sep">·</span>
                    <span className="tabular-nums">{formatTime(article.updated_at)}</span>
                  </div>
                </button>
              ))}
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
