import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useBlocker, useNavigate, useParams } from 'react-router-dom'
import {
  Excalidraw,
  exportToBlob,
  exportToSvg,
  getSceneVersion,
  restore,
  serializeAsJSON,
} from '@excalidraw/excalidraw'
import type {
  AppState,
  BinaryFiles,
  ExcalidrawInitialDataState,
  ExcalidrawProps,
} from '@excalidraw/excalidraw/types'
import '@excalidraw/excalidraw/index.css'
import {
  ArrowLeft,
  Check,
  ChevronDown,
  CloudOff,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  History,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  Moon,
  RefreshCw,
  Save,
  Shapes,
  Sun,
} from 'lucide-react'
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
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { DrawingVersionDialog } from '@/components/drawings/DrawingVersionDialog'
import { useAccountStore } from '@/stores/account'
import { useThemeStore } from '@/stores/theme'
import {
  ApiError,
  apiErrorText,
  apiGetDrawing,
  apiListUploadGroups,
  apiSaveDrawing,
  apiSaveDrawingThumbnail,
  apiUploadImage,
  type DrawingDetail,
  type DrawingScene,
  type UploadGroup,
  type UploadItem,
} from '@/lib/api'
import { cn, formatTime } from '@/lib/utils'

type SceneChangeHandler = NonNullable<ExcalidrawProps['onChange']>

interface LiveScene {
  elements: Parameters<SceneChangeHandler>[0]
  appState: AppState
  files: BinaryFiles
}

type SaveState = 'loading' | 'saved' | 'dirty' | 'saving' | 'error' | 'conflict'

const AUTOSAVE_DELAY = 1800
const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const NO_GROUP = '__none__'

function sceneSignature(live: LiveScene) {
  const app = live.appState as AppState & { gridStep?: number }
  return [
    getSceneVersion(live.elements),
    Object.keys(live.files ?? {}).length,
    app.viewBackgroundColor,
    app.gridSize,
    app.gridStep,
    app.gridModeEnabled,
  ].join('|')
}

function buildInitialData(detail: DrawingDetail): ExcalidrawInitialDataState {
  const scene = detail.scene ?? {}
  try {
    const restored = restore(
      {
        elements: Array.isArray(scene.elements) ? scene.elements : [],
        appState: (scene.appState && typeof scene.appState === 'object'
          ? scene.appState
          : {}) as any,
        files: (scene.files && typeof scene.files === 'object' ? scene.files : {}) as any,
      },
      null,
      null
    )
    return {
      elements: restored.elements,
      appState: restored.appState,
      files: restored.files,
      scrollToContent: true,
    } as ExcalidrawInitialDataState
  } catch {
    return { elements: [], appState: {}, files: {}, scrollToContent: false }
  }
}

function serializeLiveScene(live: LiveScene): DrawingScene {
  const app = live.appState as AppState & { gridStep?: number }
  const minimalAppState = {
    viewBackgroundColor: app.viewBackgroundColor,
    gridSize: app.gridSize,
    gridStep: app.gridStep,
    gridModeEnabled: app.gridModeEnabled,
  }
  return JSON.parse(
    serializeAsJSON(live.elements, minimalAppState, live.files, 'local')
  ) as DrawingScene
}

function nonDeletedElements(live: LiveScene) {
  return live.elements.filter((el) => !el.isDeleted) as any
}

function exportAppState(live: LiveScene) {
  return {
    ...live.appState,
    exportBackground: true,
    exportWithDarkMode: false,
    viewBackgroundColor: live.appState.viewBackgroundColor || '#ffffff',
  } as any
}

function safeFilename(title: string) {
  const cleaned = title
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return cleaned || '绘图'
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function savedTimeText(iso: string) {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return formatTime(iso)
  return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
}

export function DrawingEditorPage() {
  const { id = '' } = useParams<{ id: string }>()
  const navigate = useNavigate()
  // 全屏编辑器进入时固定公众号，避免另一个标签页切换公众号后保存被路由到新账号。
  const accountIdRef = useRef(useAccountStore.getState().activeAccountId)
  const accountId = accountIdRef.current
  const theme = useThemeStore((s) => s.theme)
  const toggleTheme = useThemeStore((s) => s.toggle)

  const [drawing, setDrawing] = useState<DrawingDetail | null>(null)
  const [loadError, setLoadError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)
  const [title, setTitle] = useState('')
  const [saveState, setSaveState] = useState<SaveState>('loading')
  const [saveError, setSaveError] = useState('')
  const [lastSavedAt, setLastSavedAt] = useState('')
  const [leaving, setLeaving] = useState(false)
  const [exporting, setExporting] = useState('')
  const [conflictConfirmOpen, setConflictConfirmOpen] = useState(false)
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false)
  const [versionDialogOpen, setVersionDialogOpen] = useState(false)
  const [imageDialogOpen, setImageDialogOpen] = useState(false)
  const [imageName, setImageName] = useState('')
  const [imageKeywords, setImageKeywords] = useState('绘图')
  const [imageGroupId, setImageGroupId] = useState(NO_GROUP)
  const [imageGroups, setImageGroups] = useState<UploadGroup[]>([])
  const [imageGroupsLoading, setImageGroupsLoading] = useState(false)
  const [imageSaving, setImageSaving] = useState(false)
  const [savedImage, setSavedImage] = useState<UploadItem | null>(null)

  const titleRef = useRef('')
  const versionRef = useRef(0)
  const dirtyRef = useRef(false)
  const liveRef = useRef<LiveScene | null>(null)
  const lastSignatureRef = useRef('')
  const initializedRef = useRef(false)
  const saveStateRef = useRef<SaveState>('loading')
  const timerRef = useRef<number | null>(null)
  const inFlightRef = useRef<Promise<boolean> | null>(null)
  const saveNowRef = useRef<() => Promise<boolean>>(async () => false)
  const mountedRef = useRef(true)
  const handlingBlockRef = useRef(false)
  const needsThumbnailRef = useRef(false)

  const updateSaveState = useCallback((state: SaveState) => {
    saveStateRef.current = state
    setSaveState(state)
  }, [])

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const scheduleSave = useCallback(
    (delay = AUTOSAVE_DELAY) => {
      clearTimer()
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null
        void saveNowRef.current()
      }, delay)
    },
    [clearTimer]
  )

  const generateThumbnail = useCallback(
    async (drawingId: string, version: number, live: LiveScene) => {
      const elements = nonDeletedElements(live)
      if (elements.length === 0) return
      try {
        const blob = await exportToBlob({
          elements,
          appState: exportAppState(live),
          files: live.files,
          mimeType: 'image/webp',
          quality: 0.82,
          exportPadding: 16,
          maxWidthOrHeight: 640,
        })
        if (versionRef.current !== version) return
        await apiSaveDrawingThumbnail(drawingId, blob, accountId || undefined)
      } catch {
        // 缩略图是派生数据，失败不影响场景保存
      }
    },
    [accountId]
  )

  const saveNow = useCallback(async (): Promise<boolean> => {
    clearTimer()
    if (saveStateRef.current === 'conflict') return false
    if (inFlightRef.current) return inFlightRef.current
    const live = liveRef.current
    if (!live || versionRef.current < 1) return !dirtyRef.current
    if (!dirtyRef.current) {
      if (saveStateRef.current === 'dirty') updateSaveState('saved')
      return true
    }
    if (saveStateRef.current === 'loading') return false

    const requestVersion = versionRef.current
    const requestTitle = titleRef.current
    const requestLive = live
    const requestScene = serializeLiveScene(live)
    dirtyRef.current = false
    saveStateRef.current = 'saving'
    setSaveState('saving')
    setSaveError('')

    const run = (async () => {
      try {
        const saved = await apiSaveDrawing(
          id,
          { title: requestTitle, scene: requestScene, base_version: requestVersion },
          accountId || undefined
        )
        if (!mountedRef.current) return false
        versionRef.current = saved.version
        if (titleRef.current === requestTitle && titleRef.current !== saved.title) {
          titleRef.current = saved.title
          setTitle(saved.title)
        }
        setLastSavedAt(saved.updated_at || new Date().toISOString())
        needsThumbnailRef.current = false
        if (dirtyRef.current) {
          updateSaveState('dirty')
          scheduleSave()
        } else {
          updateSaveState('saved')
          void generateThumbnail(id, saved.version, requestLive)
        }
        return true
      } catch (e) {
        if (!mountedRef.current) return false
        dirtyRef.current = true
        if (e instanceof ApiError && e.status === 409) {
          updateSaveState('conflict')
        } else {
          updateSaveState('error')
        }
        setSaveError(apiErrorText(e))
        return false
      }
    })()

    inFlightRef.current = run
    const ok = await run
    if (inFlightRef.current === run) inFlightRef.current = null
    return ok
  }, [accountId, clearTimer, generateThumbnail, id, scheduleSave, updateSaveState])

  saveNowRef.current = saveNow

  const readSaveState = (): SaveState => saveStateRef.current

  const hasPendingChanges = () =>
    dirtyRef.current || inFlightRef.current !== null || saveStateRef.current === 'saving'

  const flushPendingSave = async (): Promise<boolean> => {
    for (let i = 0; i < 5; i++) {
      if (readSaveState() === 'conflict') return false
      if (!dirtyRef.current && !inFlightRef.current) return true
      const ok = inFlightRef.current ? await inFlightRef.current : await saveNow()
      if (!ok) return false
    }
    return !dirtyRef.current && !inFlightRef.current
  }

  // 浏览器后退、鼠标侧键后退等 SPA 历史导航不会触发 beforeunload，交由路由 blocker 拦截后先保存再放行。
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      hasPendingChanges() && currentLocation.pathname !== nextLocation.pathname
  )

  const handleChange = useCallback<SceneChangeHandler>(
    (elements, appState, files) => {
      const live: LiveScene = { elements, appState, files }
      liveRef.current = live
      const signature = sceneSignature(live)
      if (!initializedRef.current) {
        initializedRef.current = true
        lastSignatureRef.current = signature
        if (needsThumbnailRef.current && elements.some((el) => !el.isDeleted)) {
          needsThumbnailRef.current = false
          void generateThumbnail(id, versionRef.current, live)
        }
        return
      }
      if (signature === lastSignatureRef.current) return
      lastSignatureRef.current = signature
      if (saveStateRef.current === 'conflict') {
        dirtyRef.current = true
        return
      }
      if (saveStateRef.current === 'loading') return
      dirtyRef.current = true
      if (saveStateRef.current !== 'saving') {
        updateSaveState('dirty')
        scheduleSave()
      }
    },
    [generateThumbnail, id, scheduleSave, updateSaveState]
  )

  const handleTitleChange = (value: string) => {
    setTitle(value)
    titleRef.current = value
    if (saveStateRef.current === 'loading') return
    dirtyRef.current = true
    if (saveStateRef.current === 'conflict') return
    if (saveStateRef.current !== 'saving') {
      updateSaveState('dirty')
      scheduleSave()
    }
  }

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    clearTimer()
    inFlightRef.current = null
    liveRef.current = null
    initializedRef.current = false
    lastSignatureRef.current = ''
    dirtyRef.current = false
    versionRef.current = 0
    needsThumbnailRef.current = false
    handlingBlockRef.current = false
    setDrawing(null)
    setLoadError('')
    setSaveError('')
    setLastSavedAt('')
    setConflictConfirmOpen(false)
    setLeaveConfirmOpen(false)
    updateSaveState('loading')

    let cancelled = false
    apiGetDrawing(id, accountId || undefined)
      .then((detail) => {
        if (cancelled) return
        titleRef.current = detail.title
        setTitle(detail.title)
        versionRef.current = detail.version
        needsThumbnailRef.current = !detail.has_thumbnail
        setLastSavedAt(detail.updated_at)
        updateSaveState('saved')
        setDrawing(detail)
      })
      .catch((e) => {
        if (!cancelled) setLoadError(apiErrorText(e))
      })
    return () => {
      cancelled = true
    }
  }, [accountId, clearTimer, id, reloadTick, updateSaveState])

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current && !inFlightRef.current && saveStateRef.current !== 'saving') return
      event.preventDefault()
      event.returnValue = ''
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 's') {
        event.preventDefault()
        event.stopPropagation()
        void saveNowRef.current()
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [])

  useEffect(() => {
    if (blocker.state === 'unblocked') {
      handlingBlockRef.current = false
      return
    }
    if (blocker.state !== 'blocked' || handlingBlockRef.current) return
    handlingBlockRef.current = true
    setLeaving(true)
    void (async () => {
      const ok = await flushPendingSave()
      if (ok && !hasPendingChanges()) {
        blocker.proceed()
        return
      }
      blocker.reset()
      if (mountedRef.current) {
        setLeaving(false)
        if (readSaveState() === 'conflict') {
          setLeaveConfirmOpen(true)
        } else if (!ok) {
          toast.error('保存失败，请重试或先导出当前场景')
        } else {
          toast.error('仍有未保存的修改，请稍后重试')
        }
      }
    })()
    // blocker 对象每次渲染都会变化，仅在其状态进入 blocked 时触发一次保存流程
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocker.state])

  const initialData = useMemo(() => (drawing ? buildInitialData(drawing) : null), [drawing])

  const handleBack = async () => {
    if (leaving) return
    if (readSaveState() === 'conflict') {
      setLeaveConfirmOpen(true)
      return
    }
    if (!hasPendingChanges()) {
      navigate('/drawings')
      return
    }
    setLeaving(true)
    try {
      const ok = await flushPendingSave()
      if (ok && !hasPendingChanges()) {
        navigate('/drawings')
      } else if (readSaveState() === 'conflict') {
        setLeaveConfirmOpen(true)
      } else if (!ok) {
        toast.error('保存失败，请重试或先导出当前场景')
      } else {
        toast.error('仍有未保存的修改，请稍后重试')
      }
    } finally {
      setLeaving(false)
    }
  }

  const handleConflictReload = () => {
    setConflictConfirmOpen(false)
    dirtyRef.current = false
    setReloadTick((t) => t + 1)
  }

  const resolveRestoreBaseVersion = async (): Promise<number | null> => {
    if (readSaveState() === 'loading') return null
    if (readSaveState() === 'conflict') {
      toast.error('当前绘图存在版本冲突，请先重新加载再恢复历史版本')
      return null
    }
    const ok = await flushPendingSave()
    if (!ok) {
      toast.error('当前修改保存失败，暂不能恢复历史版本')
      return null
    }
    return versionRef.current
  }

  const handleVersionRestored = (restored: DrawingDetail) => {
    clearTimer()
    dirtyRef.current = false
    setVersionDialogOpen(false)
    setReloadTick((t) => t + 1)
    toast.success(`已恢复历史版本，当前为 v${restored.version}`)
  }

  const handleVersionRestoreConflict = (message: string) => {
    setVersionDialogOpen(false)
    clearTimer()
    dirtyRef.current = true
    updateSaveState('conflict')
    setSaveError(message)
    toast.error(message)
  }

  const openImageDialog = () => {
    setSavedImage(null)
    setImageName(titleRef.current.trim() || '未命名绘图')
    setImageKeywords('绘图')
    setImageGroupId(NO_GROUP)
    setImageGroups([])
    setImageDialogOpen(true)
    setImageGroupsLoading(true)
    apiListUploadGroups(accountId || undefined)
      .then((groups) => {
        if (mountedRef.current) setImageGroups(groups)
      })
      .catch(() => {
        if (mountedRef.current) setImageGroups([])
      })
      .finally(() => {
        if (mountedRef.current) setImageGroupsLoading(false)
      })
  }

  const handleSaveToImageLibrary = async () => {
    const live = liveRef.current
    const elements = live ? nonDeletedElements(live) : []
    if (!live || elements.length === 0) {
      toast.error('画布为空，没有可保存到图片库的内容')
      return
    }
    const baseName = safeFilename(imageName).slice(0, 100).trim()
    if (!baseName) {
      toast.error('请填写图片名称')
      return
    }
    setImageSaving(true)
    try {
      let blob: Blob | null = null
      for (const maxSize of [2400, 1600, 1000]) {
        const candidate = await exportToBlob({
          elements,
          appState: exportAppState(live),
          files: live.files,
          mimeType: 'image/png',
          exportPadding: 16,
          maxWidthOrHeight: maxSize,
        })
        blob = candidate
        if (candidate.size <= MAX_IMAGE_BYTES) break
      }
      if (!blob || blob.size > MAX_IMAGE_BYTES) {
        toast.error('导出的图片超过 10MB，请缩小画布范围后重试，或先导出 PNG 到本地')
        return
      }
      const fileName = /\.png$/i.test(baseName) ? baseName : `${baseName}.png`
      const file = new File([blob], fileName, { type: 'image/png' })
      const item = await apiUploadImage(
        file,
        imageGroupId === NO_GROUP ? '' : imageGroupId,
        imageKeywords.trim(),
        accountId || undefined
      )
      setSavedImage(item)
      toast.success('已保存到图片库')
    } catch (e) {
      toast.error(`保存到图片库失败：${apiErrorText(e)}`)
    } finally {
      setImageSaving(false)
    }
  }

  const savedImageMarkdown = savedImage ? `![${savedImage.display_name}](${savedImage.url})` : ''

  const handleCopySavedImageMarkdown = async () => {
    if (!savedImageMarkdown) return
    try {
      await navigator.clipboard.writeText(savedImageMarkdown)
      toast.success('已复制 Markdown 引用')
    } catch {
      toast.error('复制失败，请手动复制')
    }
  }

  const handleExport = async (kind: 'png' | 'svg' | 'excalidraw') => {
    const live = liveRef.current
    if (!live) return
    setExporting(kind)
    const base = safeFilename(titleRef.current)
    try {
      if (kind === 'excalidraw') {
        const scene = serializeLiveScene(live)
        downloadBlob(
          new Blob([JSON.stringify(scene, null, 2)], { type: 'application/json' }),
          `${base}.excalidraw`
        )
      } else if (kind === 'png') {
        const elements = nonDeletedElements(live)
        if (elements.length === 0) {
          toast.error('画布为空，没有可导出的内容')
          return
        }
        const blob = await exportToBlob({
          elements,
          appState: exportAppState(live),
          files: live.files,
          mimeType: 'image/png',
          exportPadding: 16,
          maxWidthOrHeight: 2400,
        })
        downloadBlob(blob, `${base}.png`)
      } else {
        const elements = nonDeletedElements(live)
        if (elements.length === 0) {
          toast.error('画布为空，没有可导出的内容')
          return
        }
        const svg = await exportToSvg({
          elements,
          appState: {
            exportBackground: true,
            exportWithDarkMode: false,
            viewBackgroundColor: live.appState.viewBackgroundColor || '#ffffff',
            exportPadding: 16,
            exportScale: 2,
          } as any,
          files: live.files,
          // SVG 字体子集化依赖 eval，生产 CSP 禁止 unsafe-eval；跳过内嵌字体避免 CSP 报错
          skipInliningFonts: true,
        })
        const text = new XMLSerializer().serializeToString(svg)
        downloadBlob(new Blob([text], { type: 'image/svg+xml;charset=utf-8' }), `${base}.svg`)
      }
      toast.success(kind === 'svg' ? '已开始下载；SVG 保留字体名称但不内嵌字体文件' : '已开始下载')
    } catch (e) {
      toast.error(`导出失败：${apiErrorText(e)}`)
    } finally {
      setExporting('')
    }
  }

  if (!drawing) {
    return (
      <div className="flex h-screen w-full flex-col bg-background">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b px-3">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => navigate('/drawings')}
            title="返回绘图列表"
          >
            <ArrowLeft />
          </Button>
          <span className="text-sm font-medium">绘图</span>
        </header>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 text-center">
          {loadError ? (
            <>
              <CloudOff className="size-8 text-muted-foreground opacity-60" />
              <div className="text-sm text-muted-foreground">加载绘图失败：{loadError}</div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => navigate('/drawings')}>
                  返回列表
                </Button>
                <Button onClick={() => setReloadTick((t) => t + 1)}>
                  <RefreshCw /> 重试
                </Button>
              </div>
            </>
          ) : (
            <>
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
              <div className="text-sm text-muted-foreground">正在加载绘图…</div>
            </>
          )}
        </div>
      </div>
    )
  }

  const statusText =
    saveState === 'saved'
      ? lastSavedAt
        ? `已保存 ${savedTimeText(lastSavedAt)}`
        : '已保存'
      : saveState === 'saving'
        ? '保存中…'
        : saveState === 'dirty'
          ? '有未保存修改'
          : saveState === 'conflict'
            ? '版本冲突'
            : saveState === 'error'
              ? '保存失败'
              : '加载中'

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-background">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b bg-background px-2 sm:px-3">
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => void handleBack()}
          disabled={leaving}
          title="返回绘图列表"
        >
          {leaving ? <Loader2 className="animate-spin" /> : <ArrowLeft />}
        </Button>
        <div className="hidden items-center gap-1.5 text-sm text-muted-foreground sm:flex">
          <Shapes className="size-4" />
          <span>绘图</span>
          <span>/</span>
        </div>
        <input
          value={title}
          maxLength={100}
          onChange={(e) => handleTitleChange(e.target.value)}
          placeholder="未命名绘图"
          aria-label="绘图标题"
          className="h-9 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-2 text-sm font-medium outline-none transition-colors hover:border-input focus:border-ring focus:bg-background sm:max-w-md"
        />
        <div className="ml-auto flex items-center gap-1.5">
          <span
            className={cn(
              'hidden items-center gap-1 text-xs lg:inline-flex',
              saveState === 'error' || saveState === 'conflict'
                ? 'text-destructive'
                : 'text-muted-foreground'
            )}
            title={saveError || statusText}
          >
            {saveState === 'saved' && <Check className="size-3.5" />}
            {saveState === 'saving' && <Loader2 className="size-3.5 animate-spin" />}
            {(saveState === 'error' || saveState === 'conflict') && (
              <CloudOff className="size-3.5" />
            )}
            {statusText}
          </span>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1 px-2 text-xs"
            onClick={() => setVersionDialogOpen(true)}
            title="历史版本"
            aria-label="历史版本"
            disabled={leaving}
          >
            <History />
            <span className="hidden md:inline">历史版本</span>
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={toggleTheme}
            title={theme === 'dark' ? '切换到浅色' : '切换到深色'}
          >
            {theme === 'dark' ? <Sun /> : <Moon />}
          </Button>
          <Button
            size="sm"
            variant={saveState === 'error' || saveState === 'conflict' ? 'default' : 'outline'}
            onClick={() => {
              if (saveState === 'conflict') setConflictConfirmOpen(true)
              else void saveNow()
            }}
            disabled={saveState === 'loading' || saveState === 'saved' || saveState === 'saving'}
            title="保存 (Ctrl/⌘ + S)"
          >
            {saveState === 'saving' ? (
              <Loader2 className="animate-spin" />
            ) : saveState === 'conflict' ? (
              <RefreshCw />
            ) : (
              <Save />
            )}
            {saveState === 'conflict' ? '重新加载' : saveState === 'error' ? '重试保存' : '保存'}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" disabled={!!exporting}>
                {exporting ? <Loader2 className="animate-spin" /> : <Download />}
                <span className="hidden sm:inline">导出</span>
                <ChevronDown className="size-3.5 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onSelect={() => void handleExport('png')}>
                <ImageIcon /> 导出 PNG
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void handleExport('svg')}>
                <Shapes /> 导出 SVG
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={openImageDialog}>
                <ImagePlus /> 保存到图片库
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => void handleExport('excalidraw')}>
                <FileJson /> 导出 .excalidraw
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {(saveState === 'conflict' || saveState === 'error') && (
        <div
          className={cn(
            'flex shrink-0 flex-col gap-2 border-b px-4 py-2 text-sm sm:flex-row sm:items-center sm:justify-between',
            saveState === 'conflict'
              ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200'
              : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300'
          )}
        >
          <span className="min-w-0 break-words">
            {saveState === 'conflict'
              ? '这个绘图已在其他窗口更新，当前修改尚未保存。可先导出当前场景，再重新加载最新版本。'
              : `保存失败：${saveError || '请稍后重试'}；当前修改尚未保存。`}
          </span>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0 self-start sm:self-auto"
            onClick={() => {
              if (saveState === 'conflict') setConflictConfirmOpen(true)
              else void saveNow()
            }}
          >
            {saveState === 'conflict' ? <RefreshCw /> : <Save />}
            {saveState === 'conflict' ? '重新加载最新版本' : '重试保存'}
          </Button>
        </div>
      )}

      <div className="relative min-h-0 flex-1">
        <Excalidraw
          initialData={initialData}
          onChange={handleChange}
          theme={theme}
          langCode="zh-CN"
          name={title || '未命名绘图'}
          aiEnabled={false}
          validateEmbeddable={false}
          UIOptions={{
            canvasActions: {
              loadScene: false,
              saveToActiveFile: false,
              saveAsImage: false,
              export: false,
              toggleTheme: null,
            },
          }}
        />
      </div>

      <Dialog
        open={imageDialogOpen}
        onOpenChange={(open) => {
          if (imageSaving) return
          setImageDialogOpen(open)
          if (!open) setSavedImage(null)
        }}
      >
        <DialogContent className="max-w-md">
          {savedImage ? (
            <>
              <DialogHeader>
                <DialogTitle>已保存到图片库</DialogTitle>
                <DialogDescription>
                  已保存为「{savedImage.display_name}」，可在文章编辑器中通过「图片库」插入。
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                <img
                  src={savedImage.url}
                  alt={savedImage.display_name}
                  className="max-h-40 w-full rounded-md border bg-muted/30 object-contain"
                />
                <Input
                  readOnly
                  value={savedImageMarkdown}
                  aria-label="Markdown 引用"
                  onFocus={(e) => e.currentTarget.select()}
                />
              </div>
              <DialogFooter className="gap-2 sm:gap-2">
                <Button variant="outline" onClick={() => void handleCopySavedImageMarkdown()}>
                  <Copy /> 复制 Markdown
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setImageDialogOpen(false)
                    navigate('/images')
                  }}
                >
                  <ExternalLink /> 查看图片库
                </Button>
                <Button onClick={() => setImageDialogOpen(false)}>关闭</Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>保存到图片库</DialogTitle>
                <DialogDescription>
                  将当前画布导出为 PNG 快照并保存到当前公众号的图片库（不超过
                  10MB）。后续修改绘图不会自动更新已保存的图片。
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label htmlFor="drawing-image-name" className="text-sm font-medium">
                    图片名称
                  </label>
                  <Input
                    id="drawing-image-name"
                    autoFocus
                    value={imageName}
                    maxLength={100}
                    placeholder="图片名称"
                    onChange={(e) => setImageName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="drawing-image-group" className="text-sm font-medium">
                    分组
                  </label>
                  <Select value={imageGroupId} onValueChange={setImageGroupId}>
                    <SelectTrigger id="drawing-image-group" aria-label="图片分组">
                      <SelectValue placeholder="未分组" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_GROUP}>未分组</SelectItem>
                      {imageGroups.map((group) => (
                        <SelectItem key={group.id} value={group.id}>
                          {group.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {imageGroupsLoading && (
                    <p className="text-xs text-muted-foreground">正在加载分组…</p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="drawing-image-keywords" className="text-sm font-medium">
                    关键字
                  </label>
                  <Input
                    id="drawing-image-keywords"
                    value={imageKeywords}
                    maxLength={200}
                    placeholder="便于在图片库搜索，例如：绘图"
                    onChange={(e) => setImageKeywords(e.target.value)}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setImageDialogOpen(false)}
                  disabled={imageSaving}
                >
                  取消
                </Button>
                <Button onClick={() => void handleSaveToImageLibrary()} disabled={imageSaving}>
                  {imageSaving && <Loader2 className="animate-spin" />}
                  保存到图片库
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <DrawingVersionDialog
        open={versionDialogOpen}
        onOpenChange={setVersionDialogOpen}
        drawingId={id}
        accountId={accountId || undefined}
        resolveBaseVersion={resolveRestoreBaseVersion}
        onRestored={handleVersionRestored}
        onConflict={handleVersionRestoreConflict}
      />

      <ConfirmDialog
        open={conflictConfirmOpen}
        onOpenChange={setConflictConfirmOpen}
        title="重新加载最新版本"
        description="重新加载会丢弃当前窗口里尚未保存的修改。建议先通过右上角「导出」保存当前场景，再确认重新加载。"
        confirmText="放弃并重新加载"
        destructive
        onConfirm={handleConflictReload}
      />
      <ConfirmDialog
        open={leaveConfirmOpen}
        onOpenChange={setLeaveConfirmOpen}
        title="离开编辑器"
        description="当前绘图存在版本冲突且修改尚未保存，确定放弃这些修改并返回绘图列表吗？"
        confirmText="放弃并离开"
        destructive
        onConfirm={() => {
          dirtyRef.current = false
          clearTimer()
          navigate('/drawings')
        }}
      />
    </div>
  )
}
