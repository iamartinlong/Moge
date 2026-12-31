import { create } from 'zustand'
import { toast } from 'sonner'

import {
  apiCreateArticle,
  apiCreatePreset,
  apiDeletePreset,
  apiErrorText,
  apiGetArticle,
  apiListPresets,
  apiSaveArticle,
  apiUpdatePreset,
  getApiAccountId,
  type ArticleDetail,
  type Preset,
} from '@/lib/api'
import { cm } from '@/lib/cm'
import { renderMarkdown } from '@/lib/markdownEngine'
import { type ArticleTemplate } from '@/lib/articleTemplates'
import { getStyleString } from '@/utils/markdown'
import { buildAuthorIntroHtml } from '@/utils/markdown/authorIntro'
import { backgroundPatternStyle } from '@/lib/backgroundPatterns'
import type { CuratedStylePreset } from '@/settings/markdown/stylePresets'
import { themeMap } from '@/settings/markdown/theme'
import {
  codeBlockThemeOptions,
  colorOptions,
  fontFamilyOptions,
  fontSizeOptions,
  legendOptions,
} from '@/settings/markdown/style'
import DEFAULT_CSS_CONTENT from '@/assets/example/themes/default/theme-css.txt?raw'

export interface CssTab {
  title: string
  name: string
  content: string
}

export interface BackgroundConfig {
  backgroundImage: string
  background: string
  pattern?: string
  selectColor: boolean
  babckgroundTexture: any
  previewScaleType: string
  padding: number
}

export interface ReadmoreData {
  name: string
  data: { title: string; url: string }[]
}

export type SaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'error'
export type DesignView = 'mobile' | 'web'
export type ThemeKey = keyof typeof themeMap

const defaultBackground = (): BackgroundConfig => ({
  backgroundImage: '',
  background: '',
  pattern: 'none',
  selectColor: false,
  babckgroundTexture: null,
  previewScaleType: '',
  padding: 0,
})

const defaultReadmore = (): ReadmoreData => ({
  name: '推荐阅读',
  data: [{ title: 'Markdown 编辑器', url: '' }],
})

const defaultThemeKey: ThemeKey = 'default'
const defaultPrimaryColor = colorOptions[0].value
const defaultFontSize = fontSizeOptions[3].value
const defaultFontFamily = fontFamilyOptions[0].value
const defaultCodeTheme = codeBlockThemeOptions[18].value
const defaultLegend = legendOptions[3].value

const blankDraft = (): ArticleDetail => ({
  id: '',
  title: '',
  summary: '',
  author: '',
  status: 'draft',
  group: '',
  preset_id: '',
  style: {},
  word_count: 0,
  created_at: '',
  updated_at: '',
  body: '',
})

// 与旧版 Vue store 一致的切篇挂起序号，避免两次切换互相解锁
let suspendSeq = 0
let suspendedThrough = 0
const isSuspended = () => suspendSeq > suspendedThrough

let saveTimer: ReturnType<typeof setTimeout> | null = null
let presetsLoaded = false
let pendingPresetEdits = false
let presetTimer: ReturnType<typeof setTimeout> | null = null
let routeRewriteFn: ((id: string) => void) | null = null

export function setRouteRewrite(fn: ((id: string) => void) | null) {
  routeRewriteFn = fn
}

function nowLabel() {
  return new Date().toLocaleTimeString('zh-CN', { hour12: false })
}

export function applyCodeTheme(url: string) {
  const el = document.querySelector(`#hljs`)
  if (el) {
    el.setAttribute('href', url)
    return
  }
  const link = document.createElement('link')
  link.setAttribute('type', 'text/css')
  link.setAttribute('rel', 'stylesheet')
  link.setAttribute('href', url)
  link.setAttribute('id', 'hljs')
  document.head.appendChild(link)
}

interface EditorState {
  current: ArticleDetail | null
  editorContent: string
  output: string
  saveState: SaveState
  lastSavedAt: string
  lastError: string
  offline: boolean

  primaryColor: string
  theme: ThemeKey
  fontSize: string
  fontFamily: string
  isUseIndent: boolean
  legend: string
  isCiteStatus: boolean
  isMacCodeBlock: boolean
  codeBlockTheme: string
  background: BackgroundConfig
  readmore: ReadmoreData
  authorIntro: string
  authorIntroEnabled: boolean

  presets: Preset[]
  activePresetId: string
  cssConfig: { active: string; tabs: CssTab[] }
  presetOffline: boolean
  presetSavedAt: string

  loadPresets: () => Promise<void>
  open: (id: string) => Promise<void>
  startDraft: (template?: ArticleTemplate | null, useTemplateAccent?: boolean) => Promise<void>
  setEditorContent: (value: string) => void
  refreshPreview: () => void
  updateMeta: (
    patch: Partial<Pick<ArticleDetail, 'title' | 'summary' | 'author' | 'status'>>
  ) => void
  saveNow: (final?: boolean, skipRouteRewrite?: boolean) => Promise<void>
  scheduleSave: () => void
  hasUnsaved: () => boolean
  flushBeforeSwitch: () => Promise<boolean>

  applyStyle: (style: Record<string, any>) => void
  getStyleSnapshot: () => Record<string, any>

  colorChanged: (color: string) => void
  themChanged: (theme: ThemeKey) => void
  fontChanged: (fonts: string) => void
  sizeChanged: (size: string) => void
  setUseIndent: (value: boolean) => void
  setLegend: (value: string) => void
  setCiteStatus: (value: boolean) => void
  setMacCodeBlock: (value: boolean) => void
  codeBlockThemeChanged: (value: string) => void
  updateBackground: (patch: Partial<BackgroundConfig>) => void
  updateReadmore: (value: ReadmoreData) => void
  setAuthorIntro: (value: string) => void
  setAuthorIntroEnabled: (value: boolean) => void
  applyCuratedStyle: (preset: CuratedStylePreset) => void
  resetStyle: () => void

  selectPreset: (id: string) => void
  ensureActiveFor: (id: string) => boolean
  createPreset: (name: string) => Promise<string>
  removePreset: (id: string) => Promise<boolean>
  setCssContent: (content: string, skipPersist?: boolean) => void
  flushPresetEdits: () => Promise<void>

  insertAtCursor: (text: string, mode?: 'cursor' | 'append') => void
  applyTemplate: (tpl: ArticleTemplate, mode: 'append' | 'replace', useAccent?: boolean) => void
}

const activeCssContent = (s: Pick<EditorState, 'cssConfig'>) => {
  const tab = s.cssConfig.tabs.find((t) => t.name === s.cssConfig.active) ?? s.cssConfig.tabs[0]
  return tab?.content || DEFAULT_CSS_CONTENT
}

let storeGetRef: (() => EditorState) | null = null
let previewTimer: ReturnType<typeof setTimeout> | null = null
const PREVIEW_DEBOUNCE_MS = 120
const clearPreviewTimer = () => {
  if (previewTimer !== null) {
    clearTimeout(previewTimer)
    previewTimer = null
  }
}
const schedulePreviewRefresh = (refresh: () => void) => {
  clearPreviewTimer()
  previewTimer = setTimeout(() => {
    previewTimer = null
    refresh()
  }, PREVIEW_DEBOUNCE_MS)
}
const liveBody = (): string => cm.getEditor()?.getValue() ?? storeGetRef?.().editorContent ?? ''

const optionsFromState = (s: EditorState) => ({
  theme: s.theme,
  primaryColor: s.primaryColor,
  fontSize: s.fontSize,
  fontFamily: s.fontFamily,
  isUseIndent: s.isUseIndent,
  legend: s.legend,
  citeStatus: s.isCiteStatus,
  css: activeCssContent(s),
})

export const useEditorStore = create<EditorState>((set, get) => ({
  current: null,
  editorContent: '',
  output: '',
  saveState: 'idle',
  lastSavedAt: '',
  lastError: '',
  offline: false,

  primaryColor: defaultPrimaryColor,
  theme: defaultThemeKey,
  fontSize: defaultFontSize,
  fontFamily: defaultFontFamily,
  isUseIndent: false,
  legend: defaultLegend,
  isCiteStatus: false,
  isMacCodeBlock: true,
  codeBlockTheme: defaultCodeTheme,
  background: defaultBackground(),
  readmore: defaultReadmore(),
  authorIntro: '',
  authorIntroEnabled: false,

  presets: [],
  activePresetId: '',
  cssConfig: {
    active: 'default',
    tabs: [{ title: '默认方案', name: 'default', content: DEFAULT_CSS_CONTENT }],
  },
  presetOffline: false,
  presetSavedAt: '',

  refreshPreview: () => {
    clearPreviewTimer()
    const s = get()
    const body = liveBody() || s.editorContent || ''
    const html = renderMarkdown(body, optionsFromState(s))

    const editorStyle: string[] = [`--md-primary-color:${s.primaryColor}`]
    if (s.background.babckgroundTexture) {
      editorStyle.push(getStyleString({ ...s.background.babckgroundTexture }))
    }
    if (s.background.background) editorStyle.push(`background-color:${s.background.background}`)
    if (s.background.backgroundImage)
      editorStyle.push(`background-image:url(${s.background.backgroundImage})`)
    const patternStyle = backgroundPatternStyle(s.background.pattern)
    if (patternStyle) editorStyle.push(patternStyle.replace(/;$/, ''))
    const wrapperStyle = s.background.padding > 0 ? `padding:${s.background.padding}px` : ''

    let output = html
    if (s.isMacCodeBlock) {
      output += `<style>.hljs.code__pre > .mac-sign { display: flex; }</style>`
    }
    output += `<style>.code__pre { padding: 0 !important; } .hljs.code__pre code { display: -webkit-box; padding: 0.5em 1em 1em; overflow-x: auto; text-indent: 0; }</style>`
    if (s.authorIntroEnabled) {
      output += buildAuthorIntroHtml(s.authorIntro, s.primaryColor)
    }

    const finalHtml = `<section data-tools="stylelish-editor" style="${editorStyle.join(';')}"><section data-tools-wrapper="stylelish-editor-wrapper" style="${wrapperStyle}">${output}</section></section>`
    applyCodeTheme(s.codeBlockTheme)
    set({ output: finalHtml })
  },

  loadPresets: async () => {
    let items: Preset[]
    try {
      items = await apiListPresets()
      if (items.length === 0) {
        const created = await apiCreatePreset({
          name: '默认方案',
          css: DEFAULT_CSS_CONTENT,
          style: {},
        })
        items = [created]
      }
      set({ presetOffline: false })
    } catch {
      set({ presetOffline: true })
      items = get().presets
    }

    if (!items.length) {
      items = [
        {
          id: 'local-default',
          name: '默认方案',
          css: DEFAULT_CSS_CONTENT,
          style: {},
          built_in: false,
          created_at: '',
          updated_at: '',
        },
      ]
    }

    const s = get()
    let activeId = s.activePresetId
    if (!items.some((p) => p.id === activeId)) activeId = items[0].id
    const tabs = items.map((p) => ({ title: p.name, name: p.id, content: p.css }))
    set({
      presets: items,
      activePresetId: activeId,
      cssConfig: { active: activeId, tabs },
      presetOffline: s.presetOffline,
    })

    if (pendingPresetEdits && items.length) {
      await get().flushPresetEdits()
    }
    presetsLoaded = true
    get().refreshPreview()
  },

  applyStyle: (style) => {
    const patch: Partial<EditorState> = {}
    if (style.color) patch.primaryColor = style.color
    if (style.size) patch.fontSize = style.size
    if (style.fonts) patch.fontFamily = style.fonts
    if (style.theme && themeMap[style.theme as ThemeKey]) patch.theme = style.theme as ThemeKey
    if (style.use_indent !== undefined) patch.isUseIndent = !!style.use_indent
    if (style.legend) patch.legend = style.legend
    if (style.cite_status !== undefined) patch.isCiteStatus = !!style.cite_status
    if (style.mac_code_block !== undefined) patch.isMacCodeBlock = !!style.mac_code_block
    if (style.code_block_theme) patch.codeBlockTheme = style.code_block_theme
    if (style.background) patch.background = { ...defaultBackground(), ...style.background }
    if (style.readmore) patch.readmore = style.readmore
    if (typeof style.author_intro === 'string') patch.authorIntro = style.author_intro
    if (style.author_intro_enabled !== undefined) {
      patch.authorIntroEnabled = !!style.author_intro_enabled
    }
    set(patch)
    get().refreshPreview()
  },

  getStyleSnapshot: () => {
    const s = get()
    return {
      color: s.primaryColor,
      size: s.fontSize,
      fonts: s.fontFamily,
      theme: s.theme,
      use_indent: s.isUseIndent,
      legend: s.legend,
      cite_status: s.isCiteStatus,
      mac_code_block: s.isMacCodeBlock,
      code_block_theme: s.codeBlockTheme,
      background: { ...s.background },
      readmore: JSON.parse(JSON.stringify(s.readmore)),
      author_intro: s.authorIntro,
      author_intro_enabled: s.authorIntroEnabled,
    }
  },

  setEditorContent: (value) => {
    set({ editorContent: value })
    schedulePreviewRefresh(get().refreshPreview)
    get().scheduleSave()
  },

  updateMeta: (patch) => {
    const current = get().current
    if (!current) return
    set({ current: { ...current, ...patch } })
    get().scheduleSave()
  },

  scheduleSave: () => {
    const s = get()
    if (isSuspended() || !s.current) return
    // 空的新稿（正文和标题都还没写）不落库，避免点开又关掉攒空文章
    if (!s.current.id && !liveBody().trim() && !s.current.title.trim()) return
    set({ saveState: 'dirty' })
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      void get().saveNow()
    }, 1200)
  },

  hasUnsaved: () => {
    const s = get()
    if (!s.current) return false
    if (s.saveState !== 'saved' && s.saveState !== 'idle') return true
    return liveBody() !== s.current.body
  },

  saveNow: async (final = false, skipRouteRewrite = false) => {
    const s = get()
    if (!s.current || isSuspended()) return
    const payload: ArticleDetail = {
      ...s.current,
      body: liveBody(),
      preset_id: s.activePresetId,
      style: s.getStyleSnapshot(),
    }
    if (final) {
      try {
        const url = payload.id ? `/api/articles/${payload.id}` : `/api/articles`
        const headers: Record<string, string> = { 'Content-Type': 'application/json' }
        const accountId = getApiAccountId()
        if (accountId) headers['X-Account-Id'] = accountId
        const res = await fetch(url, {
          method: payload.id ? 'PUT' : 'POST',
          headers,
          body: payload.id
            ? JSON.stringify(payload)
            : JSON.stringify({ title: payload.title, body: payload.body }),
          keepalive: true,
        })
        if (!res.ok) set({ lastError: `服务返回 ${res.status}` })
      } catch {
        /* 页面已在关闭，无处反馈 */
      }
      return
    }

    set({ saveState: 'saving' })
    const isNew = !payload.id
    try {
      let saved: ArticleDetail
      if (isNew) {
        const created = await apiCreateArticle(payload.title, payload.body)
        if (!created?.id) throw new Error('新建文章没有返回文章内容')
        saved = await apiSaveArticle({ ...created, ...payload, id: created.id })
      } else {
        saved = await apiSaveArticle(payload)
      }
      if (!saved || !saved.id) throw new Error('保存没有返回文章内容')
      const latest = get()
      set({
        current: saved,
        lastError: '',
        offline: false,
        saveState: 'saved',
        lastSavedAt: nowLabel(),
      })
      if (isNew && !skipRouteRewrite && latest.current) {
        routeRewriteFn?.(saved.id)
      }
    } catch (e) {
      set({
        lastError: apiErrorText(e),
        saveState: 'error',
        offline: true,
      })
    }
  },

  flushBeforeSwitch: async () => {
    const s = get()
    if (!s.current || isSuspended()) return true
    if (!s.hasUnsaved()) return true
    const wasDraft = !s.current.id
    const target = s.current.id
    try {
      await s.saveNow(false)
    } catch {
      /* saveNow 已记录错误 */
    }
    const after = get()
    if (wasDraft) return after.saveState === 'saved'
    return after.current?.id === target && after.saveState === 'saved'
  },

  open: async (id) => {
    const s = get()
    if (!id || (s.current?.id === id && !isSuspended())) return
    const previous = s.current?.title || ''
    const flushed = await get().flushBeforeSwitch()
    const token = ++suspendSeq
    try {
      const detail = await apiGetArticle(id)
      if (!detail?.id) throw new Error('没有读到文章内容')
      if (suspendSeq > token) return
      // 先换内容再换 current，避免中间状态把旧稿写进新文章
      cm.getEditor()?.setValue(detail.body)
      set({
        editorContent: detail.body,
        current: detail,
        saveState: 'saved',
        lastSavedAt: nowLabel(),
        lastError: '',
        offline: false,
      })
      if (detail.preset_id) get().ensureActiveFor(detail.preset_id)
      get().applyStyle(detail.style || {})
      set({ saveState: 'saved' })
      if (!flushed) {
        toast.error(`切走前「${previous}」的改动没存上，切回去会自动重试`)
      }
    } catch (e) {
      set({ lastError: apiErrorText(e), offline: true })
      toast.error(`打开文章失败：${apiErrorText(e)}`)
    } finally {
      suspendedThrough = Math.max(suspendedThrough, token)
    }
  },

  startDraft: async (template = null, useTemplateAccent = true) => {
    const token = ++suspendSeq
    const draft = blankDraft()
    cm.getEditor()?.setValue('')
    set({
      current: draft,
      editorContent: '',
      saveState: 'idle',
      lastError: '',
      offline: false,
    })
    suspendedThrough = Math.max(suspendedThrough, token)
    get().refreshPreview()
    if (template) {
      get().applyTemplate(template, 'replace', useTemplateAccent)
    }
  },

  // ---- 样式 ----
  colorChanged: (color) => {
    set({ primaryColor: color })
    get().refreshPreview()
    get().scheduleSave()
  },
  themChanged: (theme) => {
    set({ theme })
    get().refreshPreview()
    get().scheduleSave()
  },
  fontChanged: (fonts) => {
    set({ fontFamily: fonts })
    get().refreshPreview()
    get().scheduleSave()
  },
  sizeChanged: (size) => {
    set({ fontSize: size })
    get().refreshPreview()
    get().scheduleSave()
  },
  setUseIndent: (value) => {
    set({ isUseIndent: value })
    get().refreshPreview()
    get().scheduleSave()
  },
  setLegend: (value) => {
    set({ legend: value })
    get().refreshPreview()
    get().scheduleSave()
  },
  setCiteStatus: (value) => {
    set({ isCiteStatus: value })
    get().refreshPreview()
    get().scheduleSave()
  },
  setMacCodeBlock: (value) => {
    set({ isMacCodeBlock: value })
    get().refreshPreview()
    get().scheduleSave()
  },
  codeBlockThemeChanged: (value) => {
    set({ codeBlockTheme: value })
    get().refreshPreview()
    get().scheduleSave()
  },
  updateBackground: (patch) => {
    set({ background: { ...get().background, ...patch } })
    get().refreshPreview()
    get().scheduleSave()
  },
  updateReadmore: (value) => {
    set({ readmore: value })
    get().scheduleSave()
  },
  setAuthorIntro: (value) => {
    set({ authorIntro: value })
    get().refreshPreview()
    get().scheduleSave()
  },
  setAuthorIntroEnabled: (value) => {
    set({ authorIntroEnabled: value })
    get().refreshPreview()
    get().scheduleSave()
  },
  applyCuratedStyle: (preset) => {
    set({
      theme: preset.theme,
      primaryColor: preset.color,
      fontSize: preset.fontSize,
      fontFamily: preset.fontFamily,
      isUseIndent: preset.isUseIndent,
      legend: preset.legend,
    })
    get().refreshPreview()
    get().scheduleSave()
  },
  resetStyle: () => {
    const s = get()
    const tabs = s.cssConfig.tabs.map((tab) =>
      tab.name === s.cssConfig.active ? { ...tab, content: DEFAULT_CSS_CONTENT } : tab
    )
    set({
      primaryColor: defaultPrimaryColor,
      theme: defaultThemeKey,
      fontSize: fontSizeOptions[2].value,
      fontFamily: defaultFontFamily,
      isUseIndent: false,
      legend: defaultLegend,
      isCiteStatus: false,
      isMacCodeBlock: true,
      codeBlockTheme: codeBlockThemeOptions[2].value,
      background: defaultBackground(),
      cssConfig: { ...s.cssConfig, tabs },
    })
    get().setCssContent(DEFAULT_CSS_CONTENT)
    get().refreshPreview()
    get().scheduleSave()
  },

  // ---- 样式方案 ----
  ensureActiveFor: (presetId) => {
    const s = get()
    if (!presetId || presetId === s.activePresetId) return false
    if (!s.presets.some((p) => p.id === presetId)) return false
    set({ activePresetId: presetId, cssConfig: { ...s.cssConfig, active: presetId } })
    return true
  },
  selectPreset: (id) => {
    const s = get()
    const preset = s.presets.find((p) => p.id === id)
    if (!preset) return
    set({ activePresetId: id, cssConfig: { ...s.cssConfig, active: id } })
    get().refreshPreview()
    get().scheduleSave()
  },
  createPreset: async (name) => {
    const trimmed = name.trim()
    if (!trimmed) return ''
    const s = get()
    const seed = s.presets.find((p) => p.id === s.activePresetId)?.css || DEFAULT_CSS_CONTENT
    try {
      const created = await apiCreatePreset({ name: trimmed, css: seed, style: {} })
      const nextPresets = [...get().presets, created]
      const tabs = nextPresets.map((p) => ({ title: p.name, name: p.id, content: p.css }))
      set({
        presets: nextPresets,
        activePresetId: created.id,
        cssConfig: { active: created.id, tabs },
        presetOffline: false,
      })
      get().refreshPreview()
      get().scheduleSave()
      return created.id
    } catch {
      set({ presetOffline: true })
      return ''
    }
  },
  removePreset: async (id) => {
    const s = get()
    if (s.presets.length <= 1) {
      toast.warning('至少保留一个样式方案')
      return false
    }
    const preset = s.presets.find((p) => p.id === id)
    if (preset?.built_in) {
      toast.warning('内置方案不可删除')
      return false
    }
    try {
      await apiDeletePreset(id)
      const remaining = get().presets.filter((p) => p.id !== id)
      // 删除的是编辑器本地兜底方案时，也要从列表里移除
      let activeId = get().activePresetId
      if (!remaining.some((p) => p.id === activeId)) activeId = remaining[0]?.id || ''
      const tabs = remaining.map((p) => ({ title: p.name, name: p.id, content: p.css }))
      set({
        presets: remaining,
        activePresetId: activeId,
        cssConfig: { active: activeId, tabs },
        presetOffline: false,
      })
      get().refreshPreview()
      get().scheduleSave()
      return true
    } catch {
      set({ presetOffline: true })
      return false
    }
  },
  setCssContent: (content, skipPersist = false) => {
    const s = get()
    const tabs = s.cssConfig.tabs.map((tab) =>
      tab.name === s.cssConfig.active ? { ...tab, content } : tab
    )
    set({ cssConfig: { ...s.cssConfig, tabs } })
    get().refreshPreview()
    if (skipPersist) return
    if (s.presetOffline) {
      pendingPresetEdits = true
      return
    }
    if (presetTimer) clearTimeout(presetTimer)
    presetTimer = setTimeout(() => {
      void get().flushPresetEdits()
    }, 800)
  },
  flushPresetEdits: async () => {
    const s = get()
    let changed = false
    for (const tab of s.cssConfig.tabs) {
      const preset = get().presets.find((p) => p.id === tab.name)
      if (!preset || preset.css === tab.content) continue
      try {
        const updated = await apiUpdatePreset(preset.id, {
          ...preset,
          name: preset.name,
          css: tab.content,
        })
        set({
          presets: get().presets.map((p) => (p.id === preset.id ? { ...p, ...updated } : p)),
          presetOffline: false,
          presetSavedAt: nowLabel(),
        })
        changed = true
      } catch {
        set({ presetOffline: true })
        pendingPresetEdits = true
        return
      }
    }
    pendingPresetEdits = false
    if (changed) get().refreshPreview()
  },

  // ---- 插入 ----
  insertAtCursor: (text, mode = 'cursor') => {
    const editor = cm.getEditor()
    if (!editor) {
      const next = `${get().editorContent}\n${text}\n`
      set({ editorContent: next })
      get().refreshPreview()
      get().scheduleSave()
      return
    }
    if (mode === 'append') {
      editor.setValue(`${editor.getValue()}\n${text}\n`)
    } else {
      editor.replaceSelection(`\n${text}\n`, 'end')
    }
    editor.focus()
    set({ editorContent: editor.getValue() })
    get().refreshPreview()
    get().scheduleSave()
  },

  applyTemplate: (tpl, mode, useAccent = true) => {
    const s = get()
    if (useAccent) {
      s.colorChanged(tpl.accent)
    }
    const content = tpl.content.trim()
    const existing = (cm.getEditor()?.getValue() ?? s.editorContent ?? '').replace(/\s+$/, '')
    const next =
      mode === 'replace' || !existing ? `${content}\n` : `${existing}\n\n---\n\n${content}\n`
    const editor = cm.getEditor()
    if (editor) {
      editor.setValue(next)
      editor.focus()
      editor.setCursor(editor.lineCount(), 0)
    }
    set({ editorContent: next })
    get().refreshPreview()
    get().scheduleSave()
    toast.success(
      mode === 'replace' || !existing
        ? `已应用「${tpl.name}」模板`
        : `已把「${tpl.name}」插入到文末，记得替换占位内容`
    )
  },
}))

storeGetRef = useEditorStore.getState
export const useActiveCss = () => useEditorStore((s) => activeCssContent(s))
export { presetsLoaded }
