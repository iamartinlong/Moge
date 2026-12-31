import { useState } from 'react'
import { Check, Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Badge, Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { AccountAvatar } from '@/components/account/AccountAvatar'
import { AccountDialog } from '@/components/account/AccountDialog'
import { useAccountStore } from '@/stores/account'
import { apiErrorText, type Account } from '@/lib/api'
import { formatDateTime } from '@/lib/utils'

export function AccountsPage() {
  const accounts = useAccountStore((s) => s.accounts)
  const activeAccountId = useAccountStore((s) => s.activeAccountId)
  const reload = useAccountStore((s) => s.reload)
  const switchAccount = useAccountStore((s) => s.switchAccount)
  const removeAccount = useAccountStore((s) => s.removeAccount)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Account | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Account | null>(null)
  const [switching, setSwitching] = useState('')

  const openCreate = () => {
    setEditing(null)
    setDialogOpen(true)
  }

  const openEdit = (account: Account) => {
    setEditing(account)
    setDialogOpen(true)
  }

  const handleSwitch = (account: Account) => {
    if (account.id === activeAccountId) return
    setSwitching(account.id)
    switchAccount(account.id)
    setSwitching('')
    toast.success(`已切换到「${account.name}」`)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">公众号管理</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            按公众号隔离管理文章、回收站与图片库；样式方案、系统设置与 MCP 接入为全局共享。
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus /> 新建公众号
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {accounts.map((account) => {
          const active = account.id === activeAccountId
          return (
            <Card
              key={account.id}
              className={active ? 'relative border-primary/50 ring-1 ring-primary/25' : 'relative'}
            >
              <div className="flex items-start gap-3 p-5">
                <AccountAvatar account={account} className="size-12 rounded-xl text-base" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <div className="truncate font-semibold">{account.name}</div>
                    {active && (
                      <Badge className="shrink-0 gap-1" variant="secondary">
                        <Check className="size-3" /> 当前
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1 line-clamp-2 min-h-[1.25rem] text-xs leading-5 text-muted-foreground">
                    {account.description || '暂无简介'}
                  </p>
                  <div className="mt-3 flex items-center gap-3 text-xs text-muted-foreground">
                    <span>{account.article_count} 篇文章</span>
                    <span>·</span>
                    <span>创建于 {formatDateTime(account.created_at)}</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 border-t px-5 py-3">
                <Button
                  variant={active ? 'secondary' : 'outline'}
                  size="sm"
                  onClick={() => handleSwitch(account)}
                  disabled={active || switching === account.id}
                >
                  {switching === account.id && <Loader2 className="animate-spin" />}
                  {active ? '当前使用中' : '切换到此公众号'}
                </Button>
                <div className="flex-1" />
                <Button
                  variant="ghost"
                  size="icon-sm"
                  title="编辑"
                  onClick={() => openEdit(account)}
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  title={accounts.length <= 1 ? '至少保留一个公众号' : '删除（归档）'}
                  className="text-destructive hover:text-destructive"
                  disabled={accounts.length <= 1}
                  onClick={() => setDeleteTarget(account)}
                >
                  <Trash2 />
                </Button>
              </div>
            </Card>
          )
        })}
      </div>

      <div className="rounded-lg border bg-muted/20 px-4 py-3 text-xs leading-5 text-muted-foreground">
        删除公众号不会物理清除数据：文章、图片与回收站会归档到数据目录的 archived-accounts/ 下，原有
        MCP 令牌对该公众号的授权会自动移除。
      </div>

      <AccountDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        account={editing}
        onSaved={() => void reload()}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除公众号"
        description={`删除「${deleteTarget?.name || ''}」后，其文章、图片与回收站会归档保留并从当前列表移除，访问令牌对该公众号的授权也会被移除。确定删除？`}
        confirmText="删除并归档"
        destructive
        onConfirm={async () => {
          if (!deleteTarget) return
          try {
            await removeAccount(deleteTarget.id)
            toast.success(`已归档「${deleteTarget.name}」`)
            await reload()
          } catch (e) {
            toast.error(apiErrorText(e))
          }
        }}
      />
    </div>
  )
}
