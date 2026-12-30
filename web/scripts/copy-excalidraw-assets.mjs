import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const source = resolve(webRoot, 'node_modules/@excalidraw/excalidraw/dist/prod/fonts')
const target = resolve(webRoot, 'public/excalidraw-assets/fonts')

if (!existsSync(source)) {
  console.error(`[excalidraw-assets] 未找到字体目录：${source}，请先安装依赖`)
  process.exit(1)
}

rmSync(target, { recursive: true, force: true })
mkdirSync(target, { recursive: true })
cpSync(source, target, { recursive: true })
console.log('[excalidraw-assets] 已复制 Excalidraw 字体到 public/excalidraw-assets/fonts')
