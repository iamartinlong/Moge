import { lazy, Suspense, useEffect } from 'react'
import {
  createBrowserRouter,
  Navigate,
  Outlet,
  RouterProvider,
  useLocation,
} from 'react-router-dom'
import { Toaster } from 'sonner'
import { Loader2 } from 'lucide-react'
import { useAuthStore } from '@/stores/auth'
import { useAccountStore } from '@/stores/account'
import { AppShell } from '@/components/layout/AppShell'
import { LoginPage } from '@/pages/Login'

const DashboardPage = lazy(() =>
  import('@/pages/Dashboard').then((m) => ({ default: m.DashboardPage }))
)
const ArticlesPage = lazy(() =>
  import('@/pages/Articles').then((m) => ({ default: m.ArticlesPage }))
)
const TemplatesPage = lazy(() =>
  import('@/pages/Templates').then((m) => ({ default: m.TemplatesPage }))
)
const ImagesPage = lazy(() => import('@/pages/Images').then((m) => ({ default: m.ImagesPage })))
const DrawingsPage = lazy(() =>
  import('@/pages/Drawings').then((m) => ({ default: m.DrawingsPage }))
)
const DrawingEditorPage = lazy(() =>
  import('@/pages/DrawingEditor').then((m) => ({ default: m.DrawingEditorPage }))
)
const PresetsPage = lazy(() => import('@/pages/Presets').then((m) => ({ default: m.PresetsPage })))
const TrashPage = lazy(() => import('@/pages/Trash').then((m) => ({ default: m.TrashPage })))
const BackupPage = lazy(() => import('@/pages/Backup').then((m) => ({ default: m.BackupPage })))
const McpAccessPage = lazy(() =>
  import('@/pages/McpAccess').then((m) => ({ default: m.McpAccessPage }))
)
const SettingsPage = lazy(() =>
  import('@/pages/Settings').then((m) => ({ default: m.SettingsPage }))
)
const AccountsPage = lazy(() =>
  import('@/pages/Accounts').then((m) => ({ default: m.AccountsPage }))
)
const EditorPage = lazy(() => import('@/pages/Editor').then((m) => ({ default: m.EditorPage })))

function LoadingScreen() {
  return (
    <div className="flex h-screen flex-col items-center justify-center gap-3 bg-background text-muted-foreground">
      <Loader2 className="size-6 animate-spin" />
      <span className="text-sm">正在加载…</span>
    </div>
  )
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { ready, user } = useAuthStore()
  const accountReady = useAccountStore((s) => s.ready)
  const accountError = useAccountStore((s) => s.error)
  const ensureLoaded = useAccountStore((s) => s.ensureLoaded)
  const reload = useAccountStore((s) => s.reload)
  const location = useLocation()
  useEffect(() => {
    if (ready && user) void ensureLoaded()
  }, [ready, user, ensureLoaded])
  if (!ready) return <LoadingScreen />
  if (!user) {
    const target = `${location.pathname}${location.search}`
    return <Navigate to={`/login?redirect=${encodeURIComponent(target)}`} replace />
  }
  if (!accountReady) return <LoadingScreen />
  if (accountError) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 bg-background text-muted-foreground">
        <span className="text-sm">加载公众号失败：{accountError}</span>
        <button
          className="rounded-md border px-3 py-1.5 text-sm text-foreground hover:bg-accent"
          onClick={() => void reload()}
        >
          重试
        </button>
      </div>
    )
  }
  return <>{children}</>
}

function ProtectedLayout() {
  return (
    <ProtectedRoute>
      <AppShell />
    </ProtectedRoute>
  )
}

function RootGate() {
  const { ready, initialized } = useAuthStore()
  const location = useLocation()

  if (!ready) return <LoadingScreen />
  if (initialized === false && location.pathname !== '/login') {
    return <Navigate to="/login" replace />
  }
  return (
    <Suspense fallback={<LoadingScreen />}>
      <Outlet />
    </Suspense>
  )
}

const router = createBrowserRouter([
  {
    element: <RootGate />,
    children: [
      { path: '/login', element: <LoginPage /> },
      {
        element: <ProtectedLayout />,
        children: [
          { path: '/', element: <Navigate to="/dashboard" replace /> },
          { path: '/dashboard', element: <DashboardPage /> },
          { path: '/articles', element: <ArticlesPage /> },
          { path: '/templates', element: <TemplatesPage /> },
          { path: '/images', element: <ImagesPage /> },
          { path: '/drawings', element: <DrawingsPage /> },
          { path: '/presets', element: <PresetsPage /> },
          { path: '/trash', element: <TrashPage /> },
          { path: '/backup', element: <BackupPage /> },
          { path: '/mcp-access', element: <McpAccessPage /> },
          { path: '/settings', element: <SettingsPage /> },
          { path: '/accounts', element: <AccountsPage /> },
        ],
      },
      {
        path: '/design',
        element: (
          <ProtectedRoute>
            <EditorPage />
          </ProtectedRoute>
        ),
      },
      {
        path: '/design/:id',
        element: (
          <ProtectedRoute>
            <EditorPage />
          </ProtectedRoute>
        ),
      },
      {
        path: '/drawings/:id/edit',
        element: (
          <ProtectedRoute>
            <DrawingEditorPage />
          </ProtectedRoute>
        ),
      },
      { path: '*', element: <Navigate to="/dashboard" replace /> },
    ],
  },
])

export default function App() {
  const bootstrap = useAuthStore((s) => s.bootstrap)

  useEffect(() => {
    void bootstrap()
    const onUnauthorized = () => {
      useAuthStore.getState().handleUnauthorized()
    }
    window.addEventListener('moge:unauthorized', onUnauthorized)
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'moge-account-id') useAccountStore.getState().syncFromStorage()
    }
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('moge:unauthorized', onUnauthorized)
      window.removeEventListener('storage', onStorage)
    }
  }, [bootstrap])

  return (
    <>
      <RouterProvider router={router} />
      <Toaster position="top-center" richColors />
    </>
  )
}
