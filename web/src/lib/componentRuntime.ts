import { renderMermaidInElement } from './mermaidRuntime'
import type { MermaidThemeOptions } from './mermaidTheme'

export type ComponentHydrateOptions = MermaidThemeOptions & {
  signal?: AbortSignal
  showErrors?: boolean
}

export type ComponentHydrator = {
  /** 与围栏占位节点 data-component 属性对应，如 mermaid */
  type: string
  hydrate: (root: HTMLElement, options: ComponentHydrateOptions) => Promise<number>
}

const hydrators = new Set<ComponentHydrator>()

export function registerComponentHydrator(hydrator: ComponentHydrator) {
  hydrators.add(hydrator)
}

registerComponentHydrator({
  type: 'mermaid',
  hydrate: (root, options) =>
    renderMermaidInElement(
      root,
      {
        theme: options.theme,
        primaryColor: options.primaryColor,
        fontFamily: options.fontFamily,
        fontSize: options.fontSize,
      },
      { signal: options.signal, showErrors: options.showErrors }
    ),
})

/**
 * 统一水合渲染器中输出的占位组件（当前为 Mermaid）。
 * 预览 effect 与复制/导出链路共用此入口；后续需要 DOM 后处理的组件在此注册 hydrator，
 * 不必在 Editor 与导出函数中逐个添加特例。
 */
export async function hydrateComponents(
  root: HTMLElement,
  options: ComponentHydrateOptions
): Promise<number> {
  let rendered = 0
  for (const hydrator of hydrators) {
    if (options.signal?.aborted) break
    rendered += await hydrator.hydrate(root, options)
  }
  return rendered
}
