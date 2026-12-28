import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { resolve } from 'path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, 'src'),
    },
  },
  server: {
    port: 5174,
    proxy: {
      '/api': {
        target: process.env.WEDITOR_API || 'http://127.0.0.1:8199',
        changeOrigin: true,
      },
      '/uploads': {
        target: process.env.WEDITOR_API || 'http://127.0.0.1:8199',
        changeOrigin: true,
      },
      '/avatars': {
        target: process.env.WEDITOR_API || 'http://127.0.0.1:8199',
        changeOrigin: true,
      },
      // 仅代理精确的 /mcp，不能连带匹配前端路由 /mcp-access
      '^/mcp$': {
        target: process.env.WEDITOR_API || 'http://127.0.0.1:8199',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 2500,
  },
})
