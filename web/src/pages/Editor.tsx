import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  ClipboardCopy,
  Code2,
  Columns2,
  Command,
  Download,
  Eye,
  FileCode2,
  FileDown,
  FileText,
  GalleryHorizontal,
  GripVertical,
  Images,
  Info,
  LayoutTemplate,
  ListChecks,
  ListPlus,
  Loader2,
  Monitor,
  MoreHorizontal,
  PanelLeft,
  PanelRight,
  Plus,
  RotateCcw,
  Shapes,
  Smartphone,
  Sparkles,
  Table2,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { MarkdownEditor } from '@/components/editor/MarkdownEditor'
import { EditorToolbar } from '@/components/editor/EditorToolbar'
import { ComponentPanel } from '@/components/editor/ComponentPanel'
import { StylePanel } from '@/components/editor/StylePanel'
import { TemplateModal } from '@/components/editor/TemplateModal'
import { TableModal } from '@/components/editor/TableModal'
import { ReadmoreModal } from '@/components/editor/ReadmoreModal'
import { CssEditorModal } from '@/components/editor/CssEditorModal'
import { ImageLibraryModal } from '@/components/editor/ImageLibraryModal'
import { DrawingPickerModal } from '@/components/editor/DrawingPickerModal'
import { GalleryInsertDialog } from '@/components/editor/GalleryInsertDialog'
import { ImageTextInsertDialog } from '@/components/editor/ImageTextInsertDialog'
import { PreflightDialog } from '@/components/editor/PreflightDialog'
import { ManualCopyDialog } from '@/components/editor/ManualCopyDialog'
import { CommandPalette, type CommandAction } from '@/components/editor/CommandPalette'
import { analyzeArticle, type PreflightResult } from '@/lib/preflight'
import { useEditorStore, setRouteRewrite, type SaveState } from '@/stores/editor'
import { useAccountStore } from '@/stores/account'
import { AccountAvatar } from '@/components/account/AccountAvatar'
import { cm } from '@/lib/cm'
import { ARTICLE_TEMPLATES } from '@/lib/articleTemplates'
import { apiErrorText } from '@/lib/api'
import { clampCodePoints, cn } from '@/lib/utils'
import { hydrateComponents } from '@/lib/componentRuntime'
import { formatDoc, solveForWeChat } from '@/utils/markdown'

const SPLIT_KEY = 'moge-editor-split'
const MOBILE_WIDTH_KEY = 'moge-mobile-width'

const MOBILE_SIZES = [
  { width: 320, label: '320px · 小屏' },
  { width: 360, label: '360px · 安卓' },
  { width: 375, label: '375px · 标准' },
  { width: 390, label: '390px · iPhone 14/15' },
  { width: 414, label: '414px · Plus' },
  { width: 430, label: '430px · Pro Max' },
  { width: 480, label: '480px · 大屏' },
]

function saveStateText(
  saveState: SaveState,
  lastError: string,
  lastSavedAt: string,
  offline: boolean
) {
  switch (saveState) {
    case 'saving':
      return '保存中…'
    case 'error':
      return lastError ? `保存失败：${lastError}` : '保存失败，点击重试'
    case 'saved':
      return lastSavedAt ? `已保存 ${lastSavedAt}` : '已保存'
    case 'dirty':
      return offline ? '未保存：后端未连接' : '有未保存改动'
    default:
      return offline ? '后端未连接' : '未保存'
  }
}

function downloadTextFile(content: string, name: string, ext: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${name}.${ext}`
  a.click()
  URL.revokeObjectURL(url)
}

/** 把正文里引用本机图片库的 /uploads/ 图片转成 data URL，导出或粘贴到公众号时图片不会丢 */
async function inlineLocalImages(root: HTMLElement) {
  const images = Array.from(root.querySelectorAll('img'))
  await Promise.all(
    images.map(async (img) => {
      const src = img.getAttribute('src') || ''
      if (!src.startsWith('/uploads/')) return
      try {
        const res = await fetch(src, { credentials: 'same-origin' })
        if (!res.ok || !(res.headers.get('content-type') || '').startsWith('image/')) return
        const blob = await res.blob()
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(String(reader.result))
          reader.onerror = () => reject(reader.error)
          reader.readAsDataURL(blob)
        })
        img.setAttribute('src', dataUrl)
      } catch {
        /* 图片读取失败时保留原地址 */
      }
    })
  )
}

/**
 * 判断是否为 Safari / WebKit 内核（不含 Chrome、Edge、Opera 等 Chromium 浏览器）。
 * WebKit 对 copy 事件里自定义 clipboardData 支持不完整，需要走隐藏 iframe 选区复制。
 */
function isWebKitBrowser() {
  const ua = navigator.userAgent || ''
  return /AppleWebKit/.test(ua) && !/Chrome|Chromium|Edg|OPR|Android/i.test(ua)
}

/**
 * 生成剪贴板纯文本。
 * 不使用 innerText，避免浏览器为 ol/li 自动补上 "1. " 列表标记——微信编辑器会把它
 * 误判为 Markdown 语法并弹出「检测到Markdown语法 / 转换格式」。同时清理文本中
 * 可能残留的标题、列表、引用等 Markdown 行首符号。
 */
function buildPlainText(root: HTMLElement): string {
  const blockTags = new Set([
    'ADDRESS',
    'ARTICLE',
    'ASIDE',
    'BLOCKQUOTE',
    'DD',
    'DIV',
    'DL',
    'DT',
    'FIGCAPTION',
    'FIGURE',
    'FOOTER',
    'H1',
    'H2',
    'H3',
    'H4',
    'H5',
    'H6',
    'HEADER',
    'HR',
    'LI',
    'MAIN',
    'NAV',
    'OL',
    'P',
    'PRE',
    'SECTION',
    'TABLE',
    'TBODY',
    'TD',
    'TFOOT',
    'TH',
    'THEAD',
    'TR',
    'UL',
  ])
  let out = ''
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      out += (node.textContent || '').replace(/\s+/g, ' ')
      return
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return
    const el = node as HTMLElement
    const tag = el.tagName
    if (tag === 'STYLE' || tag === 'SCRIPT' || tag === 'NOSCRIPT' || tag === 'SVG' || tag === 'IMG')
      return
    if (tag === 'BR') {
      out += '\n'
      return
    }
    const isBlock = blockTags.has(tag)
    if (isBlock) out += '\n'
    el.childNodes.forEach(walk)
    if (isBlock) out += '\n'
  }
  walk(root)
  return (
    out
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n[ \t]+/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
      // 列表渲染器会生成字面量 "1. " / "• " 前缀，纯文本中转换成非 Markdown 写法
      .replace(/^(\s*)(\d+)[.．)]\s*/gm, '$1$2、')
      .replace(/^(\s*)[-*+•·]\s+/gm, '$1')
      .replace(/^(\s*)#{1,6}\s+/gm, '$1')
      .replace(/^(\s*)>\s?/gm, '$1')
      .replace(/\*\*([^*\n]+)\*\*/g, '$1')
      .replace(/`{3,}/g, '')
      .replace(/\[([^\]\n]+)\]\([^)]*\)/g, '$1')
  )
}

/**
 * 写入渲染后的富文本剪贴板。
 * - Chromium / Firefox：在 copy 事件中显式写入 text/html 与 text/plain，内容与
 *   solveForWeChat 结果完全一致，不会带入编辑器页面的背景色、字体等计算样式。
 * - Safari / WebKit：用隔离的隐藏 iframe 选中最终结果后复制，避免页面样式污染。
 * - 仍然失败时再尝试 Clipboard API；全部失败返回 false 由调用方提示错误。
 */
async function writeRichClipboard(
  holder: HTMLElement,
  html: string,
  plain: string
): Promise<boolean> {
  if (!isWebKitBrowser()) {
    let handled = false
    const onCopy = (e: ClipboardEvent) => {
      if (!e.clipboardData) return
      e.clipboardData.setData('text/html', html)
      e.clipboardData.setData('text/plain', plain)
      e.preventDefault()
      handled = true
    }
    const range = document.createRange()
    range.selectNodeContents(holder)
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
    document.addEventListener('copy', onCopy, true)
    let copied: boolean
    try {
      copied = document.execCommand('copy')
    } catch {
      copied = false
    } finally {
      document.removeEventListener('copy', onCopy, true)
      selection?.removeAllRanges()
    }
    if (copied && handled) return true
  }

  // WebKit 兜底：在无页面样式的隐藏 iframe 中选中最终 HTML 后复制
  let iframe: HTMLIFrameElement | null = null
  try {
    iframe = document.createElement('iframe')
    iframe.setAttribute('aria-hidden', 'true')
    iframe.style.cssText = 'position:fixed;left:-9999px;top:0;width:800px;height:600px;border:0;'
    document.body.appendChild(iframe)
    const doc = iframe.contentDocument
    if (!doc) throw new Error('iframe document unavailable')
    doc.open()
    doc.write(
      '<!doctype html><html><head><meta charset="utf-8"><style>' +
        'html,body{margin:0;padding:0;background:transparent;}' +
        'body{font-family:ui-sans-serif,system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;color:#13221f;}' +
        '</style></head><body>' +
        html +
        '</body></html>'
    )
    doc.close()
    const docRange = doc.createRange()
    docRange.selectNodeContents(doc.body)
    const docSelection = iframe.contentWindow?.getSelection()
    docSelection?.removeAllRanges()
    docSelection?.addRange(docRange)
    iframe.contentWindow?.focus()
    let copied = false
    try {
      copied = doc.execCommand('copy')
    } catch {
      copied = false
    }
    docSelection?.removeAllRanges()
    iframe.remove()
    iframe = null
    if (copied) return true
  } catch {
    if (iframe) iframe.remove()
  }

  try {
    if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([plain], { type: 'text/plain' }),
        }),
      ])
      return true
    }
  } catch {
    /* 所有路径都失败时返回 false */
  }
  return false
}

export function EditorPage() {
  const navigate = useNavigate()
  const params = useParams<{ id?: string }>()
  const [searchParams] = useSearchParams()
  const id = params.id || ''
  const templateId = searchParams.get('template') || ''

  const store = useEditorStore()
  const activeAccount = useAccountStore((s) => s.activeAccount)
  const [ready, setReady] = useState(false)
  const [showComponents, setShowComponents] = useState(() => window.innerWidth >= 1280)
  const [showConfigs, setShowConfigs] = useState(() => window.innerWidth >= 1180)
  const [viewType, setViewType] = useState<'mobile' | 'web'>('mobile')
  const [mobileWidth, setMobileWidth] = useState(() => {
    const saved = Number(localStorage.getItem(MOBILE_WIDTH_KEY))
    return MOBILE_SIZES.some((item) => item.width === saved) ? saved : 375
  })
  const [templateOpen, setTemplateOpen] = useState(false)
  const [tableOpen, setTableOpen] = useState(false)
  const [readmoreOpen, setReadmoreOpen] = useState(false)
  const [imageOpen, setImageOpen] = useState(false)
  const [galleryOpen, setGalleryOpen] = useState(false)
  const [imageTextOpen, setImageTextOpen] = useState(false)
  const [drawingPickerOpen, setDrawingPickerOpen] = useState(false)
  const [cssOpen, setCssOpen] = useState(false)
  const [metaOpen, setMetaOpen] = useState(false)
  const [preflightOpen, setPreflightOpen] = useState(false)
  const [preflightResult, setPreflightResult] = useState<PreflightResult>({
    issues: [],
    images: [],
    externalImageUrls: [],
  })
  const [manualCopyHtml, setManualCopyHtml] = useState('')
  const [manualCopyOpen, setManualCopyOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [copying, setCopying] = useState(false)
  const [split, setSplit] = useState(() => {
    const saved = Number(localStorage.getItem(SPLIT_KEY))
    return saved >= 28 && saved <= 72 ? saved : 48
  })
  const [showBackTop, setShowBackTop] = useState(false)
  const bootedRef = useRef(false)
  const navigatingAwayRef = useRef(false)
  const splitRef = useRef<HTMLDivElement | null>(null)
  const previewScrollRef = useRef<HTMLDivElement | null>(null)
  const previewRef = useRef<HTMLDivElement | null>(null)
  const draggingRef = useRef(false)
  const syncingFromSourceRef = useRef(false)
  const syncingFromPreviewRef = useRef(false)
  const sourceSyncTimerRef = useRef<number | null>(null)
  const previewSyncTimerRef = useRef<number | null>(null)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'p') {
        event.preventDefault()
        setPaletteOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    setRouteRewrite((newId) => {
      if (navigatingAwayRef.current) return
      navigate(`/design/${newId}`, { replace: true })
    })
    return () => setRouteRewrite(null)
  }, [navigate])

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!draggingRef.current || !splitRef.current) return
      const rect = splitRef.current.getBoundingClientRect()
      const pct = ((e.clientX - rect.left) / rect.width) * 100
      setSplit(Math.min(72, Math.max(28, pct)))
    }
    const onUp = () => {
      if (!draggingRef.current) return
      draggingRef.current = false
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
  }, [])

  useEffect(() => {
    localStorage.setItem(SPLIT_KEY, String(Math.round(split)))
  }, [split])

  useEffect(() => {
    localStorage.setItem(MOBILE_WIDTH_KEY, String(mobileWidth))
  }, [mobileWidth])

  const startDrag = (e: React.PointerEvent) => {
    e.preventDefault()
    draggingRef.current = true
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
  }

  const syncPreviewScroll = useCallback((ratio: number) => {
    if (syncingFromPreviewRef.current) return
    const preview = previewScrollRef.current
    if (!preview) return
    const max = preview.scrollHeight - preview.clientHeight
    syncingFromSourceRef.current = true
    preview.scrollTop = max > 0 ? max * Math.min(1, Math.max(0, ratio)) : 0
    if (sourceSyncTimerRef.current) window.clearTimeout(sourceSyncTimerRef.current)
    sourceSyncTimerRef.current = window.setTimeout(() => {
      syncingFromSourceRef.current = false
    }, 80)
  }, [])

  const syncSourceScroll = useCallback((preview: HTMLDivElement) => {
    if (syncingFromSourceRef.current) return
    const editor = cm.getEditor()
    const scroller = editor?.getScrollerElement()
    if (!scroller) return
    const max = preview.scrollHeight - preview.clientHeight
    const ratio = max > 0 ? preview.scrollTop / max : 0
    const sourceMax = scroller.scrollHeight - scroller.clientHeight
    syncingFromPreviewRef.current = true
    scroller.scrollTop = sourceMax > 0 ? sourceMax * Math.min(1, Math.max(0, ratio)) : 0
    if (previewSyncTimerRef.current) window.clearTimeout(previewSyncTimerRef.current)
    previewSyncTimerRef.current = window.setTimeout(() => {
      syncingFromPreviewRef.current = false
    }, 80)
  }, [])

  useEffect(() => {
    return () => {
      if (sourceSyncTimerRef.current) window.clearTimeout(sourceSyncTimerRef.current)
      if (previewSyncTimerRef.current) window.clearTimeout(previewSyncTimerRef.current)
    }
  }, [])

  // 预览 DOM 每次随 store.output 更新；主题/主色/字体/字号变化会更新 output 并触发重绘。
  // 占位组件（当前为 Mermaid）统一走 componentRuntime.hydrateComponents，按当前样式生成主题并支持取消旧任务。
  useEffect(() => {
    const root = previewRef.current
    if (!root || !ready) return
    // 如果主题/主色/字体/字号变化但 output 字符串恰好没变，React 不会重写 innerHTML，
    // 此时预览里仍是旧 SVG 或上一轮尚未完成的占位节点，需要先从最新 output 恢复源码占位节点再按新主题重绘。
    if (
      root.querySelector(
        '[data-mermaid-rendered], [data-mermaid-error], pre[data-mermaid-rendering]'
      )
    ) {
      root.innerHTML = store.output
    }
    const controller = new AbortController()
    void hydrateComponents(root, {
      theme: store.theme,
      primaryColor: store.primaryColor,
      fontFamily: store.fontFamily,
      fontSize: store.fontSize,
      signal: controller.signal,
    }).catch((error) => {
      console.error('渲染组件失败', error)
    })
    return () => controller.abort()
  }, [
    ready,
    store.output,
    store.theme,
    store.primaryColor,
    store.fontFamily,
    store.fontSize,
    viewType,
  ])

  const loadFromRoute = useCallback(async (routeId: string, routeTemplateId: string) => {
    const state = useEditorStore.getState()
    if (routeId) {
      await state.open(routeId)
      return
    }
    if (state.current && state.hasUnsaved()) {
      await state.saveNow(false, true)
    }
    const template = routeTemplateId
      ? ARTICLE_TEMPLATES.find((t) => t.id === routeTemplateId) || null
      : null
    await state.startDraft(template, true)
  }, [])

  useEffect(() => {
    let cancelled = false
    const boot = async () => {
      await useEditorStore.getState().loadPresets()
      if (cancelled) return
      await loadFromRoute(id, templateId)
      if (cancelled) return
      bootedRef.current = true
      setReady(true)
    }
    void boot()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 新稿首次保存后 URL 补上 id；从外部切换文章时同步加载
  useEffect(() => {
    if (!bootedRef.current || !id) return
    const currentId = useEditorStore.getState().current?.id
    if (currentId === id) return
    void useEditorStore.getState().open(id)
  }, [id])

  useEffect(() => {
    const handler = () => {
      void useEditorStore.getState().saveNow(true)
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [])

  const current = store.current
  const statusText = saveStateText(
    store.saveState,
    store.lastError,
    store.lastSavedAt,
    store.offline
  )
  const wordCount = useMemo(
    () => (store.editorContent || '').replace(/\s/g, '').length,
    [store.editorContent]
  )
  const lineCount = useMemo(
    () => (store.editorContent ? store.editorContent.split('\n').length : 1),
    [store.editorContent]
  )
  const readMinutes = Math.max(1, Math.ceil(wordCount / 400))

  const statusTone =
    store.offline || store.saveState === 'error'
      ? 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300'
      : store.saveState === 'saving' || store.saveState === 'dirty'
        ? 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-300'
        : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300'

  const goBack = async () => {
    const state = useEditorStore.getState()
    navigatingAwayRef.current = true
    if (state.hasUnsaved()) {
      await state.saveNow(false, true)
      if (useEditorStore.getState().saveState !== 'saved') {
        const ok = window.confirm(
          `保存失败：${useEditorStore.getState().lastError || '原因未知'}。离开编辑页会丢掉未保存的改动，确定离开？`
        )
        if (!ok) {
          navigatingAwayRef.current = false
          return
        }
      }
    }
    navigate('/articles')
  }

  const baseFileName = () => {
    const title = (current?.title || '').trim()
    return title || '未命名文章'
  }

  const exportMarkdown = () => {
    const body = cm.getEditor()?.getValue() ?? current?.body ?? ''
    downloadTextFile(body, baseFileName(), 'md')
    toast.success('已导出 Markdown')
  }

  const exportHtml = async () => {
    const editorState = useEditorStore.getState()
    editorState.refreshPreview()
    const latest = useEditorStore.getState()
    const holder = document.createElement('div')
    holder.innerHTML = latest.output
    await hydrateComponents(holder, {
      theme: latest.theme,
      primaryColor: latest.primaryColor,
      fontFamily: latest.fontFamily,
      fontSize: latest.fontSize,
    })
    await inlineLocalImages(holder)
    const content = solveForWeChat(holder, latest.primaryColor)
    const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${baseFileName()}</title>
</head>
<body>
${content}
</body>
</html>`
    downloadTextFile(html, baseFileName(), 'html')
    toast.success('已导出 HTML')
  }

  const openPreflight = () => {
    const latest = useEditorStore.getState()
    const source = cm.getEditor()?.getValue() ?? latest.editorContent ?? ''
    setPreflightResult(
      analyzeArticle(source, {
        backgroundImage: latest.background.backgroundImage,
        citeStatus: latest.isCiteStatus,
      })
    )
    setPreflightOpen(true)
  }

  const copyHandle = async () => {
    setCopying(true)
    await new Promise((resolve) => setTimeout(resolve, 60))
    const holder = document.createElement('div')
    holder.style.position = 'fixed'
    holder.style.left = '-9999px'
    holder.style.top = '0'
    holder.style.whiteSpace = 'pre-wrap'
    document.body.appendChild(holder)
    try {
      // 复制前按当前正文与样式刷新一次，保证复制的是最新渲染结果
      const editorState = useEditorStore.getState()
      editorState.refreshPreview()
      const latest = useEditorStore.getState()
      holder.innerHTML = latest.output
      await hydrateComponents(holder, {
        theme: latest.theme,
        primaryColor: latest.primaryColor,
        fontFamily: latest.fontFamily,
        fontSize: latest.fontSize,
      })
      await inlineLocalImages(holder)
      const html = solveForWeChat(holder, latest.primaryColor)
      const plain = buildPlainText(holder)
      const copied = await writeRichClipboard(holder, html, plain)
      if (!copied) {
        setManualCopyHtml(html)
        setManualCopyOpen(true)
        return
      }
      toast.success('已复制渲染后的文章，可直接粘贴到公众号后台')
    } catch (e) {
      toast.error(`复制失败：${apiErrorText(e)}`)
    } finally {
      holder.remove()
      setCopying(false)
    }
  }

  const paletteActions: CommandAction[] = [
    {
      id: 'preflight',
      label: '发布前检查',
      hint: '图片 / 表格 / 链接',
      icon: <ListChecks />,
      run: openPreflight,
    },
    {
      id: 'save',
      label: '保存文章',
      hint: 'Ctrl/⌘ + S',
      icon: <CheckCircle2 />,
      run: () => void store.saveNow(),
    },
    {
      id: 'copy',
      label: '复制到公众号',
      icon: <ClipboardCopy />,
      run: () => void copyHandle(),
    },
    {
      id: 'export-md',
      label: '导出 Markdown',
      icon: <FileDown />,
      run: exportMarkdown,
    },
    {
      id: 'export-html',
      label: '导出 HTML',
      icon: <FileText />,
      run: () => void exportHtml(),
    },
    {
      id: 'template',
      label: '插入文章模板',
      icon: <LayoutTemplate />,
      run: () => setTemplateOpen(true),
    },
    {
      id: 'image',
      label: '插入图片库图片',
      icon: <Images />,
      run: () => setImageOpen(true),
    },
    {
      id: 'gallery',
      label: '插入图片画廊',
      icon: <GalleryHorizontal />,
      run: () => setGalleryOpen(true),
    },
    {
      id: 'image-text',
      label: '插入图文混排',
      icon: <Columns2 />,
      run: () => setImageTextOpen(true),
    },
    {
      id: 'drawing',
      label: '插入绘图',
      icon: <Shapes />,
      run: () => setDrawingPickerOpen(true),
    },
    {
      id: 'table',
      label: '插入表格',
      icon: <Table2 />,
      run: () => setTableOpen(true),
    },
    {
      id: 'readmore',
      label: '插入推荐阅读',
      icon: <ListPlus />,
      run: () => setReadmoreOpen(true),
    },
    {
      id: 'toggle-components',
      label: showComponents ? '隐藏组件面板' : '显示组件面板',
      icon: <PanelLeft />,
      run: () => setShowComponents((value) => !value),
    },
    {
      id: 'toggle-style',
      label: showConfigs ? '隐藏样式面板' : '显示样式面板',
      icon: <PanelRight />,
      run: () => setShowConfigs((value) => !value),
    },
    {
      id: 'toggle-view',
      label: viewType === 'mobile' ? '切换到 PC 预览' : '切换到手机预览',
      icon: <Monitor />,
      run: () => setViewType(viewType === 'mobile' ? 'web' : 'mobile'),
    },
    {
      id: 'format',
      label: '格式化 Markdown 文档',
      hint: 'Alt + Shift + F',
      icon: <Sparkles />,
      run: () => {
        const editor = cm.getEditor()
        if (!editor) return
        void formatDoc(editor.getValue())
          .then((doc) => editor.setValue(doc))
          .catch(() => toast.error('格式化失败，请检查 Markdown 语法'))
      },
    },
    {
      id: 'css',
      label: '自定义样式 CSS',
      icon: <Code2 />,
      run: () => setCssOpen(true),
    },
    {
      id: 'reset-style',
      label: '重置当前样式',
      icon: <RotateCcw />,
      run: () => {
        store.resetStyle()
        toast.success('已重置当前样式')
      },
    },
  ]

  if (!ready) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 bg-background text-muted-foreground">
        <Loader2 className="size-6 animate-spin text-primary" />
        <span className="text-sm">正在打开排版工作台…</span>
      </div>
    )
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      {/* 顶栏 */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b bg-background/95 px-2.5 backdrop-blur md:px-3">
        <div className="flex min-w-0 items-center gap-1.5">
          <Button
            variant="ghost"
            size="icon-sm"
            className="rounded-lg"
            onClick={() => void goBack()}
            title="返回文章库"
          >
            <ArrowLeft />
          </Button>
          <div className="mx-0.5 hidden h-5 w-px bg-border sm:block" />
          <Input
            value={current?.title ?? ''}
            onChange={(e) => store.updateMeta({ title: clampCodePoints(e.target.value, 64) })}
            placeholder="未命名文章"
            maxLength={64}
            disabled={!current}
            className="h-9 w-[150px] border-transparent bg-transparent px-2 text-[15px] font-semibold shadow-none transition-colors placeholder:text-muted-foreground/60 hover:border-border focus-visible:border-ring focus-visible:bg-card sm:w-[240px]"
          />
          <span
            className="hidden items-center gap-1.5 rounded-full border bg-muted/30 px-2 py-1 text-[11px] text-muted-foreground lg:inline-flex"
            title={`当前公众号：${activeAccount?.name || '我的公众号'}`}
          >
            <AccountAvatar account={activeAccount} className="size-4 rounded text-[9px]" />
            <span className="max-w-[120px] truncate">{activeAccount?.name || '我的公众号'}</span>
          </span>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 gap-1.5 px-2 text-xs text-muted-foreground"
            onClick={() => setMetaOpen(true)}
            disabled={!current}
            title="编辑作者与摘要"
          >
            <Info className="!size-3.5" />
            <span className="hidden sm:inline">元信息</span>
          </Button>
          <button
            type="button"
            onClick={() => void store.saveNow()}
            className={cn(
              'flex h-7 max-w-[240px] items-center gap-1.5 rounded-full border px-2.5 text-[11px] transition-opacity hover:opacity-80',
              statusTone
            )}
            title={statusText}
          >
            {store.saveState === 'saving' ? (
              <Loader2 className="size-3 animate-spin" />
            ) : store.saveState === 'error' || store.offline ? (
              <span className="size-1.5 rounded-full bg-current" />
            ) : (
              <CheckCircle2 className="size-3" />
            )}
            <span className="truncate">{statusText}</span>
          </button>
        </div>

        <div className="flex items-center gap-1">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="h-8 gap-1.5 px-2.5">
                <Plus className="!size-3.5" /> 插入
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem onClick={() => setTemplateOpen(true)}>
                <LayoutTemplate /> 文章模板
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setImageOpen(true)}>
                <Images /> 图片库
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setGalleryOpen(true)}>
                <GalleryHorizontal /> 图片画廊
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setImageTextOpen(true)}>
                <Columns2 /> 图文混排
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setDrawingPickerOpen(true)}>
                <Shapes /> 插入绘图
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setTableOpen(true)}>
                <Table2 /> 表格
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setReadmoreOpen(true)}>
                <ListPlus /> 推荐阅读
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="h-8 gap-1.5 px-2.5">
                <Download className="!size-3.5" /> 导出
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem onClick={exportMarkdown}>
                <FileDown /> 导出 Markdown
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => void exportHtml()}>
                <FileText /> 导出 HTML
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <div className="mx-0.5 hidden h-5 w-px bg-border sm:block" />

          <Button
            variant="ghost"
            size="icon-sm"
            className="h-8 w-8"
            onClick={openPreflight}
            title="发布前检查"
            aria-label="发布前检查"
          >
            <ListChecks />
          </Button>

          <Button
            size="sm"
            className="h-8 gap-1.5 px-3 shadow-sm"
            onClick={() => void copyHandle()}
            disabled={copying}
          >
            {copying ? (
              <Loader2 className="animate-spin" />
            ) : (
              <ClipboardCopy className="!size-3.5" />
            )}
            <span className="hidden md:inline">复制到公众号</span>
            <span className="md:hidden">复制</span>
          </Button>

          <div className="mx-0.5 hidden h-5 w-px bg-border sm:block" />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" className="h-8 w-8" title="更多操作">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem onClick={() => setPaletteOpen(true)}>
                <Command /> 快捷命令
                <span className="ml-auto text-[10px] text-muted-foreground">⇧⌘P</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setCssOpen(true)}>
                <Code2 /> 自定义样式
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  store.resetStyle()
                  toast.success('已重置当前样式')
                }}
              >
                <RotateCcw /> 重置样式
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => setShowComponents((v) => !v)}
                className="hidden xl:flex"
              >
                <PanelLeft /> {showComponents ? '隐藏组件面板' : '显示组件面板'}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => setShowConfigs((v) => !v)}
                className="hidden xl:flex"
              >
                <PanelRight /> {showConfigs ? '隐藏样式面板' : '显示样式面板'}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            variant={showComponents ? 'secondary' : 'ghost'}
            size="icon-sm"
            className="hidden h-8 w-8 xl:inline-flex"
            onClick={() => setShowComponents((v) => !v)}
            title={showComponents ? '隐藏组件面板' : '显示组件面板'}
          >
            <PanelLeft />
          </Button>
          <Button
            variant={showConfigs ? 'secondary' : 'ghost'}
            size="icon-sm"
            className="hidden h-8 w-8 xl:inline-flex"
            onClick={() => setShowConfigs((v) => !v)}
            title={showConfigs ? '隐藏样式面板' : '显示样式面板'}
          >
            <PanelRight />
          </Button>
        </div>
      </header>

      {/* 工作区 */}
      <div className="editor-workbench flex min-h-0 flex-1 gap-3 overflow-hidden bg-[#eef3f1] p-3 dark:bg-background">
        {showComponents && <ComponentPanel className="hidden xl:flex" />}

        <div
          ref={splitRef}
          className="editor-center-island flex min-w-0 flex-1 overflow-hidden rounded-xl border bg-card shadow-sm"
        >
          {/* 编辑区 */}
          <div style={{ width: `${split}%` }} className="flex min-w-0 flex-col">
            <div className="flex h-10 shrink-0 items-center justify-between border-b px-3">
              <div className="flex items-center gap-1.5 text-xs font-medium">
                <FileCode2 className="size-3.5 text-primary" />
                <span>Markdown 源码</span>
              </div>
              <span className="hidden text-[11px] text-muted-foreground sm:inline">
                支持 Markdown 与扩展组件语法
              </span>
            </div>
            <EditorToolbar />
            <div className="editor-host min-h-0 flex-1 overflow-hidden bg-card">
              <MarkdownEditor onScroll={syncPreviewScroll} />
            </div>
            <div className="flex h-7 shrink-0 items-center justify-between border-t bg-muted/25 px-3 text-[11px] text-muted-foreground">
              <div className="flex items-center gap-3">
                <span>字数 {wordCount}</span>
                <span>行数 {lineCount}</span>
                <span>约 {readMinutes} 分钟阅读</span>
              </div>
              <span className="hidden sm:inline">Ctrl/⌘ + S 保存</span>
            </div>
          </div>

          {/* 分隔拖拽 */}
          <div
            role="separator"
            aria-orientation="vertical"
            title="拖动调整编辑区与预览区宽度"
            onPointerDown={startDrag}
            className="group relative z-10 flex w-2 shrink-0 cursor-col-resize items-center justify-center border-x bg-muted/30 transition-colors hover:bg-primary/10"
          >
            <GripVertical className="size-3 text-muted-foreground/50 transition-colors group-hover:text-primary" />
          </div>

          {/* 预览区 */}
          <div className="flex min-w-0 flex-1 flex-col bg-muted/20">
            <div className="flex h-10 shrink-0 items-center justify-between border-b bg-card px-3">
              <div className="flex items-center gap-1.5 text-xs font-medium">
                <Eye className="size-3.5 text-primary" />
                <span>实时预览</span>
                {viewType === 'mobile' ? (
                  <Select
                    value={String(mobileWidth)}
                    onValueChange={(value) => setMobileWidth(Number(value))}
                  >
                    <SelectTrigger
                      className="h-7 w-[172px] rounded-md px-2 text-[11px] font-normal"
                      title="选择手机预览尺寸"
                      aria-label="手机预览尺寸"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MOBILE_SIZES.map((item) => (
                        <SelectItem key={item.width} value={String(item.width)}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <span className="ml-1 rounded bg-muted px-1.5 py-0.5 text-[10px] font-normal text-muted-foreground">
                    PC 宽度
                  </span>
                )}
              </div>
              <div className="flex rounded-lg border bg-muted/40 p-0.5">
                <button
                  type="button"
                  onClick={() => setViewType('mobile')}
                  className={cn(
                    'flex h-6 items-center gap-1 rounded-md px-2 text-[11px] transition-colors',
                    viewType === 'mobile'
                      ? 'bg-background font-medium text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                  title="手机视图"
                >
                  <Smartphone className="size-3.5" />
                  手机
                </button>
                <button
                  type="button"
                  onClick={() => setViewType('web')}
                  className={cn(
                    'flex h-6 items-center gap-1 rounded-md px-2 text-[11px] transition-colors',
                    viewType === 'web'
                      ? 'bg-background font-medium text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                  title="PC 视图"
                >
                  <Monitor className="size-3.5" />
                  PC
                </button>
              </div>
            </div>

            <div
              ref={previewScrollRef}
              onScroll={(e) => {
                const preview = e.currentTarget as HTMLDivElement
                setShowBackTop(preview.scrollTop > 240)
                syncSourceScroll(preview)
              }}
              className="preview-canvas relative min-h-0 flex-1 overflow-y-auto p-5"
            >
              {viewType === 'mobile' ? (
                <div
                  style={{ width: `${mobileWidth + 18}px` }}
                  className="moge-phone-frame mx-auto max-w-full"
                >
                  <span className="moge-phone-btn moge-phone-vol-up" />
                  <span className="moge-phone-btn moge-phone-vol-down" />
                  <span className="moge-phone-btn moge-phone-power" />
                  <div className="moge-phone-screen">
                    <div className="moge-phone-status">
                      <span>9:41</span>
                      <i className="moge-phone-island" />
                      <span>100%</span>
                    </div>
                    <div
                      ref={previewRef}
                      className="preview-paper min-h-[560px] p-5 pt-4"
                      style={{ ['--md-primary-color' as string]: store.primaryColor }}
                      dangerouslySetInnerHTML={{ __html: store.output }}
                    />
                    <div className="moge-phone-home">
                      <i />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="moge-paper-device mx-auto w-full max-w-[760px] overflow-hidden">
                  <div className="moge-device-notch">
                    <span>PC · 桌面预览</span>
                  </div>
                  <div
                    ref={previewRef}
                    className="preview-paper min-h-[560px] p-8"
                    style={{ ['--md-primary-color' as string]: store.primaryColor }}
                    dangerouslySetInnerHTML={{ __html: store.output }}
                  />
                </div>
              )}

              {showBackTop && (
                <Button
                  variant="outline"
                  size="icon-sm"
                  className="sticky bottom-3 float-right -mt-12 mr-1 rounded-full shadow-md"
                  onClick={() => previewScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
                  title="回到顶部"
                >
                  <ArrowUp />
                </Button>
              )}
            </div>
          </div>
        </div>

        {showConfigs && (
          <StylePanel onOpenCss={() => setCssOpen(true)} className="hidden xl:flex" />
        )}
      </div>

      {/* 元信息弹窗 */}
      <Dialog open={metaOpen} onOpenChange={setMetaOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>文章元信息</DialogTitle>
            <DialogDescription>作者与摘要会随文章一起保存，并用于公众号展示。</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">作者</label>
              <Input
                value={current?.author ?? ''}
                maxLength={8}
                placeholder="公众号作者（最多 8 字）"
                onChange={(e) => store.updateMeta({ author: clampCodePoints(e.target.value, 8) })}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">摘要</label>
              <Textarea
                value={current?.summary ?? ''}
                maxLength={120}
                rows={4}
                placeholder="留空则由公众号截取正文开头（最多 120 字）"
                onChange={(e) =>
                  store.updateMeta({ summary: clampCodePoints(e.target.value, 120) })
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => setMetaOpen(false)}>完成</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <TemplateModal open={templateOpen} onOpenChange={setTemplateOpen} />
      <ImageLibraryModal open={imageOpen} onOpenChange={setImageOpen} />
      <GalleryInsertDialog open={galleryOpen} onOpenChange={setGalleryOpen} />
      <ImageTextInsertDialog open={imageTextOpen} onOpenChange={setImageTextOpen} />
      <PreflightDialog
        open={preflightOpen}
        result={preflightResult}
        onOpenChange={setPreflightOpen}
        onCopyAnyway={() => {
          setPreflightOpen(false)
          void copyHandle()
        }}
        onExportHtml={() => {
          setPreflightOpen(false)
          void exportHtml()
        }}
      />
      <ManualCopyDialog
        open={manualCopyOpen}
        html={manualCopyHtml}
        onOpenChange={setManualCopyOpen}
      />
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} actions={paletteActions} />
      <DrawingPickerModal open={drawingPickerOpen} onOpenChange={setDrawingPickerOpen} />
      <TableModal open={tableOpen} onOpenChange={setTableOpen} />
      <ReadmoreModal open={readmoreOpen} onOpenChange={setReadmoreOpen} />
      <CssEditorModal open={cssOpen} onOpenChange={setCssOpen} />
    </div>
  )
}
