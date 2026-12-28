import { create } from 'zustand'
import { toast } from 'sonner'
import {
  apiCreateAccount,
  apiDeleteAccount,
  apiErrorText,
  apiListAccounts,
  apiUpdateAccount,
  apiUploadAccountAvatar,
  setApiAccountId,
  type Account,
  type AccountInput,
} from '@/lib/api'

const ACTIVE_ACCOUNT_KEY = 'weditor-account-id'

function readStoredAccountId() {
  try {
    return localStorage.getItem(ACTIVE_ACCOUNT_KEY) || ''
  } catch {
    return ''
  }
}

interface AccountState {
  ready: boolean
  loading: boolean
  error: string
  accounts: Account[]
  activeAccountId: string
  activeAccount: Account | null
  ensureLoaded: () => Promise<void>
  reload: () => Promise<void>
  reset: () => void
  syncFromStorage: () => void
  switchAccount: (id: string) => void
  createAccount: (input: AccountInput, avatar?: File | null) => Promise<Account>
  updateAccount: (id: string, input: AccountInput, avatar?: File | null) => Promise<Account>
  removeAccount: (id: string) => Promise<void>
}

function applyAccounts(accounts: Account[], activeId: string) {
  const exists = accounts.some((a) => a.id === activeId)
  const nextId = exists ? activeId : accounts[0]?.id || ''
  setApiAccountId(nextId)
  try {
    if (nextId) localStorage.setItem(ACTIVE_ACCOUNT_KEY, nextId)
    else localStorage.removeItem(ACTIVE_ACCOUNT_KEY)
  } catch {
    /* ignore */
  }
  return {
    accounts,
    activeAccountId: nextId,
    activeAccount: accounts.find((a) => a.id === nextId) ?? null,
  }
}

export const useAccountStore = create<AccountState>((set, get) => ({
  ready: false,
  loading: false,
  error: '',
  accounts: [],
  activeAccountId: readStoredAccountId(),
  activeAccount: null,

  ensureLoaded: async () => {
    if (get().ready || get().loading) return
    await get().reload()
  },

  reload: async () => {
    set({ loading: true, error: '' })
    try {
      const accounts = await apiListAccounts()
      const stored = get().activeAccountId || readStoredAccountId()
      set({ ...applyAccounts(accounts, stored), ready: true })
    } catch (e) {
      set({ error: apiErrorText(e), ready: true })
    } finally {
      set({ loading: false })
    }
  },

  reset: () => {
    setApiAccountId('')
    try {
      localStorage.removeItem(ACTIVE_ACCOUNT_KEY)
    } catch {
      /* ignore */
    }
    set({
      ready: false,
      loading: false,
      error: '',
      accounts: [],
      activeAccountId: '',
      activeAccount: null,
    })
  },

  syncFromStorage: () => {
    const stored = readStoredAccountId()
    const { accounts, activeAccountId } = get()
    if (!stored || stored === activeAccountId) return
    if (!accounts.some((a) => a.id === stored)) return
    set(applyAccounts(accounts, stored))
  },

  switchAccount: (id) => {
    const { accounts } = get()
    if (!accounts.some((a) => a.id === id)) return
    set(applyAccounts(accounts, id))
  },

  createAccount: async (input, avatar) => {
    let created = await apiCreateAccount(input)
    if (avatar) {
      try {
        created = await apiUploadAccountAvatar(created.id, avatar)
      } catch (e) {
        // 公众号已创建成功，头像失败不回滚，提示后可在管理页重试
        toast.error(`公众号已创建，但头像上传失败：${apiErrorText(e)}`)
      }
    }
    const accounts = [...get().accounts, created]
    set({ ...applyAccounts(accounts, created.id), error: '' })
    return created
  },

  updateAccount: async (id, input, avatar) => {
    let updated = await apiUpdateAccount(id, input)
    if (avatar) {
      updated = await apiUploadAccountAvatar(id, avatar)
    }
    const accounts = get().accounts.map((a) => (a.id === id ? updated : a))
    set({ ...applyAccounts(accounts, get().activeAccountId), error: '' })
    return updated
  },

  removeAccount: async (id) => {
    await apiDeleteAccount(id)
    const accounts = get().accounts.filter((a) => a.id !== id)
    set(applyAccounts(accounts, get().activeAccountId))
  },
}))
