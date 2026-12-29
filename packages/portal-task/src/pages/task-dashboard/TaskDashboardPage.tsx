import { useNavigate, useDovetail } from '@dovetail-dev/core'
import { Button, NumberInput, PagePanel, Spinner } from '@dovetail-dev/ui'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Seg } from '../../components/Seg'
import { errorMessage } from '../../utils/format'
import { findMenuPath, taskDetailPath } from '../../utils/menu-path'
import type { DashboardData, RiskItem } from '../../types'

const RISK_CATEGORY: Record<string, string> = {
  unassigned: '待指派',
  overdue: '逾期未完成',
  rejected: '被拒绝待重派',
  stale: '长期无进展',
}

function riskNote(item: RiskItem): string {
  if (item.category === 'rejected' && item.assigner_name) {
    return `待 ${item.assigner_name} 重新指派`
  }
  return RISK_CATEGORY[item.category] ?? item.category
}

/** 任务仪表盘（对齐旧版 task/dashboard）：指标卡钻取 + 进度趋势 + 风险预警 + 团队负载。 */
export function TaskDashboardPage() {
  const { api, auth, notify } = useDovetail()
  const navigate = useNavigate()
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(false)
  const [unit, setUnit] = useState<'week' | 'month'>('week')
  const [staleDays, setStaleDays] = useState(7)

  const load = useCallback(
    async (next?: { unit?: 'week' | 'month'; staleDays?: number }) => {
      setLoading(true)
      try {
        const result = await api.get<DashboardData>('api/v1/tasks/dashboard', {
          unit: next?.unit ?? unit,
          stale_days: next?.staleDays ?? staleDays,
        })
        setData(result)
      } catch (err) {
        notify(errorMessage(err), 'error')
      } finally {
        setLoading(false)
      }
    },
    [api, notify, staleDays, unit],
  )

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const metrics = useMemo<Array<{ label: string; value: string; query: Record<string, string> }>>(() => {
    const mine = data?.mine
    const list: Array<{ label: string; value: string; query: Record<string, string> }> = [
      {
        label: '我的待接纳',
        value: String(mine?.pending ?? 0),
        query: { view: 'assigned', status: 'pending' },
      },
      {
        label: '我的进行中',
        value: String(mine?.in_progress ?? 0),
        query: { view: 'assigned', status: 'in_progress' },
      },
      {
        label: '我指派的进行中',
        value: String(mine?.created_in_progress ?? 0),
        query: { view: 'created', status: 'in_progress' },
      },
      { label: '我的逾期', value: String(mine?.overdue ?? 0), query: { view: 'assigned', overdue: 'true' } },
    ]
    return list
  }, [data])

  const maxTrend = useMemo(() => {
    const rows = data?.trend ?? []
    return Math.max(1, ...rows.flatMap((r) => [r.created, r.completed, r.overdue]))
  }, [data])

  const drill = (query: Record<string, string>) => {
    const path = findMenuPath(auth.menus, 'task:list:view') || '/task/list'
    navigate(`${path}?${new URLSearchParams(query).toString()}`)
  }

  const openTask = (id: string) => {
    navigate(taskDetailPath(auth.menus, id))
  }

  const changeUnit = (next: 'week' | 'month') => {
    setUnit(next)
    void load({ unit: next })
  }

  const changeStaleDays = (value: number | null) => {
    const next = value ?? 1
    setStaleDays(next)
    void load({ staleDays: next })
  }

  return (
    <PagePanel
      toolbar={
        <div className="dt-task-toolbar-row">
          <Seg
            value={unit}
            options={[
              { label: '按周', value: 'week' },
              { label: '按月', value: 'month' },
            ]}
            onChange={changeUnit}
          />
          <span className="dt-task-filter-label">无进展阈值</span>
          <NumberInput value={staleDays} min={1} max={365} width={100} onChange={changeStaleDays} />
          <span className="dt-task-filter-label">天</span>
          <div className="dt-task-grow" />
          <Button onClick={() => void load()}>刷新</Button>
        </div>
      }
    >
      <div className="dt-task-dash-body">
        {loading && !data ? (
          <div className="dt-task-loading">
            <Spinner />
          </div>
        ) : (
          <>
            <div className="dt-task-metric-grid">
              {metrics.map((metric) => (
                <button
                  key={metric.label}
                  type="button"
                  className="dt-task-stat-card dt-task-metric-click"
                  onClick={() => drill(metric.query)}
                >
                  <span className="dt-task-stat-label">{metric.label}</span>
                  <span className="dt-task-stat-value dt-mono">{metric.value}</span>
                  <span className="dt-task-metric-note">点击查看任务列表</span>
                </button>
              ))}
            </div>

            <div className="dt-task-board-grid">
              <section className="dt-task-board-card">
                <div className="dt-task-board-title">
                  进度趋势
                  <span className="dt-task-trend-note">
                    口径：新增/完成按任务创建/完成时间统计，逾期按截止日期统计；子任务按自身状态计入，按
                    {unit === 'week' ? '自然周' : '自然月'}聚合
                  </span>
                </div>
                <div className="dt-task-trend">
                  <div className="dt-task-trend-grid">
                    <i />
                    <i />
                    <i />
                    <i />
                  </div>
                  <div className="dt-task-trend-yl">
                    <span>{maxTrend}</span>
                    <span>{Math.round(maxTrend / 2)}</span>
                    <span>0</span>
                  </div>
                  <div className="dt-task-trend-cols">
                    {(data?.trend ?? []).map((row) => (
                      <div
                        key={row.bucket}
                        className="dt-task-trend-col"
                        title={`${row.bucket} · 新增 ${row.created} / 完成 ${row.completed} / 逾期 ${row.overdue}`}
                      >
                        <u
                          className="a"
                          style={{ height: `${Math.max(2, (row.created / maxTrend) * 100)}%` }}
                        />
                        <u
                          className="b"
                          style={{ height: `${Math.max(2, (row.completed / maxTrend) * 100)}%` }}
                        />
                        <u
                          className="c"
                          style={{ height: `${Math.max(2, (row.overdue / maxTrend) * 100)}%` }}
                        />
                      </div>
                    ))}
                    {!data?.trend.length && (
                      <div className="dt-task-empty dt-task-trend-empty">暂无趋势数据</div>
                    )}
                  </div>
                  <div className="dt-task-trend-xl">
                    {(data?.trend ?? []).map((row) => (
                      <span key={row.bucket}>{row.bucket}</span>
                    ))}
                  </div>
                </div>
                <div className="dt-task-leg">
                  <span>
                    <i className="a" />
                    新增
                  </span>
                  <span>
                    <i className="b" />
                    完成
                  </span>
                  <span>
                    <i className="c" />
                    逾期
                  </span>
                </div>
              </section>

              <section className="dt-task-board-card">
                <div className="dt-task-board-title">风险预警</div>
                {(data?.risks.items ?? []).map((item) => (
                  <div key={item.id} className="dt-task-risk-row" onClick={() => openTask(item.id)}>
                    <span
                      className="dt-task-risk-dot"
                      style={{
                        background:
                          item.category === 'overdue'
                            ? 'var(--dovetail-danger)'
                            : item.category === 'rejected'
                              ? 'var(--dovetail-warning)'
                              : 'var(--dovetail-text-muted)',
                      }}
                    />
                    <span className="dt-task-risk-title">
                      {item.title}
                      {item.parent_task_id && <span className="dt-task-risk-sub">子任务</span>}
                    </span>
                    <span className="dt-task-risk-meta">{riskNote(item)}</span>
                  </div>
                ))}
                {!data?.risks.items.length && <div className="dt-task-empty">暂无风险任务</div>}
              </section>
            </div>

            <section className="dt-task-board-card dt-task-team-card">
              <div className="dt-task-board-title">团队负载</div>
              <table className="dt-task-simple-table">
                <thead>
                  <tr>
                    <th>成员</th>
                    <th className="num">任务数</th>
                    <th className="num">已完成</th>
                    <th className="pct">完成率</th>
                    <th className="num">逾期</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.team_load ?? []).map((row) => {
                    const pct = row.total ? Math.round((row.completed / row.total) * 100) : 0
                    return (
                      <tr key={row.user_id}>
                        <td>{row.user_name}</td>
                        <td className="num dt-mono">{row.total}</td>
                        <td className="num dt-mono">{row.completed}</td>
                        <td>
                          <div className="dt-task-progress">
                            <span
                              className={`bar${row.total > 0 && row.completed === row.total ? ' is-ok' : ''}`}
                            >
                              <i style={{ width: `${pct}%` }} />
                            </span>
                            <span className="pv">{pct}%</span>
                          </div>
                        </td>
                        <td className="num dt-mono dt-task-overdue">{row.overdue}</td>
                      </tr>
                    )
                  })}
                  {!data?.team_load.length && (
                    <tr>
                      <td colSpan={5} className="dt-task-empty">
                        暂无团队负载数据
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </section>
          </>
        )}
      </div>
    </PagePanel>
  )
}
