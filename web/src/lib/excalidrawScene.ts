import { exportToBlob, restore, serializeAsJSON } from '@excalidraw/excalidraw'
import type { BinaryFiles } from '@excalidraw/excalidraw/types'
import '@excalidraw/excalidraw/index.css'
import { apiGetDrawing, apiSaveDrawingThumbnail, type DrawingScene } from '@/lib/api'

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

/**
 * 导入前校验并规范化不可信的 .excalidraw 文件。
 * 非空源文件若 restore 后没有任何可恢复元素，视为损坏文件直接拒绝，避免建出一条空白记录。
 */
export function normalizeExcalidrawScene(input: unknown): DrawingScene {
  if (!isPlainObject(input) || input.type !== 'excalidraw' || !Array.isArray(input.elements)) {
    throw new Error('不是合法的 .excalidraw 场景文件')
  }
  if (input.appState != null && !isPlainObject(input.appState)) {
    throw new Error('绘图场景的 appState 格式不正确')
  }
  if (input.files != null && !isPlainObject(input.files)) {
    throw new Error('绘图场景的 files 格式不正确')
  }

  let restored: ReturnType<typeof restore>
  try {
    restored = restore(
      {
        elements: input.elements as any,
        appState: (input.appState ?? {}) as any,
        files: (input.files ?? {}) as any,
      },
      null,
      null
    )
  } catch {
    throw new Error('绘图场景内容损坏，无法恢复')
  }
  if (input.elements.length > 0 && restored.elements.length === 0) {
    throw new Error('绘图场景中没有可恢复的元素')
  }

  const app = restored.appState as any
  const minimalAppState = {
    viewBackgroundColor: app.viewBackgroundColor,
    gridSize: app.gridSize,
    gridStep: app.gridStep,
    gridModeEnabled: app.gridModeEnabled,
  }
  try {
    return JSON.parse(
      serializeAsJSON(restored.elements, minimalAppState, restored.files, 'local')
    ) as DrawingScene
  } catch {
    throw new Error('绘图场景无法序列化')
  }
}

function restoreScene(input: unknown): ReturnType<typeof restore> {
  if (!isPlainObject(input) || !Array.isArray(input.elements)) {
    throw new Error('绘图场景无效')
  }
  return restore(
    {
      elements: input.elements as any,
      appState: (isPlainObject(input.appState) ? input.appState : {}) as any,
      files: (isPlainObject(input.files) ? input.files : {}) as any,
    },
    null,
    null
  )
}

/**
 * 备份恢复后没有缩略图的绘图由前端按需重建；渲染失败不影响场景数据。
 */
export async function regenerateDrawingThumbnails(
  ids: string[],
  accountId?: string
): Promise<{ generated: number; failed: number }> {
  let generated = 0
  let failed = 0
  for (const id of ids) {
    try {
      const detail = await apiGetDrawing(id, accountId)
      if (detail.has_thumbnail) continue
      const restored = restoreScene(detail.scene)
      const elements = restored.elements.filter((el) => !el.isDeleted) as any[]
      if (elements.length === 0) continue
      const app = restored.appState as any
      const blob = await exportToBlob({
        elements,
        appState: {
          ...restored.appState,
          exportBackground: true,
          exportWithDarkMode: false,
          viewBackgroundColor: app.viewBackgroundColor || '#ffffff',
        } as any,
        files: restored.files as BinaryFiles,
        mimeType: 'image/webp',
        quality: 0.82,
        exportPadding: 16,
        maxWidthOrHeight: 640,
      })
      await apiSaveDrawingThumbnail(id, blob, accountId)
      generated += 1
    } catch {
      failed += 1
    }
  }
  return { generated, failed }
}
