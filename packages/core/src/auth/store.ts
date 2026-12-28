import { create } from 'zustand'
import type { ApiClient } from '../api/client'
import { tokenStore } from '../api/client'
import type { AuthStrategy, LoginCredentials, MenuNode, TenantOption, UserInfo } from './strategy'

export interface MyPlanInfo {
  name?: string
  plan_status?: string
}

export interface AuthState {
  token: string
  userInfo: UserInfo | null
  menus: MenuNode[]
  tenantOptions: TenantOption[]
  myPlan: MyPlanInfo | null
  loading: boolean
  init: (api: ApiClient, strategy: AuthStrategy) => Promise<void>
  login: (api: ApiClient, strategy: AuthStrategy, creds: LoginCredentials) => Promise<void>
  loadProfile: (api: ApiClient, strategy: AuthStrategy) => Promise<void>
  loadTenantOptions: (api: ApiClient, strategy: AuthStrategy) => Promise<void>
  switchTenant: (api: ApiClient, strategy: AuthStrategy, tenantId: string) => Promise<void>
  logout: (api: ApiClient, strategy: AuthStrategy) => Promise<void>
  hasPermission: (code?: string | null) => boolean
  /** 任一权限点命中即通过（isSuper 直接短路） */
  hasAnyPermission: (...codes: string[]) => boolean
  clearLocal: () => void
}

export const useAuthStore = create<AuthState>((set, get) => ({
  token: tokenStore.getAccess(),
  userInfo: null,
  menus: [],
  tenantOptions: [],
  myPlan: null,
  loading: false,

  init: async (api, strategy) => {
    if (!tokenStore.getAccess()) return
    await get().loadProfile(api, strategy)
    if (strategy.loadTenantOptions) {
      await get()
        .loadTenantOptions(api, strategy)
        .catch(() => {})
    }
  },

  login: async (api, strategy, creds) => {
    await strategy.login(api, creds)
    set({ token: tokenStore.getAccess() })
    await get().loadProfile(api, strategy)
    if (strategy.loadTenantOptions) {
      await get()
        .loadTenantOptions(api, strategy)
        .catch(() => {})
    }
  },

  loadTenantOptions: async (api, strategy) => {
    if (!strategy.loadTenantOptions) return
    const items = await strategy.loadTenantOptions(api).catch(() => [])
    set({ tenantOptions: items })
  },

  switchTenant: async (api, strategy, tenantId) => {
    if (!strategy.switchTenant) throw new Error('当前端不支持租户切换')
    await strategy.switchTenant(api, tenantId)
    set({ token: tokenStore.getAccess(), myPlan: null })
    await get().loadProfile(api, strategy)
    await get()
      .loadTenantOptions(api, strategy)
      .catch(() => {})
  },

  loadProfile: async (api, strategy) => {
    set({ loading: true })
    try {
      const { userInfo, menus } = await strategy.loadProfile(api)
      set({ userInfo, menus })
      // 门户端套餐标签：运营端无此概念，仅门户端请求
      if (strategy.name === 'portal') {
        api
          .get<MyPlanInfo>('api/v1/auth/plan')
          .then((plan) => set({ myPlan: plan }))
          .catch(() => set({ myPlan: null }))
      } else {
        set({ myPlan: null })
      }
    } catch (err) {
      tokenStore.clear()
      set({ token: '', userInfo: null, menus: [], tenantOptions: [], myPlan: null })
      throw err
    } finally {
      set({ loading: false })
    }
  },

  logout: async (api, strategy) => {
    await strategy.logout(api)
    set({ token: '', userInfo: null, menus: [], tenantOptions: [], myPlan: null })
  },

  hasPermission: (code) => {
    if (!code) return true
    const info = get().userInfo
    if (info?.isSuper) return true
    return Boolean(info?.permissions?.includes(code))
  },

  hasAnyPermission: (...codes) => {
    const info = get().userInfo
    if (info?.isSuper) return true
    return codes.some((code) => Boolean(info?.permissions?.includes(code)))
  },

  clearLocal: () => {
    tokenStore.clear()
    set({ token: '', userInfo: null, menus: [], tenantOptions: [], myPlan: null })
  },
}))
