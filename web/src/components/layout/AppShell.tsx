import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  ArchiveRestore,
  Check,
  ChevronDown,
  CirclePlus,
  ChevronsUpDown,
  FileText,
  Images,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  Menu,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Plug,
  Plus,
  Settings,
  Shapes,
  Sun,
  Trash2,
  UserRound,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAuthStore } from '@/stores/auth'
import { useAccountStore } from '@/stores/account'
import { useThemeStore } from '@/stores/theme'
import { BrandMark } from '@/components/BrandMark'
import { AccountAvatar } from '@/components/account/AccountAvatar'
import { AccountDialog } from '@/components/account/AccountDialog'
import { cn } from '@/lib/utils'
import appVersion from 'virtual:moge-version'

const NAV_GROUPS = [
  {
    label: '工作区',
    items: [
      { to: '/dashboard', label: '概览', icon: LayoutDashboard },
      { to: '/articles', label: '文章库', icon: FileText },
      { to: '/templates', label: '文章模板', icon: LayoutTemplate },
      { to: '/images', label: '图片库', icon: Images },
      { to: '/drawings', label: '绘图', icon: Shapes },
      { to: '/presets', label: '样式方案', icon: Palette },
    ],
  },
  {
    label: '数据与集成',
    items: [
      { to: '/trash', label: '回收站', icon: Trash2 },
      { to: '/backup', label: '导入与备份', icon: ArchiveRestore },
      { to: '/mcp-access', label: 'MCP 接入', icon: Plug },
    ],
  },
  {
    label: '系统',
    items: [{ to: '/settings', label: '设置', icon: Settings }],
  },
]

const ROUTE_TITLES: Record<string, string> = {
  '/dashboard': '概览',
  '/articles': '文章库',
  '/templates': '文章模板',
  '/images': '图片库',
  '/drawings': '绘图',
  '/presets': '样式方案',
  '/trash': '回收站',
  '/backup': '导入与备份',
  '/mcp-access': 'MCP 接入',
  '/settings': '设置',
  '/accounts': '公众号管理',
}

const PAGE_EYEBROWS: Record<string, string> = {
  '/dashboard': '01 / OVERVIEW',
  '/articles': '02 / LIBRARY',
  '/templates': '03 / TEMPLATES',
  '/images': '04 / IMAGES',
  '/drawings': '05 / DRAWINGS',
  '/presets': '06 / PRESETS',
  '/trash': '07 / TRASH',
  '/backup': '08 / BACKUP',
  '/mcp-access': '09 / MCP ACCESS',
  '/settings': '10 / SETTINGS',
  '/accounts': '11 / ACCOUNTS',
}

const COLLAPSE_KEY = 'moge-sidebar-collapsed'
const APP_VERSION = appVersion.trim().replace(/^v/i, '')

export function AppShell() {
  const navigate = useNavigate()
  const location = useLocation()
  const { user, logout } = useAuthStore()
  const accounts = useAccountStore((s) => s.accounts)
  const activeAccountId = useAccountStore((s) => s.activeAccountId)
  const activeAccount = useAccountStore((s) => s.activeAccount)
  const switchAccount = useAccountStore((s) => s.switchAccount)
  const { theme, toggle } = useThemeStore()
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [accountDialogOpen, setAccountDialogOpen] = useState(false)

  useEffect(() => {
    localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0')
  }, [collapsed])

  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  const matchedPath =
    Object.keys(ROUTE_TITLES).find(
      (path) => location.pathname === path || location.pathname.startsWith(path + '/')
    ) ?? ''
  const pageMeta = {
    page: matchedPath ? matchedPath.slice(1) : 'workspace',
    title: ROUTE_TITLES[matchedPath] ?? '工作台',
    eyebrow: PAGE_EYEBROWS[matchedPath] ?? '',
  }

  const handleLogout = async () => {
    await logout()
    toast.success('已退出登录')
    navigate('/login', { replace: true })
  }

  const handleSwitchAccount = (id: string, name: string) => {
    if (id === activeAccountId) return
    switchAccount(id)
    toast.success(`已切换到「${name}」`)
    navigate('/dashboard')
  }

  const accountMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {collapsed ? (
          <button
            className="mx-auto flex size-10 items-center justify-center rounded-xl transition-colors hover:bg-accent"
            title={activeAccount?.name || '公众号'}
            aria-label="切换公众号"
          >
            <AccountAvatar account={activeAccount} className="size-8" />
          </button>
        ) : (
          <button
            className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1.5 py-1.5 text-left transition-colors hover:bg-accent"
            title={activeAccount?.name || '切换公众号'}
            aria-label="切换公众号"
          >
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-sm font-semibold">
                {activeAccount?.name || '我的公众号'}
              </span>
              <span className="flex min-w-0 items-center gap-1.5 text-[11px] leading-tight text-muted-foreground">
                <span className="truncate">公众号工作区</span>
                {APP_VERSION && (
                  <span
                    className="shrink-0 text-[10px] font-medium tabular-nums text-muted-foreground/80"
                    title={`当前版本 v${APP_VERSION}`}
                  >
                    v{APP_VERSION}
                  </span>
                )}
              </span>
            </span>
            <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
          </button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>切换公众号</DropdownMenuLabel>
        <div className="max-h-64 overflow-y-auto">
          {accounts.map((account) => (
            <DropdownMenuItem
              key={account.id}
              onSelect={() => handleSwitchAccount(account.id, account.name)}
              className="gap-2.5 py-2"
            >
              <AccountAvatar account={account} className="size-7 rounded-md text-[11px]" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{account.name}</span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {account.article_count} 篇文章
                </span>
              </span>
              {account.id === activeAccountId && <Check className="size-4 shrink-0 text-primary" />}
            </DropdownMenuItem>
          ))}
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => setAccountDialogOpen(true)}>
          <Plus /> 新建公众号
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => navigate('/accounts')}>
          <Settings /> 公众号管理
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )

  const sidebar = (
    <aside
      className={cn(
        'flex h-full shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground transition-[width] duration-200',
        collapsed ? 'w-[64px]' : 'w-[260px]'
      )}
    >
      <div
        className={cn(
          'flex h-16 shrink-0 items-center gap-2 px-3',
          collapsed && 'justify-center px-1'
        )}
      >
        {!collapsed && (
          <Link to="/dashboard" className="shrink-0" title="墨格 MOGE">
            <BrandMark className="size-8" />
          </Link>
        )}
        {accountMenu}
      </div>

      <div className={cn('px-3 pb-2', collapsed && 'px-2')}>
        <Button
          className={cn('w-full', collapsed ? 'px-0' : 'justify-start')}
          onClick={() => navigate('/design')}
          title="新建文章"
        >
          <CirclePlus />
          {!collapsed && <span>新建文章</span>}
        </Button>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-2 py-2">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="space-y-1">
            {!collapsed && (
              <div className="px-2 pb-1 text-[11px] font-medium tracking-wide text-muted-foreground">
                {group.label}
              </div>
            )}
            {group.items.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  title={item.label}
                  className={({ isActive }) =>
                    cn(
                      'flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground',
                      collapsed && 'justify-center px-0',
                      isActive && 'bg-accent font-medium text-accent-foreground'
                    )
                  }
                >
                  <Icon className="size-4 shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </NavLink>
              )
            })}
          </div>
        ))}
      </nav>

      <div className="border-t p-2">
        {!collapsed ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex w-full items-center gap-2.5 rounded-lg p-2 text-left transition-colors hover:bg-accent">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold uppercase">
                  {(user?.username || 'A').slice(0, 1)}
                </span>
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-sm font-medium">
                    {user?.username || '管理员'}
                  </span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    管理员账号
                  </span>
                </span>
                <ChevronDown className="size-4 text-muted-foreground" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              <DropdownMenuLabel>已登录</DropdownMenuLabel>
              <DropdownMenuItem onClick={() => navigate('/settings')}>
                <UserRound /> 账号与设置
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={handleLogout}
                className="text-destructive focus:text-destructive"
              >
                <LogOut /> 退出登录
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className="mx-auto flex size-9 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold uppercase"
                title={user?.username || '管理员'}
              >
                {(user?.username || 'A').slice(0, 1)}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-48">
              <DropdownMenuLabel>{user?.username || '管理员'}</DropdownMenuLabel>
              <DropdownMenuItem onClick={() => navigate('/settings')}>
                <UserRound /> 账号与设置
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleLogout} className="text-destructive">
                <LogOut /> 退出登录
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </aside>
  )

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background">
      <div className="hidden md:flex">{sidebar}</div>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 left-0 z-50 flex">{sidebar}</div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b bg-background/90 px-3 backdrop-blur md:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              variant="ghost"
              size="icon-sm"
              className="md:hidden"
              onClick={() => setMobileOpen(true)}
              title="打开菜单"
            >
              <Menu />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              className="hidden md:inline-flex"
              onClick={() => setCollapsed((v) => !v)}
              title={collapsed ? '展开侧边栏' : '收起侧边栏'}
            >
              {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            </Button>
            <div className="mx-1 hidden h-4 w-px bg-border md:block" />
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden text-muted-foreground sm:inline">墨格 MOGE</span>
              <span className="hidden text-muted-foreground sm:inline">/</span>
              <span className="hidden max-w-[180px] truncate text-muted-foreground md:inline">
                {activeAccount?.name || '公众号'}
              </span>
              <span className="hidden text-muted-foreground md:inline">/</span>
              <span className="truncate font-medium">{pageMeta.title}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Button variant="ghost" size="icon-sm" onClick={toggle} title="切换主题">
              {theme === 'dark' ? <Sun /> : <Moon />}
            </Button>
            <div className="md:hidden">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold uppercase">
                    {(user?.username || 'A').slice(0, 1)}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuLabel>{user?.username || '管理员'}</DropdownMenuLabel>
                  <DropdownMenuItem onClick={() => navigate('/settings')}>
                    账号与设置
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleLogout} className="text-destructive">
                    退出登录
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </header>

        <main
          data-page={pageMeta.page}
          data-eyebrow={pageMeta.eyebrow}
          className="app-main flex-1 overflow-y-auto"
        >
          <div className="mx-auto w-full max-w-[1440px] px-4 py-5 md:px-6 md:py-6">
            <Outlet key={activeAccountId} />
          </div>
        </main>
      </div>

      <AccountDialog open={accountDialogOpen} onOpenChange={setAccountDialogOpen} account={null} />
    </div>
  )
}
