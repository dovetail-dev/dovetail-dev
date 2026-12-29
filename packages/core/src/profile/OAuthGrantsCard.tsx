import { Avatar, Spin } from 'antd'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Badge, Button, Card, Empty } from '@dovetail-dev/ui'
import { formatDateTime } from '@dovetail-dev/ui'
import { useDovetail } from '../shell'
import { profileApi } from './api'
import { errorMessage, type OAuthGrant } from './types'

/** 已授权应用：管理「记住授权」的第三方 OAuth 客户端，支持移除记忆与取消授权。 */
export function OAuthGrantsCard() {
  const { api, auth, notify, confirm } = useDovetail()
  const [grants, setGrants] = useState<OAuthGrant[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const hasTenant = useMemo(
    () => Boolean(auth.userInfo?.tenant_id || auth.userInfo?.tenantId),
    [auth.userInfo],
  )

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await profileApi.listOAuthGrants(api)
      setGrants(data.items || [])
    } catch (err) {
      notify(errorMessage(err, '加载已授权应用失败'), 'error')
    } finally {
      setLoading(false)
    }
  }, [api, notify])

  useEffect(() => {
    if (hasTenant) void load()
    else setLoading(false)
  }, [hasTenant, load])

  async function remove(row: OAuthGrant) {
    const ok = await confirm({
      title: '移除记忆授权',
      message: `移除「${row.clientName}」的记住授权后，下次访问需要重新确认；已签发的令牌仍然有效。`,
    })
    if (!ok) return
    setBusy(true)
    try {
      await profileApi.removeOAuthGrant(api, row.id)
      notify('已移除记忆授权', 'success')
      await load()
    } catch (err) {
      notify(errorMessage(err, '移除记忆授权失败'), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function revoke(row: OAuthGrant) {
    const ok = await confirm({
      title: '取消应用授权',
      message: `取消「${row.clientName}」授权会移除记忆并立即吊销该客户端已签发的会话与刷新令牌，确定继续吗？`,
      danger: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      const res = await profileApi.revokeOAuthGrant(api, row.id)
      notify(`已取消授权，吊销 ${res.revoked} 个令牌`, 'success')
      await load()
    } catch (err) {
      notify(errorMessage(err, '取消授权失败'), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card title="已授权应用" className="dt-profile-card dt-profile-card-wide">
      <p className="dt-profile-hint">
        这里列出当前租户下已选择「记住授权」的第三方应用。「移除记忆」仅要求下次重新同意；「取消授权」会立即吊销该应用已签发的令牌。
      </p>
      {!hasTenant ? (
        <Empty text="当前会话无租户上下文，请先切换租户" />
      ) : loading ? (
        <div className="dt-profile-loading">
          <Spin />
        </div>
      ) : grants.length === 0 ? (
        <Empty text="暂无已记住授权的第三方应用" />
      ) : (
        <div className="dt-profile-social">
          {grants.map((row) => (
            <div key={row.id} className="dt-profile-social-row">
              <Avatar size={36} src={row.logoUrl || undefined}>
                {(row.clientName || row.clientId).slice(0, 1)}
              </Avatar>
              <div className="dt-profile-social-info">
                <div className="dt-profile-row-inline">
                  <strong>{row.clientName}</strong>
                  <Badge type="info">已记住授权</Badge>
                </div>
                <div className="dt-profile-muted">{row.description || row.clientId}</div>
                <div className="dt-profile-row-inline">
                  {(row.scopes || '')
                    .split(/\s+/)
                    .filter(Boolean)
                    .map((scope) => (
                      <span key={scope} className="dt-profile-scope dt-profile-mono">
                        {scope}
                      </span>
                    ))}
                  <span className="dt-profile-muted">更新于 {formatDateTime(row.updatedAt)}</span>
                </div>
              </div>
              <div className="dt-profile-actions">
                <Button size="sm" disabled={busy} onClick={() => void remove(row)}>
                  移除记忆
                </Button>
                <Button variant="danger" size="sm" disabled={busy} onClick={() => void revoke(row)}>
                  取消授权
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}
