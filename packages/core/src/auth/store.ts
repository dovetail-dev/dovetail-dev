import { create } from 'zustand'
import type { ApiClient } from '../api/client'
import { tokenStore } from '../api/client'
import type { AuthStrategy, LoginCredentials, MenuNode, UserInfo } from './strategy'

export interface AuthState {
  token: string
  userInfo: UserInfo | null
  menus: MenuNode[]
  loading: boolean
  init: (api: ApiClient, strategy: AuthStrategy) => Promise<void>
  login: (api: ApiClient, strategy: AuthStrategy, creds: LoginCredentials) => Promise<void>
  loadProfile: (api: ApiClient, strategy: AuthStrategy) => Promise<void>
  logout: (api: ApiClient, strategy: AuthStrategy) => Promise<void>
  hasPermission: (code?: string | null) => boolean
  clearLocal: () => void
}

export const useAuthStore = create<AuthState>((set, get) => ({
  token: tokenStore.getAccess(),
  userInfo: null,
  menus: [],
  loading: false,

  init: async (api, strategy) => {
    if (!tokenStore.getAccess()) return
    await get().loadProfile(api, strategy)
  },

  login: async (api, strategy, creds) => {
    await strategy.login(api, creds)
    set({ token: tokenStore.getAccess() })
    await get().loadProfile(api, strategy)
  },

  loadProfile: async (api, strategy) => {
    set({ loading: true })
    try {
      const { userInfo, menus } = await strategy.loadProfile(api)
      set({ userInfo, menus })
    } catch (err) {
      tokenStore.clear()
      set({ token: '', userInfo: null, menus: [] })
      throw err
    } finally {
      set({ loading: false })
    }
  },

  logout: async (api, strategy) => {
    await strategy.logout(api)
    set({ token: '', userInfo: null, menus: [] })
  },

  hasPermission: (code) => {
    if (!code) return true
    return Boolean(get().userInfo?.permissions?.includes(code))
  },

  clearLocal: () => {
    tokenStore.clear()
    set({ token: '', userInfo: null, menus: [] })
  },
}))
