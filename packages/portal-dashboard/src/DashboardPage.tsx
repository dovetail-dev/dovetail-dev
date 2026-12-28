import { flattenMenus, useTessera } from '@dovetail-dev/core'
import { Card } from '@dovetail-dev/ui'
import { useMemo } from 'react'
import './dashboard.css'

/** 工作台概览：展示会话与菜单统计，验证「装包即装配」链路的最小业务页。 */
export function DashboardPage() {
  const { auth } = useTessera()

  const stats = useMemo(() => {
    const menus = flattenMenus(auth.menus)
    const groups = new Set<string>()
    const walk = (nodes: typeof auth.menus) => {
      for (const n of nodes) {
        if (n.type === 'directory') groups.add(n.name)
        if (n.children?.length) walk(n.children)
      }
    }
    walk(auth.menus)
    return {
      pages: menus.length,
      groups: groups.size,
      permissions: auth.userInfo?.permissions?.length || 0,
      roles: auth.userInfo?.roles || [],
    }
  }, [auth.menus, auth.userInfo])

  const user = auth.userInfo
  const cards = [
    { label: '可访问页面', value: stats.pages },
    { label: '菜单分组', value: stats.groups },
    { label: '权限点', value: stats.permissions },
    { label: '角色', value: stats.roles.join('、') || '—' },
  ]

  return (
    <div className="dt-pdash">
      <div className="dt-pdash-hero">
        <h2>你好，{user?.name || user?.username}</h2>
        <p>欢迎使用 Dovetail 工作台，当前租户：{user?.tenantName || user?.tenant_name || '—'}</p>
      </div>
      <div className="dt-pdash-cards">
        {cards.map((it) => (
          <Card key={it.label} className="dt-pdash-card">
            <div className="dt-pdash-card-value">{it.value}</div>
            <div className="dt-pdash-card-label">{it.label}</div>
          </Card>
        ))}
      </div>
    </div>
  )
}
