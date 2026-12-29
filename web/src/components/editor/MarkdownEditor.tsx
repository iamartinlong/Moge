import { useEffect, useRef } from 'react'
import CodeMirror from 'codemirror'
import { cm } from '@/lib/cm'
import { useEditorStore } from '@/stores/editor'
import { useThemeStore } from '@/stores/theme'
import { formatDoc } from '@/utils/markdown'
import { altKey, ctrlKey, shiftKey } from '@/settings/markdown'

export function MarkdownEditor({ onScroll }: { onScroll?: (ratio: number) => void } = {}) {
  const hostRef = useRef<HTMLTextAreaElement | null>(null)
  const editorRef = useRef<CodeMirror.EditorFromTextArea | null>(null)
  const onScrollRef = useRef(onScroll)
  onScrollRef.current = onScroll
  const theme = useThemeStore((s) => s.theme)

  useEffect(() => {
    if (!hostRef.current) return
    const initialTheme = useThemeStore.getState().theme === 'dark' ? 'darcula' : 'xq-light'
    const instance = CodeMirror.fromTextArea(hostRef.current, {
      mode: 'text/x-markdown',
      theme: initialTheme,
      lineNumbers: true,
      lineWrapping: true,
      styleActiveLine: true,
      autoCloseBrackets: true,
      tabSize: 2,
      placeholder: '开始写作，或从左侧插入排版组件…',
      extraKeys: {
        [`${shiftKey}-${altKey}-F`]: (editor: CodeMirror.Editor) => {
          formatDoc(editor.getValue()).then((doc) => editor.setValue(doc))
        },
        [`${ctrlKey}-B`]: (editor: CodeMirror.Editor) => {
          editor.replaceSelection(`**${editor.getSelection()}**`)
        },
        [`${ctrlKey}-I`]: (editor: CodeMirror.Editor) => {
          editor.replaceSelection(`*${editor.getSelection()}*`)
        },
        [`${ctrlKey}-D`]: (editor: CodeMirror.Editor) => {
          editor.replaceSelection(`~~${editor.getSelection()}~~`)
        },
        [`${ctrlKey}-K`]: (editor: CodeMirror.Editor) => {
          editor.replaceSelection(`[${editor.getSelection()}]()`)
        },
        [`${ctrlKey}-M`]: (editor: CodeMirror.Editor) => {
          editor.replaceSelection(`<center>${editor.getSelection()}</center>`)
        },
        [`${ctrlKey}-E`]: (editor: CodeMirror.Editor) => {
          editor.replaceSelection(`\`${editor.getSelection()}\``)
        },
        [`${ctrlKey}-S`]: () => {
          void useEditorStore.getState().saveNow()
        },
      },
    } as CodeMirror.EditorConfiguration)

    editorRef.current = instance
    cm.setEditor(instance)
    instance.setSize('100%', '100%')

    const initial = useEditorStore.getState().editorContent
    if (initial) instance.setValue(initial)

    instance.on('change', () => {
      useEditorStore.getState().setEditorContent(instance.getValue())
    })

    // 源码区滚动时把滚动进度同步给预览区，让右侧预览跟随滚动
    const scroller = instance.getScrollerElement()
    let scrollFrame = 0
    const handleScroll = () => {
      if (scrollFrame) return
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = 0
        const max = scroller.scrollHeight - scroller.clientHeight
        const ratio = max > 0 ? scroller.scrollTop / max : 0
        onScrollRef.current?.(Math.min(1, Math.max(0, ratio)))
      })
    }
    scroller.addEventListener('scroll', handleScroll, { passive: true })

    return () => {
      scroller.removeEventListener('scroll', handleScroll)
      if (scrollFrame) cancelAnimationFrame(scrollFrame)
      cm.setEditor(null)
      editorRef.current = null
      try {
        instance.toTextArea()
      } catch {
        /* ignore */
      }
    }
  }, [])

  useEffect(() => {
    editorRef.current?.setOption('theme', theme === 'dark' ? 'darcula' : 'xq-light')
  }, [theme])

  return <textarea ref={hostRef} className="hidden" aria-label="Markdown 正文" />
}
