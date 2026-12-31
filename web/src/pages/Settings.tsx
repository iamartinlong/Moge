import { useEffect, useState, type FormEvent } from 'react'
import {
  Database,
  KeyRound,
  Loader2,
  Monitor,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  UserRound,
} from 'lucide-react'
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
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/primitives'
import { apiErrorText, apiHealth, apiReindex, type HealthInfo } from '@/lib/api'
import { useAuthStore } from '@/stores/auth'
import { useThemeStore } from '@/stores/theme'
import { formatDateTime } from '@/lib/utils'

export function SettingsPage() {
  const { user, changePassword } = useAuthStore()
  const { theme, setTheme } = useThemeStore()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [saving, setSaving] = useState(false)
  const [health, setHealth] = useState<HealthInfo | null>(null)
  const [reindexing, setReindexing] = useState(false)

  const loadHealth = async () => {
    try {
      setHealth(await apiHealth())
    } catch {
      setHealth(null)
    }
  }

  useEffect(() => {
    void loadHealth()
  }, [])

  const onChangePassword = async (e: FormEvent) => {
    e.preventDefault()
    if (!current) {
      toast.error('请输入当前密码')
      return
    }
    if (Array.from(next).length < 8) {
      toast.error('新密码至少需要 8 位')
      return
    }
    if (next !== confirm) {
      toast.error('两次输入的新密码不一致')
      return
    }
    setSaving(true)
    try {
      await changePassword(current, next)
      toast.success('密码已更新，其他设备上的登录已失效')
      setCurrent('')
      setNext('')
      setConfirm('')
    } catch (err) {
      toast.error(apiErrorText(err))
    } finally {
      setSaving(false)
    }
  }

  const reindex = async () => {
    setReindexing(true)
    try {
      const res = await apiReindex()
      toast.success(`索引已重建：${res.articles} 篇文章`)
      await loadHealth()
    } catch (e) {
      toast.error(apiErrorText(e))
    } finally {
      setReindexing(false)
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">设置</h1>
        <p className="mt-1 text-sm text-muted-foreground">管理账号安全、界面主题与系统状态。</p>
      </div>

      <Tabs defaultValue="account">
        <TabsList>
          <TabsTrigger value="account">
            <UserRound className="mr-1.5 size-4" /> 账号与安全
          </TabsTrigger>
          <TabsTrigger value="appearance">
            <Monitor className="mr-1.5 size-4" /> 外观
          </TabsTrigger>
          <TabsTrigger value="system">
            <Database className="mr-1.5 size-4" /> 存储与系统
          </TabsTrigger>
        </TabsList>

        <TabsContent value="account" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">管理员账号</CardTitle>
              <CardDescription>当前登录的管理员信息</CardDescription>
            </CardHeader>
            <CardContent className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold uppercase">
                {(user?.username || 'A').slice(0, 1)}
              </span>
              <div>
                <div className="flex items-center gap-2 font-medium">
                  {user?.username || '管理员'}
                  <Badge variant="secondary">唯一管理员</Badge>
                </div>
                <div className="mt-0.5 text-xs text-muted-foreground">
                  创建于 {user?.created_at ? formatDateTime(user.created_at) : '-'}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">修改密码</CardTitle>
              <CardDescription>
                修改成功后，当前浏览器会更新登录态，其他设备上的旧 JWT 会立即失效。
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={onChangePassword} className="grid max-w-md gap-3">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium" htmlFor="cur-pwd">
                    当前密码
                  </label>
                  <Input
                    id="cur-pwd"
                    type="password"
                    value={current}
                    autoComplete="current-password"
                    onChange={(e) => setCurrent(e.target.value)}
                    disabled={saving}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium" htmlFor="new-pwd">
                    新密码
                  </label>
                  <Input
                    id="new-pwd"
                    type="password"
                    value={next}
                    autoComplete="new-password"
                    placeholder="至少 8 位字符"
                    onChange={(e) => setNext(e.target.value)}
                    disabled={saving}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium" htmlFor="confirm-pwd">
                    确认新密码
                  </label>
                  <Input
                    id="confirm-pwd"
                    type="password"
                    value={confirm}
                    autoComplete="new-password"
                    onChange={(e) => setConfirm(e.target.value)}
                    disabled={saving}
                  />
                </div>
                <div className="pt-1">
                  <Button type="submit" disabled={saving}>
                    {saving ? <Loader2 className="animate-spin" /> : <KeyRound />}
                    更新密码
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <div className="flex items-start gap-2 rounded-lg border bg-muted/30 px-4 py-3 text-xs leading-5 text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0" />
            登录态使用 JWT 保存在 HttpOnly Cookie 中；账号、密码哈希、JWT 密钥与 MCP
            访问令牌存放在独立认证库中，不会随文章索引重建而丢失。
          </div>
        </TabsContent>

        <TabsContent value="appearance">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">界面主题</CardTitle>
              <CardDescription>默认使用浅色 shadcn 风格，可随时切换深色模式。</CardDescription>
            </CardHeader>
            <CardContent className="grid max-w-xl gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`flex items-center gap-3 rounded-xl border p-4 text-left transition-colors ${
                  theme === 'light' ? 'border-primary bg-primary/5' : 'hover:bg-muted/50'
                }`}
              >
                <span className="flex size-10 items-center justify-center rounded-lg bg-white text-zinc-900 shadow-xs ring-1 ring-black/5">
                  <Sun className="size-5" />
                </span>
                <span>
                  <span className="block text-sm font-medium">浅色</span>
                  <span className="block text-xs text-muted-foreground">明亮、干净的默认外观</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`flex items-center gap-3 rounded-xl border p-4 text-left transition-colors ${
                  theme === 'dark' ? 'border-primary bg-primary/5' : 'hover:bg-muted/50'
                }`}
              >
                <span className="flex size-10 items-center justify-center rounded-lg bg-zinc-900 text-zinc-100 shadow-xs">
                  <Moon className="size-5" />
                </span>
                <span>
                  <span className="block text-sm font-medium">深色</span>
                  <span className="block text-xs text-muted-foreground">
                    适合夜间创作与低光环境
                  </span>
                </span>
              </button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="system" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">系统状态</CardTitle>
              <CardDescription>本机服务与存储信息</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg border p-3">
                  <div className="text-xs text-muted-foreground">版本</div>
                  <div className="mt-1 font-mono text-sm font-medium">{health?.version || '-'}</div>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="text-xs text-muted-foreground">文章数量</div>
                  <div className="mt-1 text-sm font-medium">{health?.articles ?? '-'}</div>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="text-xs text-muted-foreground">全文检索 FTS5</div>
                  <div className="mt-1 text-sm font-medium">
                    {health ? (health.fts ? '可用' : '不可用') : '-'}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => void loadHealth()}>
                  <RefreshCw /> 刷新状态
                </Button>
                <Button variant="outline" onClick={() => void reindex()} disabled={reindexing}>
                  {reindexing ? <Loader2 className="animate-spin" /> : <Database />}
                  重建搜索索引
                </Button>
              </div>
              <p className="text-xs leading-5 text-muted-foreground">
                数据目录内 `articles/*.md` 是文章唯一真相源；`index.db` 是可重建索引；`auth.db`
                保存账号与访问令牌，不会出现在文章备份包中。
              </p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
