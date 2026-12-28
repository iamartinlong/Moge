import { useEffect, useRef } from 'react'
import CodeMirror from 'codemirror'
import { cm } from '@/lib/cm'
import { useEditorStore } from '@/stores/editor'
import { useThemeStore } from '@/stores/theme'
import { formatDoc } from '@/utils/markdown'
import { altKey, ctrlKey, shiftKey } from '@/settings/markdown'

export function MarkdownEditor() {
  const hostRef = useRef<HTMLTextAreaElement | null>(null)
  const editorRef = useRef<CodeMirror.EditorFromTextArea | null>(null)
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

    return () => {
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
