import { lazy, Suspense, useEffect } from 'react'
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom'
import { Toaster } from 'sonner'
import { Loader2 } from 'lucide-react'
import { useAuthStore } from '@/stores/auth'
import { useAccountStore } from '@/stores/account'
import { AppShell } from '@/components/layout/AppShell'
import { LoginPage } from '@/pages/Login'

const DashboardPage = lazy(() => import('@/pages/Dashboard').then((m) => ({ default: m.DashboardPage })))
const ArticlesPage = lazy(() => import('@/pages/Articles').then((m) => ({ default: m.ArticlesPage })))
const TemplatesPage = lazy(() => import('@/pages/Templates').then((m) => ({ default: m.TemplatesPage })))
const ImagesPage = lazy(() => import('@/pages/Images').then((m) => ({ default: m.ImagesPage })))
const PresetsPage = lazy(() => import('@/pages/Presets').then((m) => ({ default: m.PresetsPage })))
const TrashPage = lazy(() => import('@/pages/Trash').then((m) => ({ default: m.TrashPage })))
const BackupPage = lazy(() => import('@/pages/Backup').then((m) => ({ default: m.BackupPage })))
const McpAccessPage = lazy(() => import('@/pages/McpAccess').then((m) => ({ default: m.McpAccessPage })))
const EditorComponentsPage = lazy(() => import('@/pages/EditorComponents').then((m) => ({ default: m.EditorComponentsPage })))
const SettingsPage = lazy(() => import('@/pages/Settings').then((m) => ({ default: m.SettingsPage })))
const AccountsPage = lazy(() => import('@/pages/Accounts').then((m) => ({ default: m.AccountsPage })))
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

function AppRoutes() {
  const { ready, initialized } = useAuthStore()
  const location = useLocation()

  if (!ready) return <LoadingScreen />
  if (initialized === false && location.pathname !== '/login') {
    return <Navigate to="/login" replace />
  }

  return (
    <Suspense fallback={<LoadingScreen />}>
      <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedLayout />}>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/articles" element={<ArticlesPage />} />
        <Route path="/templates" element={<TemplatesPage />} />
        <Route path="/images" element={<ImagesPage />} />
        <Route path="/presets" element={<PresetsPage />} />
        <Route path="/trash" element={<TrashPage />} />
        <Route path="/backup" element={<BackupPage />} />
        <Route path="/mcp-access" element={<McpAccessPage />} />
        <Route path="/editor-components" element={<EditorComponentsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/accounts" element={<AccountsPage />} />
      </Route>
      <Route
        path="/design"
        element={
          <ProtectedRoute>
            <EditorPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/design/:id"
        element={
          <ProtectedRoute>
            <EditorPage />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Suspense>
  )
}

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
    <BrowserRouter>
      <AppRoutes />
      <Toaster position="top-center" richColors />
    </BrowserRouter>
  )
}
