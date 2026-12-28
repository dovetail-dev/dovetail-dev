import type { ApiClient } from '../api/client'
import { tokenStore } from '../api/client'

export interface MenuNode {
  id: string
  name: string
  type: 'directory' | 'menu' | 'button'
  path?: string | null
  permission?: string | null
  icon?: string | null
  children?: MenuNode[]
}

export interface UserInfo {
  sub?: string
  userId?: string
  tenantId?: string
  tenantName?: string | null
  /** 后端 snake_case 兼容字段 */
  tenant_name?: string | null
  tenant_id?: string | null
  username: string
  name?: string
  real_name?: string
  roles?: string[]
  permissions: string[]
  dataScope?: string
  data_scope?: string
  is_super?: boolean
  isSuper?: boolean
}

export interface LoginCredentials {
  username: string
  password: string
  tenantCode?: string
  mfaCode?: string
}

export interface TenantOption {
  tenant_id: string
  tenant_name: string
  tenant_code: string
  is_current: boolean
}

interface TokenPair {
  access_token: string
  refresh_token?: string
}

/**
 * 认证策略契约：门户 OAuth 密码模式与运营独立登录的差异全部收口在这里。
 * 业务包只依赖 ApiClient 与 useAuthStore，不感知具体认证方式。
 * 租户切换为门户端专属能力，以可选方法承载，运营端不实现。
 */
export interface AuthStrategy {
  readonly name: 'portal' | 'ops'
  login(api: ApiClient, creds: LoginCredentials): Promise<void>
  refreshToken(api: ApiClient): Promise<string>
  loadProfile(api: ApiClient): Promise<{ userInfo: UserInfo; menus: MenuNode[] }>
  logout(api: ApiClient): Promise<void>
  loadTenantOptions?(api: ApiClient): Promise<TenantOption[]>
  switchTenant?(api: ApiClient, tenantId: string): Promise<void>
}

/** 后端菜单可能返回裸数组，也可能返回 { items: [...] } 包装，统一归一化为数组。 */
function normalizeMenus(raw: unknown): MenuNode[] {
  if (Array.isArray(raw)) return raw as MenuNode[]
  if (raw && typeof raw === 'object' && Array.isArray((raw as { items?: unknown }).items)) {
    return (raw as { items: MenuNode[] }).items
  }
  return []
}

/** 门户端：OAuth password grant + refresh_token grant。 */
export class PortalOAuthStrategy implements AuthStrategy {
  readonly name = 'portal' as const

  async login(api: ApiClient, creds: LoginCredentials): Promise<void> {
    const form: Record<string, string> = {
      grant_type: 'password',
      client_id: api.clientId,
      username: creds.username,
      password: creds.password,
    }
    if (creds.tenantCode) form.tenant_code = creds.tenantCode
    if (creds.mfaCode) form.mfa_code = creds.mfaCode
    const tokens = await api.form<TokenPair>('api/v1/oauth/token', form)
    tokenStore.set(tokens.access_token, tokens.refresh_token)
  }

  async refreshToken(api: ApiClient): Promise<string> {
    const refresh = tokenStore.getRefresh()
    if (!refresh) throw new Error('no refresh token')
    const tokens = await api.form<TokenPair>('api/v1/oauth/token', {
      grant_type: 'refresh_token',
      client_id: api.clientId,
      refresh_token: refresh,
    })
    tokenStore.set(tokens.access_token, tokens.refresh_token)
    return tokens.access_token
  }

  async loadProfile(api: ApiClient) {
    const [userInfo, menus] = await Promise.all([
      api.get<UserInfo>('api/v1/oauth/userinfo'),
      api.get<unknown>('api/v1/auth/menus'),
    ])
    const normalized: UserInfo = {
      ...userInfo,
      name: userInfo.name || userInfo.real_name || userInfo.username,
      tenantName: userInfo.tenantName ?? userInfo.tenant_name ?? null,
      dataScope: userInfo.dataScope ?? userInfo.data_scope,
    }
    return { userInfo: normalized, menus: normalizeMenus(menus) }
  }

  async logout(api: ApiClient): Promise<void> {
    try {
      await api.post('api/v1/auth/logout', {
        access_token: tokenStore.getAccess(),
        refresh_token: tokenStore.getRefresh(),
      })
    } finally {
      tokenStore.clear()
    }
  }

  async loadTenantOptions(api: ApiClient): Promise<TenantOption[]> {
    const result = await api.get<{ items: TenantOption[] }>('api/v1/auth/tenant-options')
    return result.items
  }

  /** 切换租户需后端重新签发令牌：旧 access/refresh 令牌会被吊销。 */
  async switchTenant(api: ApiClient, tenantId: string): Promise<void> {
    const tokens = await api.post<TokenPair>('api/v1/auth/switch-tenant', {
      tenant_id: tenantId,
      access_token: tokenStore.getAccess(),
      refresh_token: tokenStore.getRefresh(),
    })
    tokenStore.set(tokens.access_token, tokens.refresh_token)
  }
}

/** 运营端：独立登录 + /auth/refresh。 */
export class OpsAuthStrategy implements AuthStrategy {
  readonly name = 'ops' as const

  async login(api: ApiClient, creds: LoginCredentials): Promise<void> {
    const tokens = await api.post<TokenPair>('api/v1/auth/login', {
      username: creds.username,
      password: creds.password,
    })
    tokenStore.set(tokens.access_token, tokens.refresh_token)
  }

  async refreshToken(api: ApiClient): Promise<string> {
    const refresh = tokenStore.getRefresh()
    if (!refresh) throw new Error('no refresh token')
    const tokens = await api.post<TokenPair>('api/v1/auth/refresh', { refresh_token: refresh })
    tokenStore.set(tokens.access_token, tokens.refresh_token)
    return tokens.access_token
  }

  async loadProfile(api: ApiClient) {
    const [rawUser, menus] = await Promise.all([
      api.get<UserInfo & { is_super?: boolean; real_name?: string }>('api/v1/auth/me'),
      api.get<unknown>('api/v1/auth/menus'),
    ])
    const userInfo: UserInfo = {
      ...rawUser,
      name: rawUser.name || rawUser.real_name || rawUser.username,
      isSuper: rawUser.isSuper ?? rawUser.is_super ?? false,
    }
    return { userInfo, menus: normalizeMenus(menus) }
  }

  async logout(api: ApiClient): Promise<void> {
    try {
      await api.post('api/v1/auth/logout')
    } finally {
      tokenStore.clear()
    }
  }
}

export function createStrategy(target: 'portal' | 'ops'): AuthStrategy {
  return target === 'portal' ? new PortalOAuthStrategy() : new OpsAuthStrategy()
}
