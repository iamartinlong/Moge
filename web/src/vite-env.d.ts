/// <reference types="vite/client" />

declare global {
  interface Window {
    MathJax: any
    mermaid?: any
    EXCALIDRAW_ASSET_PATH?: string
  }
}

export {}
