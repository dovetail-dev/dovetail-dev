import type { ApiClient } from '../api/client'
import type {
  ChangePasswordBody,
  MfaSetupOut,
  MfaStatusOut,
  ProfileOut,
  ProfileUpdateBody,
  SessionOut,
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
}
