import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const appVersion =
  process.env.MOGE_VERSION?.trim() ||
  readFileSync(resolve(import.meta.dirname, '../VERSION'), 'utf8').trim()

function appVersionPlugin(version: string): Plugin {
  const id = 'virtual:moge-version'
  const resolvedId = `\0${id}`
  return {
    name: 'moge-app-version',
    resolveId(source) {
      if (source === id) return resolvedId
    },
    load(source) {
      if (source === resolvedId) {
        return `export default ${JSON.stringify(version.replace(/^v/i, ''))}`
      }
    },
  }
}

export default defineConfig({
  plugins: [appVersionPlugin(appVersion), react(), tailwindcss()],
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, 'src'),
    },
  },
  server: {
    port: 5174,
    proxy: {
      '/api': {
        target: process.env.MOGE_API || 'http://127.0.0.1:8199',
        changeOrigin: true,
      },
      '/uploads': {
        target: process.env.MOGE_API || 'http://127.0.0.1:8199',
        changeOrigin: true,
      },
      '/avatars': {
        target: process.env.MOGE_API || 'http://127.0.0.1:8199',
        changeOrigin: true,
      },
      // 仅代理精确的 /mcp，不能连带匹配前端路由 /mcp-access
      '^/mcp$': {
        target: process.env.MOGE_API || 'http://127.0.0.1:8199',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 2500,
  },
})
