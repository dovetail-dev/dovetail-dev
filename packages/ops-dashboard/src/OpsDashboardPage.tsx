import { useTessera } from '@dovetail-dev/core'
import { Card, Spinner } from '@dovetail-dev/ui'
import { useQuery } from '@tanstack/react-query'
import './dashboard.css'

interface PageEnvelope<T> {
  items: T[]
  page: number
  size: number
  total: number
}

/** 运营台概览：装配统计 + 真实平台数据（租户数 / 运营用户数）。 */
export function OpsDashboardPage() {
  const { auth, api } = useTessera()

  const tenants = useQuery({
    queryKey: ['ops-dash', 'tenants'],
    queryFn: () => api.get<PageEnvelope<unknown>>('api/v1/tenants', { page: 1, page_size: 1 }),
  })
  const users = useQuery({
    queryKey: ['ops-dash', 'users'],
    queryFn: () => api.get<PageEnvelope<unknown>>('api/v1/users', { page: 1, page_size: 1 }),
  })

  const stats = [
    { label: '租户总数', value: tenants.data?.total, loading: tenants.isLoading },
    { label: '运营用户', value: users.data?.total, loading: users.isLoading },
    { label: '权限点', value: auth.userInfo?.permissions?.length || 0, loading: false },
    { label: '角色', value: auth.userInfo?.roles?.join('、') || '—', loading: false },
  ]

  const user = auth.userInfo
  return (
    <div className="dt-odash">
      <div className="dt-odash-hero">
        <h2>你好，{user?.name || user?.username}</h2>
        <p>Dovetail 运营台 · 平台运行概览</p>
      </div>
      <div className="dt-odash-cards">
        {stats.map((it) => (
          <Card key={it.label} className="dt-odash-card">
            {it.loading ? (
              <Spinner />
            ) : (
              <div className="dt-odash-card-value">{it.value ?? '—'}</div>
            )}
            <div className="dt-odash-card-label">{it.label}</div>
          </Card>
        ))}
      </div>
    </div>
  )
}
