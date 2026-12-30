import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'
import 'codemirror/lib/codemirror.css'
import 'codemirror/theme/xq-light.css'
import 'codemirror/theme/darcula.css'
import 'codemirror/mode/markdown/markdown'
import 'codemirror/mode/css/css'
import 'codemirror/addon/selection/active-line'
import 'codemirror/addon/edit/closebrackets'
import 'codemirror/addon/edit/matchbrackets'
import 'codemirror/addon/display/placeholder'
import { installExcalidrawFontGuard } from './lib/excalidrawAssets'

// Excalidraw 默认从 CDN 拉字体，生产 CSP 会拦截；统一走随前端内嵌的静态目录。
window.EXCALIDRAW_ASSET_PATH = '/excalidraw-assets/'
installExcalidrawFontGuard()

createRoot(document.getElementById('root')!).render(<App />)
