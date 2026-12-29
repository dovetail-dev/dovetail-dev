/** 个人中心接口契约：与 rust-backends/portal-api 对应端点逐字段对齐。 */

export interface ProfileOut {
  id: string
  username: string
  real_name: string
  phone: string | null
  email: string | null
  last_login_at: string | null
}

export interface ProfileUpdateBody {
  real_name: string
  phone?: string | null
  email?: string | null
}

export interface ChangePasswordBody {
  old_password: string
  new_password: string
}

export interface OAuthGrant {
  id: string
  clientId: string
  clientName: string
  description: string
  logoUrl: string
  scopes: string
  createdAt: string
  updatedAt: string
}

export interface SocialAccount {
  provider: string
  provider_name: string
  nickname: string | null
  avatar: string | null
  bound: boolean
}

export interface SocialProviderItem {
  provider: string
  name: string
  authorize_url: string
}

export interface SocialExchangeOut {
  bound: boolean
  provider: string
  access_token: string | null
  refresh_token: string | null
  expires_in: number | null
  token_type: string
  message: string
}

export interface MfaStatusOut {
  enabled: boolean
}

export interface MfaSetupOut {
  enabled: boolean
  secret: string
  otpauth_uri: string
}

export interface SessionOut {
  jti: string
  tenant_id: string
  client_id: string
  ip: string | null
  user_agent: string | null
  created_at: string
  last_used_at: string
  expires_at: string
  is_current: boolean
  status: 'active' | 'revoked' | 'expired'
}

/** 统一取后端错误文案，避免把 [object Object] 弹给用户。 */
export function errorMessage(err: unknown, fallback = '操作失败'): string {
  if (err instanceof Error && err.message.trim()) return err.message
  return fallback
}
