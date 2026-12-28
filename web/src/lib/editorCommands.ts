import { useSyncExternalStore } from 'react'
import { cm } from './cm'

let version = 0
const listeners = new Set<() => void>()

export function notifyEditorChange() {
  version++
  listeners.forEach((fn) => fn())
}

export function subscribeEditorChange(fn: () => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function getEditorVersion() {
  return version
}

export function useEditorVersion() {
  return useSyncExternalStore(subscribeEditorChange, getEditorVersion, getEditorVersion)
}

export function wrapSelection(before: string, after = before) {
  const editor = cm.getEditor()
  if (!editor) return
  const selected = editor.getSelection()
  if (selected) editor.replaceSelection(`${before}${selected}${after}`)
  else editor.replaceSelection(`${before}${after}`)
  editor.focus()
}

export function insertAtLineStart(prefix: string) {
  const editor = cm.getEditor()
  if (!editor) return
  const from = editor.getCursor('from')
  const to = editor.getCursor('to')
  for (let line = from.line; line <= to.line; line++) {
    const text = editor.getLine(line)
    if (text.startsWith(prefix)) {
      editor.replaceRange('', { line, ch: 0 }, { line, ch: prefix.length })
    } else {
      editor.replaceRange(prefix, { line, ch: 0 })
    }
  }
  editor.focus()
}

export function insertLineBlock(text: string) {
  const editor = cm.getEditor()
  if (!editor) return
  const cursor = editor.getCursor()
  const line = editor.getLine(cursor.line)
  const before = line.slice(0, cursor.ch)
  const after = line.slice(cursor.ch)
  const prefix = before.length ? '\n' : ''
  const suffix = after.length ? '\n' : ''
  editor.replaceRange(`${prefix}${text}${suffix}`, cursor)
  editor.focus()
}

export function undoEditor() {
  const editor = cm.getEditor()
  editor?.undo()
  editor?.focus()
}

export function redoEditor() {
  const editor = cm.getEditor()
  editor?.redo()
  editor?.focus()
}
