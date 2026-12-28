import { useDovetail } from '@dovetail-dev/core'
import { AlertBox, Empty, PagePanel, formatDateTime } from '@dovetail-dev/ui'
import { useEffect, useMemo, useState } from 'react'
import { errorMessage } from './common'
import type { MyPlan } from './types'
import './system.css'

const LIMIT_LABELS: Record<string, string> = {
  max_users: '用户数',
  max_roles: '角色数',
  max_departments: '部门数',
  max_positions: '岗位数',
}

const STATUS_TEXT: Record<string, string> = {
  active: '生效中',
  grace: '宽限期（只读）',
  expired: '已到期',
}

export function MyPlanPage() {
  const { api, notify } = useDovetail()
  const [plan, setPlan] = useState<MyPlan | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    setLoading(true)
    api
      .get<MyPlan>('api/v1/auth/plan')
      .then((data) => setPlan(data))
      .catch((err) => notify(errorMessage(err), 'error'))
      .finally(() => setLoading(false))
  }, [api, notify])

  const quotaRows = useMemo(() => {
    if (!plan) return []
    return Object.entries(plan.limits || {}).map(([key, limit]) => {
      const resource = key.replace(/^max_/, '')
      const used = plan.used?.[resource] ?? 0
      return {
        key,
        label: LIMIT_LABELS[key] || resource,
        used,
        limit,
        percent: limit ? Math.min(100, Math.round((used / limit) * 100)) : 0,
        unlimited: limit === 0,
      }
    })
  }, [plan])

  const status = plan?.plan_status || 'active'

  return (
    <PagePanel padded>
      <div className="dt-sys-plan">
        <section className="dt-sys-card">
          <div className="dt-sys-plan-head">
            <div>
              <div className="dt-sys-eyebrow">CURRENT SUBSCRIPTION</div>
              <h2>{plan?.name || '—'}</h2>
              <div className="dt-sys-plan-code dt-mono">{plan?.code || '-'}</div>
            </div>
            <div className={`dt-sys-plan-status ${status}`}>{STATUS_TEXT[status] || status}</div>
          </div>
          <div className="dt-sys-plan-meta">
            <div>
              <span className="dt-sys-meta-label">到期时间</span>
              <span className="dt-mono">{plan?.expires_at ? formatDateTime(plan.expires_at) : '不限期'}</span>
            </div>
            <div>
              <span className="dt-sys-meta-label">日志保留</span>
              <span className="dt-mono">{plan?.log_retention_days ?? 0} 天</span>
            </div>
          </div>
          {status === 'grace' && (
            <div className="dt-sys-plan-notice">
              <AlertBox
                type="warning"
                message="套餐已到期，当前处于只读宽限期。请联系运营管理员续费以恢复写操作。"
              />
            </div>
          )}
          {status === 'expired' && (
            <div className="dt-sys-plan-notice">
              <AlertBox type="error" message="套餐已过期，数据已保留。请联系运营管理员续费后重新登录。" />
            </div>
          )}
        </section>

        <section className="dt-sys-card">
          <h3>资源用量</h3>
          {loading && !plan ? (
            <Empty text="加载中…" />
          ) : quotaRows.length === 0 ? (
            <Empty text="暂无资源限制" />
          ) : (
            quotaRows.map((row) => (
              <div key={row.key} className="dt-sys-quota-row">
                <div className="dt-sys-quota-head">
                  <span>{row.label}</span>
                  <span className="dt-mono">
                    {row.used} {row.unlimited ? '/ 不限' : `/ ${row.limit}`}
                  </span>
                </div>
                <div className="dt-sys-bar">
                  <div
                    className={`dt-sys-bar-fill${!row.unlimited && row.percent >= 100 ? ' danger' : ''}`}
                    style={{ width: `${row.percent}%` }}
                  />
                </div>
              </div>
            ))
          )}
        </section>

        <section className="dt-sys-card">
          <h3>已开通功能</h3>
          {!plan?.features?.length ? (
            <div className="dt-sys-muted">当前套餐未包含可选功能</div>
          ) : (
            <div className="dt-sys-feature-grid">
              {plan.features.map((item) => (
                <div key={item.code} className="dt-sys-feature-card">
                  <div className="dt-sys-feature-name">{item.name}</div>
                  <div className="dt-mono dt-sys-muted">{item.code}</div>
                  <div className="dt-sys-muted">{item.category || '基础能力'}</div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </PagePanel>
  )
}

export default MyPlanPage
