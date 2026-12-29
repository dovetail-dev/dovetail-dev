import { Avatar, Spin } from 'antd'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Badge, Button, Card, Empty } from '@dovetail-dev/ui'
import { useDovetail } from '../shell'
import { profileApi } from './api'
import { errorMessage, type SocialAccount, type SocialProviderItem } from './types'

/** 三方账号绑定：查看/解绑当前租户内的社交账号，并展示可绑定的平台入口。 */
export function SocialBindingsCard() {
  const { api, auth, notify, confirm } = useDovetail()
  const [accounts, setAccounts] = useState<SocialAccount[]>([])
  const [providers, setProviders] = useState<SocialProviderItem[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const tenantCode = useMemo(
    () => auth.tenantOptions.find((item) => item.is_current)?.tenant_code || '',
    [auth.tenantOptions],
  )

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const acc = await profileApi.listSocialAccounts(api)
      setAccounts(acc.items || [])
      if (tenantCode) {
        const prov = await profileApi.listSocialProviders(api, tenantCode)
        setProviders(prov.items || [])
      } else {
        setProviders([])
      }
    } catch (err) {
      notify(errorMessage(err, '加载三方绑定关系失败'), 'error')
    } finally {
      setLoading(false)
    }
  }, [api, notify, tenantCode])

  useEffect(() => {
    void load()
  }, [load])

  const boundProviders = useMemo(() => new Set(accounts.map((a) => a.provider)), [accounts])
  const bindable = useMemo(
    () => providers.filter((p) => !boundProviders.has(p.provider)),
    [providers, boundProviders],
  )

  async function unbind(row: SocialAccount) {
    const ok = await confirm({
      title: '解绑三方账号',
      message: `确定解绑「${row.provider_name}」账号「${row.nickname || row.provider}」吗？解绑后该平台将无法用于登录当前租户。`,
      danger: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      await profileApi.unbindSocialAccount(api, row.provider)
      notify('已解绑', 'success')
      await load()
    } catch (err) {
      notify(errorMessage(err, '解绑失败'), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function bind(item: SocialProviderItem) {
    setBusy(true)
    try {
      const { authorization_url } = await profileApi.socialBindAuthorize(api, item.provider)
      window.location.href = authorization_url.startsWith('http')
        ? authorization_url
        : `/api/v1${authorization_url}`
    } catch (err) {
      notify(errorMessage(err, '发起绑定失败'), 'error')
      setBusy(false)
    }
  }

  return (
    <Card title="三方账号绑定" className="dt-profile-card">
      <p className="dt-profile-hint">
        每个租户内同一平台仅可绑定一个三方账号；绑定或解绑只作用于当前租户，不影响其他租户的登录方式。
      </p>
      {!tenantCode ? (
        <Empty text="当前会话无租户上下文，请先切换租户再管理三方绑定" />
      ) : loading ? (
        <div className="dt-profile-loading">
          <Spin />
        </div>
      ) : (
        <div className="dt-profile-social">
          <div className="dt-profile-mfa-title">已绑定账号</div>
          {accounts.length === 0 ? (
            <div className="dt-profile-muted">暂未绑定任何三方账号</div>
          ) : (
            accounts.map((row) => (
              <div key={row.provider} className="dt-profile-social-row">
                <Avatar size={32} src={row.avatar || undefined}>
                  {(row.provider_name || row.provider).slice(0, 1)}
                </Avatar>
                <div className="dt-profile-social-info">
                  <div className="dt-profile-row-inline">
                    <strong>{row.provider_name}</strong>
                    <Badge type="success">已绑定</Badge>
                  </div>
                  <div className="dt-profile-muted">{row.nickname || '—'}</div>
                </div>
                <Button variant="danger" size="sm" disabled={busy} onClick={() => void unbind(row)}>
                  解绑
                </Button>
              </div>
            ))
          )}

          <div className="dt-profile-mfa-title">可绑定平台</div>
          {bindable.length === 0 ? (
            <div className="dt-profile-muted">当前租户未启用其他可绑定的三方平台</div>
          ) : (
            bindable.map((item) => (
              <div key={item.provider} className="dt-profile-social-row">
                <Avatar size={32}>{item.name.slice(0, 1)}</Avatar>
                <div className="dt-profile-social-info">
                  <strong>{item.name}</strong>
                  <div className="dt-profile-muted dt-profile-mono">{item.provider}</div>
                </div>
                <Button variant="primary" size="sm" disabled={busy} onClick={() => void bind(item)}>
                  绑定
                </Button>
              </div>
            ))
          )}
        </div>
      )}
    </Card>
  )
}
