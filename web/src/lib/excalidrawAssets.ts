// Excalidraw 会在每个字体的 FontFace 源列表末尾追加 esm.sh 兜底地址，
// 而 Chromium 会优先尝试最后一个源；生产 CSP 会拦截它并产生大量控制台报错。
// 字体已全部自托管，这里在构造 FontFace 时剔除该兜底源，保证只请求本站资源。
const EXCALIDRAW_FALLBACK = 'https://esm.sh/@excalidraw/'

export function installExcalidrawFontGuard() {
  if (typeof window === 'undefined' || !window.FontFace) return
  const w = window as typeof window & { __mogeExcalidrawFontGuard?: boolean }
  if (w.__mogeExcalidrawFontGuard) return
  w.__mogeExcalidrawFontGuard = true

  const NativeFontFace = window.FontFace
  window.FontFace = new Proxy(NativeFontFace, {
    construct(target, args, newTarget) {
      const [family, source, descriptors] = args as [string, string, FontFaceDescriptors?]
      let nextSource = source
      if (typeof source === 'string' && source.includes(EXCALIDRAW_FALLBACK)) {
        const kept = source
          .split(/,\s*(?=url\()/)
          .filter((part) => !part.includes(EXCALIDRAW_FALLBACK))
        if (kept.length > 0) nextSource = kept.join(', ')
      }
      return Reflect.construct(target, [family, nextSource, descriptors], newTarget)
    },
  }) as typeof FontFace
}
