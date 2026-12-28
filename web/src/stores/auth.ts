import { create } from 'zustand'
import {
  apiAuthLogin,
  apiAuthLogout,
  apiAuthMe,
  apiAuthSetup,
  apiAuthStatus,
  apiChangePassword,
  apiErrorText,
} from '@/lib/api'
import type { User } from '@/lib/api'
import { useAccountStore } from '@/stores/account'

interface AuthState {
  ready: boolean
  initialized: boolean | null
  username: string
  user: User | null
  bootError: string
  bootstrap: () => Promise<void>
  setup: (username: string, password: string) => Promise<void>
  login: (username: string, password: string) => Promise<void>
  logout: () => Promise<void>
  changePassword: (current: string, next: string) => Promise<void>
  handleUnauthorized: () => void
}

export const useAuthStore = create<AuthState>((set) => ({
  ready: false,
  initialized: null,
  username: '',
  user: null,
  bootError: '',

  bootstrap: async () => {
    try {
      const status = await apiAuthStatus()
      let user: User | null = null
      if (status.initialized) {
        try {
          user = (await apiAuthMe()).user
        } catch {
          user = null
        }
      }
      set({
        ready: true,
        initialized: status.initialized,
        username: status.username || '',
        user,
        bootError: '',
      })
    } catch (e) {
      set({
        ready: true,
        initialized: null,
        user: null,
        bootError: apiErrorText(e),
      })
    }
  },

  setup: async (username, password) => {
    const res = await apiAuthSetup(username, password)
    set({ initialized: true, username: res.user.username, user: res.user })
  },

  login: async (username, password) => {
    const res = await apiAuthLogin(username, password)
    set({ initialized: true, username: res.user.username, user: res.user })
  },

  logout: async () => {
    try {
      await apiAuthLogout()
    } catch {
      /* Cookie 可能已过期，直接清前端状态 */
    }
    useAccountStore.getState().reset()
    set({ user: null })
  },

  changePassword: async (current, next) => {
    const res = await apiChangePassword(current, next)
    set({ user: res.user })
  },

  handleUnauthorized: () => {
    useAccountStore.getState().reset()
    set({ user: null })
  },
}))
