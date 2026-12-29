import { Spin } from 'antd'
import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'
import { ApiClient, tokenStore } from '../api/client'
import { useAuthStore } from '../auth/store'
import type { AuthStrategy } from '../auth/strategy'
import { useDovetail } from '../shell'
import { profileApi } from './api'
import { errorMessage } from './types'

/** 公开回调页：/social/callback?code=&state=，兼容钉钉 authCode。 */
export function SocialCallbackPage({ api, strategy }: { api: ApiClient; strategy: AuthStrategy }) {
  const { notify } = useDovetail()
  const navigate = useNavigate()
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    const params = new URLSearchParams(window.location.search)
    const code = params.get('code') || params.get('authCode') || ''
    const state = params.get('state') || ''
    // 立即抹掉 URL 中的授权码，避免落入日志或浏览器历史
    window.history.replaceState(null, '', window.location.pathname)

    const hadSession = Boolean(tokenStore.getAccess())
    const finish = (path: string, replace = true) => navigate(path, { replace })

    if (!code || !state) {
      notify('三方回调缺少授权码或 state', 'error')
      finish(hadSession ? '/profile' : '/login')
      return
    }

    profileApi
      .socialExchange(api, code, state)
      .then(async (data) => {
        if (data.bound) {
          notify(data.message || '绑定成功', 'success')
          finish('/profile')
          return
        }
        if (!data.access_token) {
          notify(data.message || '三方登录失败', 'error')
          finish('/login')
          return
        }
        tokenStore.set(data.access_token, data.refresh_token || undefined)
        const auth = useAuthStore.getState()
        await auth.loadProfile(api, strategy)
        await auth.loadTenantOptions(api, strategy).catch(() => {})
        notify(data.message || '登录成功', 'success')
        const first = auth.menus.find((m) => m.type === 'menu' && m.path)?.path || '/'
        finish(first)
      })
      .catch((err) => {
        notify(errorMessage(err, '三方授权处理失败'), 'error')
        // 绑定态失败不能清掉已登录令牌，回到个人中心即可
        finish(hadSession ? '/profile' : '/login')
      })
  }, [api, notify, navigate, strategy])

  return (
    <div className="dt-profile-callback">
      <Spin size="large" />
      <p>正在完成三方账号授权…</p>
    </div>
  )
}
