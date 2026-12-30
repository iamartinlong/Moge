import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const target = resolve(webRoot, 'public/llms.txt')
const checkOnly = process.argv.includes('--check')

const server = await createServer({
  root: webRoot,
  configFile: false,
  publicDir: false,
  logLevel: 'error',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null },
  resolve: {
    alias: { '@': resolve(webRoot, 'src') },
  },
  optimizeDeps: { noDiscovery: true },
})

try {
  const mod = await server.ssrLoadModule('/src/packages/llmsExport.ts')
  const content = mod.buildLlmsTxt()
  if (checkOnly) {
    const current = readFileSync(target, 'utf8').replace(/\r\n/g, '\n')
    if (current !== content) {
      console.error('llms.txt 与组件注册表不一致，请运行 pnpm -C web llms:generate')
      process.exitCode = 1
    } else {
      console.log('llms.txt 与组件注册表一致')
    }
  } else {
    writeFileSync(target, content, 'utf8')
    console.log(`已生成 ${target}`)
  }
} finally {
  await server.close()
}
