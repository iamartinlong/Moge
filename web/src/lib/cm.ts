import type CodeMirror from 'codemirror'

let mdEditor: CodeMirror.EditorFromTextArea | null = null
let cssEditor: CodeMirror.EditorFromTextArea | null = null

export const cm = {
  getEditor: () => mdEditor,
  setEditor: (editor: CodeMirror.EditorFromTextArea | null) => {
    mdEditor = editor
  },
  getCssEditor: () => cssEditor,
  setCssEditor: (editor: CodeMirror.EditorFromTextArea | null) => {
    cssEditor = editor
  },
}
