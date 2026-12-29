import { EditorComponentsDoc } from '@/components/editor/EditorComponentsDoc'

export function EditorComponentsPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">编辑器组件 llms.txt</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          供 AI Agent 读取的编辑器组件规范：包含 49 个组件的 Key、语法与示例，帮助 Agent 通过 MCP 创建带自定义组件排版的文章。
        </p>
      </div>
      <EditorComponentsDoc />
    </div>
  )
}
