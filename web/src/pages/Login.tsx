import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Eye,
  EyeOff,
  FilePenLine,
  LayoutTemplate,
  Loader2,
  LogIn,
  Moon,
  Plug,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAuthStore } from '@/stores/auth'
import { useThemeStore } from '@/stores/theme'
import { BrandLockup, BrandMark } from '@/components/BrandMark'
import { apiErrorText } from '@/lib/api'

function safeRedirect(value: string | null) {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/login')) {
    return '/dashboard'
  }
  return value
}

export function LoginPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const redirect = safeRedirect(searchParams.get('redirect'))
  const {
    ready,
    initialized,
    username: savedUsername,
    user,
    bootError,
    bootstrap,
    login,
    setup,
  } = useAuthStore()
  const { theme, toggle } = useThemeStore()

  const isSetup = initialized === false
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (initialized && savedUsername && username === 'admin') {
      setUsername(savedUsername)
    }
    // 仅在初始化状态确定时同步一次默认用户名
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialized, savedUsername])

  if (ready && user) {
    return <Navigate to={redirect} replace />
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    const name = username.trim()
    if (!name) {
      setError('请输入用户名')
      return
    }
    if (isSetup) {
      if (Array.from(password).length < 8) {
        setError('密码至少需要 8 位')
        return
      }
      if (password !== confirm) {
        setError('两次输入的密码不一致')
        return
      }
    } else if (!password) {
      setError('请输入密码')
      return
    }
    setSubmitting(true)
    try {
      if (isSetup) {
        await setup(name, password)
        toast.success('管理员账号已创建，欢迎使用')
      } else {
        await login(name, password)
        toast.success('登录成功')
      }
      navigate(redirect, { replace: true })
    } catch (err) {
      setError(apiErrorText(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-2">
      {/* 左：品牌与 slogan */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-[#07231f] p-10 text-white lg:flex">
        <div className="brand-grid pointer-events-none absolute inset-0 opacity-70" />
        <div className="pointer-events-none absolute -left-24 top-1/4 size-[420px] rounded-full bg-[#0f766e]/55 blur-[110px]" />
        <div className="pointer-events-none absolute -right-16 bottom-0 size-[340px] rounded-full bg-[#e07a5f]/25 blur-[100px]" />
        <div className="pointer-events-none absolute right-1/4 top-16 size-40 rounded-full bg-[#2fc4b2]/20 blur-[80px]" />

        <div className="relative">
          <BrandLockup inverted />
        </div>

        <div className="relative max-w-lg">
          <div className="mb-5 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs text-teal-50/80">
            <Sparkles className="size-3.5 text-[#f2a65a]" /> MOGE · 为公众号创作者而生的排版工作台
          </div>
          <h1 className="text-[42px] font-semibold leading-[1.25] tracking-tight">
            落笔有章，
            <br />
            排版有格。
          </h1>
          <p className="mt-5 text-[15px] leading-7 text-teal-50/65">
            墨格把 Markdown 写作、模板套用与一键复制到公众号收进同一个工作台，
            让每一篇公众号文章都值得被认真排版，把注意力留给内容本身。
          </p>

          <div className="mt-8 grid gap-3 text-sm text-teal-50/80">
            <div className="flex items-center gap-2.5">
              <FilePenLine className="size-4 text-[#7fd6c9]" /> 实时预览 · 主题与自定义 CSS 样式方案
            </div>
            <div className="flex items-center gap-2.5">
              <LayoutTemplate className="size-4 text-[#7fd6c9]" /> 精选文章模板，一键开始创作
            </div>
            <div className="flex items-center gap-2.5">
              <Plug className="size-4 text-[#7fd6c9]" /> MCP 接入 · 让 AI 直接为你创建文章
            </div>
          </div>
        </div>

        <div className="relative text-xs text-teal-50/40">
          © {new Date().getFullYear()} 墨格 MOGE · 本机部署，数据保存在本地
        </div>
      </div>

      {/* 右：登录 / 首次设置密码表单 */}
      <div className="relative flex items-center justify-center px-5 py-10 sm:px-10">
        <Button
          variant="ghost"
          size="icon-sm"
          className="absolute right-4 top-4"
          onClick={toggle}
          title="切换主题"
        >
          {theme === 'dark' ? <Sun /> : <Moon />}
        </Button>

        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2 lg:hidden">
            <BrandMark className="size-8" />
            <span className="flex items-baseline gap-1.5 text-sm font-semibold">
              墨格 <span className="text-[10px] tracking-[0.18em] text-muted-foreground">MOGE</span>
            </span>
          </div>

          <div className="mb-7">
            <h2 className="text-2xl font-semibold tracking-tight">
              {isSetup ? '首次使用，设置管理员密码' : '登录你的账号'}
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {isSetup
                ? '创建一个管理员账号，之后每次打开都需要用它登录。'
                : '输入管理员账号和密码，继续管理你的文章与样式。'}
            </p>
          </div>

          {bootError && (
            <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
              <div>{bootError}</div>
              <button
                type="button"
                className="mt-1.5 text-xs underline underline-offset-2"
                onClick={() => bootstrap()}
              >
                重试连接
              </button>
            </div>
          )}

          {initialized === null ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> 正在连接本机服务…
            </div>
          ) : (
            <form onSubmit={onSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-sm font-medium" htmlFor="username">
                  用户名
                </label>
                <Input
                  id="username"
                  value={username}
                  autoComplete="username"
                  placeholder="admin"
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={submitting}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium" htmlFor="password">
                  {isSetup ? '设置密码' : '密码'}
                </label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    autoComplete={isSetup ? 'new-password' : 'current-password'}
                    placeholder={isSetup ? '至少 8 位字符' : '请输入密码'}
                    className="pr-9"
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={submitting}
                  />
                  <button
                    type="button"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    onClick={() => setShowPassword((v) => !v)}
                    tabIndex={-1}
                    title={showPassword ? '隐藏密码' : '显示密码'}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              {isSetup && (
                <div className="space-y-1.5">
                  <label className="text-sm font-medium" htmlFor="confirm">
                    确认密码
                  </label>
                  <Input
                    id="confirm"
                    type={showPassword ? 'text' : 'password'}
                    value={confirm}
                    autoComplete="new-password"
                    placeholder="再次输入密码"
                    onChange={(e) => setConfirm(e.target.value)}
                    disabled={submitting}
                  />
                </div>
              )}

              {error && (
                <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-950 dark:text-red-300">
                  {error}
                </div>
              )}

              <Button type="submit" className="h-10 w-full" disabled={submitting}>
                {submitting ? <Loader2 className="animate-spin" /> : <LogIn />}
                {isSetup ? '创建管理员并进入' : '登录'}
              </Button>
            </form>
          )}

          <div className="mt-8 flex items-start gap-2 text-xs leading-5 text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
            <span>
              {isSetup
                ? '首次设置的密码只保存在本机，请妥善保管；忘记后需要手动重置认证数据。'
                : '会话使用 JWT + HttpOnly Cookie 保存，退出后需要重新登录。'}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
