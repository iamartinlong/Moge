import type { InitializeConfig, RenderResult } from 'mermaid'
import { buildMermaidConfig, type MermaidThemeOptions } from './mermaidTheme'

type MermaidApi = (typeof import('mermaid'))['default']

let mermaidPromise: Promise<MermaidApi> | null = null
let initialized = false
let renderSeq = 0
const inFlightNodes = new WeakSet<HTMLElement>()
// Mermaid 内部会复用临时 DOM 与全局状态；文章预览、复制导出与组件 hover 预览可能同时触发渲染，
// 这里统一串行排队，避免并发渲染互相干扰。
let renderQueue: Promise<unknown> = Promise.resolve()

function enqueueRender<T>(task: () => Promise<T>): Promise<T> {
  const next = renderQueue.then(task, task)
  renderQueue = next.then(
    () => undefined,
    () => undefined
  )
  return next
}

async function loadMermaid(): Promise<MermaidApi> {
  if (!mermaidPromise) {
    mermaidPromise = import('mermaid')
      .then((mod) => mod.default)
      .catch((error) => {
        mermaidPromise = null
        throw error
      })
  }
  return mermaidPromise
}

async function ensureMermaid(): Promise<MermaidApi> {
  const mermaid = await loadMermaid()
  if (!initialized) {
    mermaid.initialize({
      startOnLoad: false,
      theme: 'base',
      securityLevel: 'strict',
      suppressErrorRendering: true,
    })
    initialized = true
  }
  return mermaid
}

function nextId() {
  renderSeq += 1
  return `moge-mermaid-${Date.now().toString(36)}-${renderSeq}`
}

function svgFromResult(result: RenderResult) {
  const wrapper = document.createElement('section')
  wrapper.className = 'mermaid-diagram'
  wrapper.setAttribute('data-mermaid-rendered', 'true')
  wrapper.setAttribute('data-mermaid-type', result.diagramType || 'mermaid')
  wrapper.style.cssText = 'margin: 1.1em 0; text-align: center; overflow-x: auto;'
  wrapper.innerHTML = result.svg
  const svg = wrapper.querySelector('svg')
  if (svg) {
    const current = svg.getAttribute('style') || ''
    const additions = [
      'display:block',
      'height:auto',
      'margin:0 auto',
      !/max-width\s*:/i.test(current) ? 'max-width:100%' : '',
    ].filter(Boolean)
    const joined = [current.replace(/;+\s*$/, ''), ...additions].filter(Boolean).join(';')
    svg.setAttribute('style', `${joined};`)
  }
  return wrapper
}

function errorMessageOf(error: unknown) {
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message?: unknown }).message || '未知错误')
  }
  return String(error || '未知错误')
}

function errorBlock(source: string, error: unknown) {
  const wrapper = document.createElement('section')
  wrapper.className = 'mermaid-error'
  wrapper.setAttribute('data-mermaid-error', 'true')
  wrapper.setAttribute('role', 'alert')
  wrapper.style.cssText =
    'margin:1em 0;padding:12px 14px;border:1px solid #fecaca;border-radius:8px;background:#fef2f2;color:#991b1b;font-size:13px;line-height:1.6;text-align:left;'

  const title = document.createElement('div')
  title.textContent = 'Mermaid 图表渲染失败'
  title.style.cssText = 'font-weight:600;margin-bottom:4px;'

  const detail = document.createElement('div')
  detail.textContent = errorMessageOf(error).slice(0, 600)
  detail.style.cssText = 'white-space:pre-wrap;word-break:break-word;color:#b91c1c;'

  const pre = document.createElement('pre')
  pre.style.cssText =
    'margin:10px 0 0;padding:10px;border-radius:6px;background:rgba(255,255,255,0.72);color:#7f1d1d;white-space:pre-wrap;word-break:break-word;font-size:12px;line-height:1.55;overflow-x:auto;text-align:left;'
  const code = document.createElement('code')
  code.textContent = source
  pre.appendChild(code)

  wrapper.append(title, detail, pre)
  return wrapper
}

export interface RenderMermaidInElementOptions {
  signal?: AbortSignal
  /** 是否在渲染失败时保留错误卡片（默认保留，复制/导出同样保留可读的失败提示）。 */
  showErrors?: boolean
}

/**
 * 把 root 中的 `pre.mermaid` 占位节点逐个替换为 Mermaid 渲染后的 SVG。
 * - 每次渲染都通过 per-call config 传入主题，避免并发/主题切换时串配置；
 * - 支持 AbortSignal，预览快速输入时可取消旧渲染结果写回；
 * - 单个图表语法错误不影响文章其他内容，显示错误卡片而不是抛异常；
 * - 复制/导出链路复用同一函数，保证预览与导出使用同一套主题和 SVG。
 */
export async function renderMermaidInElement(
  root: HTMLElement,
  theme: MermaidThemeOptions,
  options: RenderMermaidInElementOptions = {}
): Promise<number> {
  const nodes = Array.from(
    root.querySelectorAll<HTMLElement>('pre[data-mermaid-pending], pre.mermaid')
  ).filter(
    (node, index, list) =>
      list.indexOf(node) === index && !inFlightNodes.has(node) && node.parentNode !== null
  )
  if (!nodes.length) return 0

  let mermaid: MermaidApi
  try {
    mermaid = await ensureMermaid()
  } catch (error) {
    if (!options.signal?.aborted) {
      for (const node of nodes) {
        if (root.isConnected && !node.parentNode) continue
        const source = (node.textContent || '').trim()
        if (options.showErrors !== false) node.replaceWith(errorBlock(source, error))
      }
    }
    return 0
  }
  if (options.signal?.aborted) return 0

  let config: InitializeConfig
  try {
    config = buildMermaidConfig(theme)
  } catch (error) {
    for (const node of nodes) {
      if (root.isConnected && !node.parentNode) continue
      const source = (node.textContent || '').trim()
      if (options.showErrors !== false) node.replaceWith(errorBlock(source, error))
    }
    return 0
  }

  let rendered = 0
  for (const node of nodes) {
    if (options.signal?.aborted) break
    if (root.isConnected && !node.parentNode) continue
    const source = (node.textContent || '').trim()
    if (!source) continue
    inFlightNodes.add(node)
    node.setAttribute('data-mermaid-rendering', 'true')
    const id = nextId()
    try {
      const result = await enqueueRender(async () => {
        if (options.signal?.aborted) return null
        return mermaid.render(id, source, { config, placeholders: true })
      })
      if (!result) continue
      if (options.signal?.aborted) continue
      if (node.parentNode === null) continue
      node.replaceWith(svgFromResult(result))
      rendered += 1
    } catch (error) {
      if (options.signal?.aborted) continue
      if (node.parentNode === null) continue
      if (options.showErrors !== false) node.replaceWith(errorBlock(source, error))
    } finally {
      node.removeAttribute('data-mermaid-rendering')
      inFlightNodes.delete(node)
    }
  }
  return rendered
}

/** 供离线/测试或未来批量导出复用的入口：把 HTML 片段中的 Mermaid 全部渲染为 SVG。 */
export async function renderMermaidHtml(html: string, theme: MermaidThemeOptions): Promise<string> {
  const holder = document.createElement('div')
  holder.innerHTML = html
  await renderMermaidInElement(holder, theme)
  return holder.innerHTML
}
