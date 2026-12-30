import type { DrawingScene } from '@/lib/api'

const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const SNAPSHOT_SIZES = [2000, 1400, 1000]

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

/**
 * 把绘图场景渲染为 PNG 快照。
 * 仅在用户选择绘图时动态加载 @excalidraw/excalidraw，避免编辑器首屏引入大 chunk。
 */
export async function renderDrawingSnapshot(scene: DrawingScene): Promise<Blob> {
  if (!scene || !Array.isArray(scene.elements)) {
    throw new Error('绘图场景无效')
  }
  const { exportToBlob, restore } = await import('@excalidraw/excalidraw')
  let restored: ReturnType<typeof restore>
  try {
    restored = restore(
      {
        elements: scene.elements as any,
        appState: (isPlainObject(scene.appState) ? scene.appState : {}) as any,
        files: (isPlainObject(scene.files) ? scene.files : {}) as any,
      },
      null,
      null
    )
  } catch {
    throw new Error('绘图场景内容损坏，无法恢复')
  }
  const elements = restored.elements.filter((el) => !el.isDeleted) as any[]
  if (elements.length === 0) {
    throw new Error('绘图是空画布，没有可插入的内容')
  }
  const app = restored.appState as any
  const appState = {
    ...restored.appState,
    exportBackground: true,
    exportWithDarkMode: false,
    viewBackgroundColor: app.viewBackgroundColor || '#ffffff',
  } as any

  let lastBlob: Blob | null = null
  for (const maxSize of SNAPSHOT_SIZES) {
    const blob = await exportToBlob({
      elements,
      appState,
      files: restored.files as any,
      mimeType: 'image/png',
      exportPadding: 16,
      maxWidthOrHeight: maxSize,
    })
    lastBlob = blob
    if (blob.size <= MAX_IMAGE_BYTES) return blob
  }
  if (lastBlob && lastBlob.size <= MAX_IMAGE_BYTES) return lastBlob
  throw new Error('导出的绘图图片超过 10MB，请缩小绘图范围后重试')
}
