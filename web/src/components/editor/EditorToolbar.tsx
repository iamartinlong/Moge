import {
  AlignCenter,
  Bold,
  Code,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Save,
  Sparkles,
  Strikethrough,
  Trash2,
  Undo2,
} from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { formatDoc } from '@/utils/markdown'
import { cm } from '@/lib/cm'
import { useEditorStore } from '@/stores/editor'
import {
  insertAtLineStart,
  insertLineBlock,
  redoEditor,
  undoEditor,
  wrapSelection,
} from '@/lib/editorCommands'

function ToolButton({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      className="size-7 rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground"
      title={label}
      aria-label={label}
      onClick={onClick}
    >
      {children}
    </Button>
  )
}

function Divider() {
  return <span className="mx-0.5 h-4 w-px bg-border" />
}

export function EditorToolbar() {
  const saveNow = useEditorStore((s) => s.saveNow)
  const saveState = useEditorStore((s) => s.saveState)
  const setEditorContent = useEditorStore((s) => s.setEditorContent)
  const saving = saveState === 'saving'
  const [clearOpen, setClearOpen] = useState(false)

  const handleClear = () => {
    const editor = cm.getEditor()
    if (editor) {
      const lastLine = editor.lastLine()
      // 用 replaceRange 而不是 setValue，保留 CodeMirror 撤销栈，误清空后还能 Ctrl+Z 撤回
      editor.replaceRange(
        '',
        { line: 0, ch: 0 },
        { line: lastLine, ch: editor.getLine(lastLine).length }
      )
      editor.focus()
      setEditorContent(editor.getValue())
    } else {
      setEditorContent('')
    }
    setClearOpen(false)
    toast.success('已清空编辑内容')
  }

  const handleFormat = () => {
    const editor = cm.getEditor()
    if (!editor) return
    formatDoc(editor.getValue())
      .then((doc) => {
        editor.setValue(doc)
        toast.success('已格式化 Markdown')
      })
      .catch(() => toast.error('格式化失败，请检查 Markdown 语法'))
  }

  return (
    <div className="flex h-10 shrink-0 items-center gap-0.5 overflow-x-auto border-b bg-card px-2">
      <ToolButton label="撤销" onClick={undoEditor}>
        <Undo2 className="!size-3.5" />
      </ToolButton>
      <ToolButton label="重做" onClick={redoEditor}>
        <Redo2 className="!size-3.5" />
      </ToolButton>
      <Divider />
      <ToolButton label="加粗 (Ctrl/⌘ + B)" onClick={() => wrapSelection('**')}>
        <Bold className="!size-3.5" />
      </ToolButton>
      <ToolButton label="斜体 (Ctrl/⌘ + I)" onClick={() => wrapSelection('*')}>
        <Italic className="!size-3.5" />
      </ToolButton>
      <ToolButton label="删除线 (Ctrl/⌘ + D)" onClick={() => wrapSelection('~~')}>
        <Strikethrough className="!size-3.5" />
      </ToolButton>
      <ToolButton label="行内代码 (Ctrl/⌘ + E)" onClick={() => wrapSelection('`')}>
        <Code className="!size-3.5" />
      </ToolButton>
      <ToolButton label="超链接 (Ctrl/⌘ + K)" onClick={() => wrapSelection('[', ']()')}>
        <Link2 className="!size-3.5" />
      </ToolButton>
      <Divider />
      <ToolButton label="二级标题" onClick={() => insertAtLineStart('## ')}>
        <Heading2 className="!size-3.5" />
      </ToolButton>
      <ToolButton label="无序列表" onClick={() => insertAtLineStart('- ')}>
        <List className="!size-3.5" />
      </ToolButton>
      <ToolButton label="有序列表" onClick={() => insertAtLineStart('1. ')}>
        <ListOrdered className="!size-3.5" />
      </ToolButton>
      <ToolButton label="引用" onClick={() => insertAtLineStart('> ')}>
        <Quote className="!size-3.5" />
      </ToolButton>
      <ToolButton
        label="描边居中 (Ctrl/⌘ + M)"
        onClick={() => wrapSelection('<center>', '</center>')}
      >
        <AlignCenter className="!size-3.5" />
      </ToolButton>
      <ToolButton label="分割线" onClick={() => insertLineBlock('---')}>
        <Minus className="!size-3.5" />
      </ToolButton>
      <Divider />
      <ToolButton label="格式化文档 (Alt + Shift + F)" onClick={handleFormat}>
        <Sparkles className="!size-3.5" />
      </ToolButton>
      <div className="flex-1" />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-7 gap-1.5 px-2 text-xs text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
        onClick={() => setClearOpen(true)}
        title="清空编辑内容"
      >
        <Trash2 className="!size-3.5" />
        清空
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-7 gap-1.5 px-2 text-xs text-muted-foreground"
        onClick={() => void saveNow()}
        disabled={saving}
        title="保存 (Ctrl/⌘ + S)"
      >
        <Save className="!size-3.5" />
        {saving ? '保存中…' : '保存'}
      </Button>
      <ConfirmDialog
        open={clearOpen}
        onOpenChange={setClearOpen}
        title="清空编辑内容"
        description="将清空当前 Markdown 正文，标题、元信息与样式不受影响。清空后会自动保存，确定继续？"
        confirmText="清空内容"
        destructive
        onConfirm={handleClear}
      />
    </div>
  )
}
