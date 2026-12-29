import type { ApiClient } from '../api/client'
import type {
  ChangePasswordBody,
  MfaSetupOut,
  MfaStatusOut,
  OAuthGrant,
  ProfileOut,
  ProfileUpdateBody,
  SessionOut,
  SocialAccount,
  SocialExchangeOut,
  SocialProviderItem,
} from './types'

/** 个人中心请求封装：所有端点均为门户端，不依赖菜单权限。 */
export const profileApi = {
  get: (api: ApiClient) => api.get<ProfileOut>('api/v1/auth/profile'),
  update: (api: ApiClient, body: ProfileUpdateBody) => api.put<ProfileOut>('api/v1/auth/profile', body),
  changePassword: (api: ApiClient, body: ChangePasswordBody) =>
    api.post<null>('api/v1/auth/change-password', body),
  listSessions: (api: ApiClient) => api.get<SessionOut[]>('api/v1/auth/sessions'),
  revokeSession: (api: ApiClient, jti: string) =>
    api.post<{ revoked: number }>('api/v1/auth/sessions/revoke', { jti }),
  revokeOtherSessions: (api: ApiClient) =>
    api.post<{ revoked: number }>('api/v1/auth/sessions/revoke-others'),
  mfaStatus: (api: ApiClient) => api.get<MfaStatusOut>('api/v1/auth/mfa'),
  mfaSetup: (api: ApiClient) => api.post<MfaSetupOut>('api/v1/auth/mfa/setup'),
  mfaEnable: (api: ApiClient, code: string) => api.post<MfaStatusOut>('api/v1/auth/mfa/enable', { code }),
  mfaDisable: (api: ApiClient, code: string) => api.post<MfaStatusOut>('api/v1/auth/mfa/disable', { code }),
  listSocialAccounts: (api: ApiClient) => api.get<{ items: SocialAccount[] }>('api/v1/social/accounts'),
  unbindSocialAccount: (api: ApiClient, provider: string) =>
    api.delete<{ message: string }>(`api/v1/social/accounts/${encodeURIComponent(provider)}`),
  listSocialProviders: (api: ApiClient, tenantCode: string) =>
    api.get<{ items: SocialProviderItem[] }>('api/v1/social/providers', {
      tenant_code: tenantCode,
    }),
  socialBindAuthorize: (api: ApiClient, provider: string) =>
    api.get<{ authorization_url: string }>(`api/v1/social/bind/${encodeURIComponent(provider)}/authorize`),
  socialExchange: (api: ApiClient, code: string, state: string) =>
    api.post<SocialExchangeOut>('api/v1/social/exchange', { code, state }),
  listOAuthGrants: (api: ApiClient) => api.get<{ items: OAuthGrant[] }>('api/v1/oauth-grants'),
  removeOAuthGrant: (api: ApiClient, id: string) =>
    api.delete<{ id: string }>(`api/v1/oauth-grants/${encodeURIComponent(id)}`),
  revokeOAuthGrant: (api: ApiClient, id: string) =>
    api.post<{ id: string; revoked: number }>(`api/v1/oauth-grants/${encodeURIComponent(id)}/revoke`),
}
