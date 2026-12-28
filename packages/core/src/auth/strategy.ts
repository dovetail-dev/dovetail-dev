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
  username: string
  name?: string
  roles?: string[]
  permissions: string[]
  dataScope?: string
}

export interface LoginCredentials {
  username: string
  password: string
  tenantCode?: string
}

interface TokenPair {
  access_token: string
  refresh_token?: string
}

/**
 * 认证策略契约：门户 OAuth 密码模式与运营独立登录的差异全部收口在这里。
 * 业务包只依赖 ApiClient 与 useAuthStore，不感知具体认证方式。
 */
export interface AuthStrategy {
  readonly name: 'portal' | 'ops'
  login(api: ApiClient, creds: LoginCredentials): Promise<void>
  refreshToken(api: ApiClient): Promise<string>
  loadProfile(api: ApiClient): Promise<{ userInfo: UserInfo; menus: MenuNode[] }>
  logout(api: ApiClient): Promise<void>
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
    return { userInfo, menus: normalizeMenus(menus) }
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
    const [userInfo, menus] = await Promise.all([
      api.get<UserInfo>('api/v1/auth/me'),
      api.get<unknown>('api/v1/auth/menus'),
    ])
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
