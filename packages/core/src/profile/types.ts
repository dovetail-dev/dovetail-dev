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

/** 统一取后端错误文案，避免把 [object Object] 弹给用户。 */
export function errorMessage(err: unknown, fallback = '操作失败'): string {
  if (err instanceof Error && err.message.trim()) return err.message
  return fallback
}
