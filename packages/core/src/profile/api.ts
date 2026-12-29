import type { ApiClient } from '../api/client'
import type { ChangePasswordBody, ProfileOut, ProfileUpdateBody } from './types'

/** 个人中心请求封装：所有端点均为门户端，不依赖菜单权限。 */
export const profileApi = {
  get: (api: ApiClient) => api.get<ProfileOut>('api/v1/auth/profile'),
  update: (api: ApiClient, body: ProfileUpdateBody) => api.put<ProfileOut>('api/v1/auth/profile', body),
  changePassword: (api: ApiClient, body: ChangePasswordBody) =>
    api.post<null>('api/v1/auth/change-password', body),
}
