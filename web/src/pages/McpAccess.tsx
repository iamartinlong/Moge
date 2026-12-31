import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  BookOpenText,
  Check,
  Copy,
  Download,
  KeyRound,
  Loader2,
  Plug,
  Plus,
  Sparkles,
  Trash2,
  TriangleAlert,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Checkbox, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/primitives'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { EditorComponentsDoc } from '@/components/editor/EditorComponentsDoc'
import {
  apiCreateMcpToken,
  apiDeleteMcpToken,
  apiErrorText,
  apiListMcpTokens,
  type McpToken,
} from '@/lib/api'
import { useAccountStore } from '@/stores/account'
import { copyText, formatDateTime } from '@/lib/utils'

const SCOPE_LABELS: Record<string, string> = {
  'article:write': '创建文章',
  'article:read': '读取文章',
  'image:read': '查询图片',
  'image:write': '上传图片/分组',
}

const SKILL_ID = 'moge-wechat-publisher'
const SKILL_PATH = `/skills/${SKILL_ID}/SKILL.md`

export function McpAccessPage() {
  const accounts = useAccountStore((s) => s.accounts)
  const activeAccountId = useAccountStore((s) => s.activeAccountId)
  const activeAccount = useAccountStore((s) => s.activeAccount)
  const [tokens, setTokens] = useState<McpToken[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [name, setName] = useState('')
  const [scopes, setScopes] = useState<string[]>(['article:write'])
  const [expires, setExpires] = useState('30')
  const [allAccounts, setAllAccounts] = useState(false)
  const [accountIds, setAccountIds] = useState<string[]>([])
  const [creating, setCreating] = useState(false)
  const [createdToken, setCreatedToken] = useState<{ token: string; item: McpToken } | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<McpToken | null>(null)
  const [skillContent, setSkillContent] = useState('')
  const [skillLoading, setSkillLoading] = useState(true)
  const [skillError, setSkillError] = useState('')

  const endpoint = `${window.location.origin}/mcp`
  const skillFileUrl = `${window.location.origin}${SKILL_PATH}`

  const loadSkill = useCallback(async () => {
    setSkillLoading(true)
    setSkillError('')
    try {
      const res = await fetch(SKILL_PATH, { credentials: 'same-origin' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setSkillContent(await res.text())
    } catch (e) {
      setSkillError(apiErrorText(e))
    } finally {
      setSkillLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadSkill()
  }, [loadSkill])

  const openCreate = () => {
    setName('')
    setScopes(['article:write'])
    setExpires('30')
    setAllAccounts(false)
    setAccountIds(activeAccountId ? [activeAccountId] : [])
    setCreateOpen(true)
  }

  const accountLabel = (tok: McpToken) => {
    const ids = tok.account_ids ?? []
    if (ids.length === 0 || ids.includes('*')) return '全部公众号'
    const names = ids.map((id) => accounts.find((a) => a.id === id)?.name || id)
    return names.join('、')
  }

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await apiListMcpTokens()
      setTokens(res.items ?? [])
    } catch (e) {
      setError(apiErrorText(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const configSnippet = useMemo(
    () =>
      JSON.stringify(
        {
          mcpServers: {
            moge: {
              url: endpoint,
              headers: {
                Authorization: `Bearer ${createdToken?.token || 'mg_pat_你的访问令牌'}`,
              },
            },
          },
        },
        null,
        2
      ),
    [endpoint, createdToken]
  )

  const createToken = async () => {
    if (!name.trim()) {
      toast.error('请填写令牌名称')
      return
    }
    if (scopes.length === 0) {
      toast.error('请至少选择一个权限范围')
      return
    }
    if (!allAccounts && accountIds.length === 0) {
      toast.error('请至少选择一个公众号，或勾选全部公众号')
      return
    }
    setCreating(true)
    try {
      const res = await apiCreateMcpToken({
        name: name.trim(),
        scopes,
        account_ids: allAccounts ? ['*'] : accountIds,
        expires_in_days: Number(expires),
      })
      setCreatedToken(res)
      setCreateOpen(false)
      setName('')
      setScopes(['article:write'])
      setExpires('30')
      setAllAccounts(false)
      setAccountIds([])
      await load()
    } catch (e) {
      toast.error(apiErrorText(e))
    } finally {
      setCreating(false)
    }
  }

  const copy = async (text: string, label = '已复制') => {
    try {
      await copyText(text)
      toast.success(label)
    } catch {
      toast.error('复制失败，请手动复制')
    }
  }

  const downloadSkill = () => {
    if (!skillContent) return
    const blob = new Blob([skillContent], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'SKILL.md'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">MCP 接入</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          管理 MCP 访问令牌、客户端接入配置与 Agent Skills，让 AI
          客户端安全地创建带配图的公众号文章。
        </p>
      </div>

      <Tabs defaultValue="tokens">
        <TabsList>
          <TabsTrigger value="tokens">
            <KeyRound className="mr-1.5 size-4" /> 访问令牌
          </TabsTrigger>
          <TabsTrigger value="mcp">
            <Plug className="mr-1.5 size-4" /> MCP 接入
          </TabsTrigger>
          <TabsTrigger value="skills">
            <Sparkles className="mr-1.5 size-4" /> Skills
          </TabsTrigger>
          <TabsTrigger value="components">
            <BookOpenText className="mr-1.5 size-4" /> 编辑器组件
          </TabsTrigger>
        </TabsList>

        <TabsContent value="tokens" className="space-y-4">
          {error && (
            <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
              <span>{error}</span>
              <Button variant="outline" size="sm" onClick={() => void load()}>
                重试
              </Button>
            </div>
          )}

          <div className="overflow-hidden rounded-xl border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
              <div>
                <div className="font-semibold">访问令牌</div>
                <div className="mt-0.5 text-xs text-muted-foreground">
                  令牌只在创建时显示一次完整内容；当前公众号：{activeAccount?.name || '未选择'}
                </div>
              </div>
              <Button onClick={openCreate}>
                <Plus /> 创建访问令牌
              </Button>
            </div>
            {loading ? (
              <div className="flex h-32 items-center justify-center text-muted-foreground">
                <Loader2 className="size-5 animate-spin" />
              </div>
            ) : tokens.length === 0 ? (
              <div className="flex flex-col items-center gap-3 py-12 text-sm text-muted-foreground">
                <KeyRound className="size-8 opacity-40" />
                还没有访问令牌
                <Button size="sm" onClick={openCreate}>
                  <Plus /> 创建访问令牌
                </Button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/30 text-left text-xs text-muted-foreground">
                    <tr className="border-b">
                      <th className="px-4 py-2.5 font-medium">名称</th>
                      <th className="px-4 py-2.5 font-medium">公众号</th>
                      <th className="px-4 py-2.5 font-medium">令牌前缀</th>
                      <th className="px-4 py-2.5 font-medium">权限</th>
                      <th className="px-4 py-2.5 font-medium">过期时间</th>
                      <th className="px-4 py-2.5 font-medium">最近使用</th>
                      <th className="px-4 py-2.5 text-right font-medium">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tokens.map((tok) => {
                      const expired =
                        !!tok.expires_at && new Date(tok.expires_at).getTime() < Date.now()
                      return (
                        <tr key={tok.id} className="border-b last:border-0">
                          <td className="px-4 py-3 font-medium">{tok.name}</td>
                          <td className="px-4 py-3 text-muted-foreground">{accountLabel(tok)}</td>
                          <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                            {tok.prefix}…
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-1">
                              {tok.scopes.map((scope) => (
                                <Badge key={scope} variant="secondary">
                                  {SCOPE_LABELS[scope] || scope}
                                </Badge>
                              ))}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {tok.expires_at ? (
                              <Badge variant={expired ? 'destructive' : 'outline'}>
                                {expired ? '已过期' : formatDateTime(tok.expires_at)}
                              </Badge>
                            ) : (
                              '永不过期'
                            )}
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {tok.last_used_at ? formatDateTime(tok.last_used_at) : '从未使用'}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-destructive hover:text-destructive"
                              onClick={() => setDeleteTarget(tok)}
                            >
                              <Trash2 /> 吊销
                            </Button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="mcp" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">MCP 服务地址</CardTitle>
                <CardDescription>
                  使用 Streamable HTTP，兼容 MCP 2026-07-28 及旧版客户端的无状态接口
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 font-mono text-xs">
                  <span className="min-w-0 flex-1 truncate">{endpoint}</span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => void copy(endpoint)}
                    title="复制地址"
                  >
                    <Copy />
                  </Button>
                </div>
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-sm font-medium">客户端配置示例</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void copy(configSnippet, '配置已复制')}
                    >
                      <Copy /> 复制配置
                    </Button>
                  </div>
                  <pre className="overflow-x-auto rounded-lg border bg-muted/40 p-3 font-mono text-xs leading-5">
                    {configSnippet}
                  </pre>
                </div>
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                  <span>
                    访问令牌拥有创建文章、上传图片等权限，等同于账号敏感凭据。请只在可信设备上配置；通过公网访问时务必配合
                    HTTPS 反向代理。
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">可用工具</CardTitle>
                <CardDescription>当前开放给 MCP 客户端调用的能力</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {[
                  {
                    name: 'list_accounts',
                    scope: 'article:read',
                    desc: '列出令牌可操作的公众号（ID、名称、简介），用于在工具中指定 account_id。',
                  },
                  {
                    name: 'create_article',
                    scope: 'article:write',
                    desc: '在指定公众号（account_id，缺省为默认公众号）创建文章（Markdown 正文），返回文章 ID、字数和排版链接。',
                  },
                  {
                    name: 'list_articles',
                    scope: 'article:read',
                    desc: '按关键词、状态分页查询指定公众号的文章列表，获取标题、作者、字数与更新时间。',
                  },
                  {
                    name: 'get_article',
                    scope: 'article:read',
                    desc: '按文章 ID 读取指定公众号文章的完整元信息与 Markdown 正文。',
                  },
                  {
                    name: 'list_presets',
                    scope: 'article:read',
                    desc: '列出可用样式方案，可在创建文章时指定 preset_id。',
                  },
                  {
                    name: 'list_images',
                    scope: 'image:read',
                    desc: '按名称/关键字搜索或按分组分页查询图片库，返回图片 URL 与可直接插入 Markdown 的图片语法。',
                  },
                  {
                    name: 'list_image_groups',
                    scope: 'image:read',
                    desc: '列出图片分组（ID、名称、图片数量），用于 list_images 或 upload_image 的 group_id。',
                  },
                  {
                    name: 'create_image_group',
                    scope: 'image:write',
                    desc: '创建图片分组（名称 1-24 字），令牌具有图片上传权限即可调用，用于上传配图时归类。',
                  },
                  {
                    name: 'upload_image',
                    scope: 'image:write',
                    desc: '上传图片（PNG/JPG/GIF/WEBP，≤10MB，base64）到图片库，返回 URL 与 Markdown 图片语法。',
                  },
                ].map((tool) => (
                  <div key={tool.name} className="rounded-lg border p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold">{tool.name}</span>
                      <code className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        {tool.scope}
                      </code>
                    </div>
                    <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{tool.desc}</p>
                  </div>
                ))}
                <p className="text-xs leading-5 text-muted-foreground">
                  AI
                  创建的文章会出现在对应公众号的「文章库」中，默认保存为草稿，可随时进入排版工作台继续修改。
                </p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="skills" className="space-y-4">
          <div className="grid gap-4 xl:grid-cols-[380px_1fr]">
            <Card>
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Sparkles className="size-5" />
                    </span>
                    <div>
                      <CardTitle className="text-base">墨格公众号文章创作</CardTitle>
                      <CardDescription className="mt-1 font-mono text-xs">
                        {SKILL_ID}
                      </CardDescription>
                    </div>
                  </div>
                  <Badge variant="secondary">内置</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <p className="text-xs leading-5 text-muted-foreground">
                  告诉 Agent 如何确认公众号、查询样式与图片库、上传配图，并通过 MCP
                  创建适合公众号排版的 Markdown 文章。
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {['文章创作', '图片库', 'MCP 工具', '草稿优先'].map((tag) => (
                    <Badge key={tag} variant="outline">
                      {tag}
                    </Badge>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    onClick={() => void copy(skillContent, 'Skill 内容已复制')}
                    disabled={!skillContent || skillLoading}
                  >
                    <Copy /> 复制 SKILL.md
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={downloadSkill}
                    disabled={!skillContent || skillLoading}
                  >
                    <Download /> 下载 SKILL.md
                  </Button>
                </div>
                <div className="space-y-2 rounded-lg border bg-muted/30 p-3 text-xs leading-5 text-muted-foreground">
                  <div className="font-medium text-foreground">使用方式</div>
                  <p>
                    将下载的 <code>SKILL.md</code> 放入 Agent 的 skills 目录（例如 Claude Code：
                    <code>.claude/skills/{SKILL_ID}/SKILL.md</code>），或添加到项目规则/自定义指令。
                  </p>
                  <p>也可以让 Agent 直接读取当前 Skill 地址：</p>
                  <div className="flex items-center gap-1.5 rounded-md border bg-background px-2 py-1.5 font-mono text-[11px]">
                    <span className="min-w-0 flex-1 truncate">{skillFileUrl}</span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => void copy(skillFileUrl)}
                      title="复制 Skill 地址"
                    >
                      <Copy />
                    </Button>
                  </div>
                  <p>
                    使用前请确认 MCP 客户端已配置「MCP 接入」中的服务地址与访问令牌，且令牌包含{' '}
                    <code>article:read</code>、<code>article:write</code>、<code>image:read</code>、
                    <code>image:write</code> 权限。
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle className="text-base">SKILL.md 预览</CardTitle>
                  <CardDescription>Agent 可直接读取的完整技能内容</CardDescription>
                </div>
                <Badge variant="outline" className="font-mono text-[10px]">
                  SKILL.md
                </Badge>
              </CardHeader>
              <CardContent className="min-w-0">
                {skillLoading ? (
                  <div className="flex h-40 items-center justify-center text-muted-foreground">
                    <Loader2 className="size-5 animate-spin" />
                  </div>
                ) : skillError ? (
                  <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
                    <span>加载 Skill 失败：{skillError}</span>
                    <Button variant="outline" size="sm" onClick={() => void loadSkill()}>
                      重试
                    </Button>
                  </div>
                ) : (
                  <pre className="max-h-[560px] w-full max-w-full overflow-auto whitespace-pre-wrap break-words rounded-lg border bg-muted/40 p-4 font-mono text-xs leading-5">
                    {skillContent}
                  </pre>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="components" className="space-y-4">
          <EditorComponentsDoc />
        </TabsContent>
      </Tabs>

      {/* 创建令牌 */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto">
          <DialogHeader>
            <DialogTitle>创建访问令牌</DialogTitle>
            <DialogDescription>为指定 MCP 客户端创建一个独立令牌，便于随时吊销。</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">令牌名称</label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：Claude Code / Cursor"
                maxLength={50}
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-sm font-medium">权限范围</label>
                <button
                  type="button"
                  className="text-xs text-primary underline-offset-2 hover:underline"
                  onClick={() =>
                    setScopes(['article:read', 'article:write', 'image:read', 'image:write'])
                  }
                >
                  文章 + 配图（全选）
                </button>
              </div>
              {[
                { scope: 'article:write', label: '创建文章' },
                { scope: 'article:read', label: '读取文章' },
                { scope: 'image:read', label: '查询图片' },
                { scope: 'image:write', label: '上传图片 / 创建分组' },
              ].map((item) => (
                <label key={item.scope} className="flex cursor-pointer items-center gap-2 text-sm">
                  <Checkbox
                    checked={scopes.includes(item.scope)}
                    onCheckedChange={(v) =>
                      setScopes((prev) =>
                        v === true
                          ? Array.from(new Set([...prev, item.scope]))
                          : prev.filter((s) => s !== item.scope)
                      )
                    }
                  />
                  {item.label} <span className="text-muted-foreground">{item.scope}</span>
                </label>
              ))}
              <p className="text-xs leading-5 text-muted-foreground">
                需要 AI 在创建文章时插入配图，请同时勾选图片库查询与上传权限。
              </p>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">可操作的公众号</label>
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <Checkbox
                  checked={allAccounts}
                  onCheckedChange={(v) => setAllAccounts(v === true)}
                />
                全部公众号 <span className="text-muted-foreground">（包括之后新建的）</span>
              </label>
              {!allAccounts && (
                <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-lg border bg-muted/20 p-2.5">
                  {accounts.map((acc) => (
                    <label key={acc.id} className="flex cursor-pointer items-center gap-2 text-sm">
                      <Checkbox
                        checked={accountIds.includes(acc.id)}
                        onCheckedChange={(v) =>
                          setAccountIds((prev) =>
                            v === true
                              ? Array.from(new Set([...prev, acc.id]))
                              : prev.filter((id) => id !== acc.id)
                          )
                        }
                      />
                      <span className="truncate">{acc.name}</span>
                      {acc.id === activeAccountId && (
                        <span className="text-xs text-muted-foreground">当前</span>
                      )}
                    </label>
                  ))}
                </div>
              )}
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">有效期</label>
              <Select value={expires} onValueChange={setExpires}>
                <SelectTrigger className="rounded-md">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="30">30 天</SelectItem>
                  <SelectItem value="90">90 天</SelectItem>
                  <SelectItem value="365">1 年</SelectItem>
                  <SelectItem value="0">永不过期</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={creating}>
              取消
            </Button>
            <Button onClick={() => void createToken()} disabled={creating}>
              {creating ? <Loader2 className="animate-spin" /> : <KeyRound />}
              创建令牌
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 新令牌只显示一次 */}
      <Dialog open={!!createdToken} onOpenChange={(open) => !open && setCreatedToken(null)}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-x-hidden overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Check className="size-5 text-emerald-600" /> 令牌已创建
            </DialogTitle>
            <DialogDescription>
              请立即复制并妥善保存。关闭此窗口后将无法再次查看完整令牌。
            </DialogDescription>
          </DialogHeader>
          <div className="flex min-w-0 items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2.5 font-mono text-xs">
            <span className="min-w-0 flex-1 break-all">{createdToken?.token}</span>
            <Button
              variant="outline"
              size="sm"
              className="shrink-0"
              onClick={() => createdToken && void copy(createdToken.token, '令牌已复制')}
            >
              <Copy /> 复制
            </Button>
          </div>
          <div className="min-w-0">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-sm font-medium">客户端配置</span>
              <Button
                variant="ghost"
                size="sm"
                className="shrink-0"
                onClick={() => void copy(configSnippet, '配置已复制')}
              >
                <Copy /> 复制配置
              </Button>
            </div>
            <pre className="w-full max-w-full min-w-0 overflow-x-auto whitespace-pre-wrap break-all rounded-lg border bg-muted/40 p-3 font-mono text-xs leading-5">
              {configSnippet}
            </pre>
          </div>
          <DialogFooter>
            <Button onClick={() => setCreatedToken(null)}>我已保存</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="吊销访问令牌"
        description={`吊销「${deleteTarget?.name}」后，使用该令牌的 MCP 客户端会立刻失效。确定吊销？`}
        confirmText="吊销"
        destructive
        onConfirm={async () => {
          if (!deleteTarget) return
          try {
            await apiDeleteMcpToken(deleteTarget.id)
            toast.success('访问令牌已吊销')
            await load()
          } catch (e) {
            toast.error(apiErrorText(e))
          }
        }}
      />
    </div>
  )
}
