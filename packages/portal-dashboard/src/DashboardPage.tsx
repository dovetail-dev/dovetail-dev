import { useNavigate, useDovetail } from '@dovetail-dev/core'
import { AlertBox, PagePanel } from '@dovetail-dev/ui'
import { useMemo } from 'react'
import './dashboard.css'

/** 工作台概览（对齐旧版 portal-web/views/dashboard）：身份条 + 指标卡 + 管理入口。 */
export function DashboardPage() {
  const { auth } = useDovetail()
  const navigate = useNavigate()

  const pageCount = useMemo(() => {
    let count = 0
    const walk = (nodes: typeof auth.menus) => {
      for (const n of nodes) {
        if (n.type === 'menu') count += 1
        if (n.children?.length) walk(n.children)
      }
    }
    walk(auth.menus)
    return count
  }, [auth.menus])

  const user = auth.userInfo
  const roles = user?.roles || []
  const hasTenant = Boolean(user?.tenant_id || user?.tenantId || user?.tenant_name || user?.tenantName)
  const scope = user?.data_scope || user?.dataScope || '—'

  const metrics = [
    { label: '可访问页面', value: String(pageCount), note: '由后端菜单配置下发' },
    { label: '权限点', value: String(user?.permissions?.length ?? 0), note: '当前账号累计授权' },
    { label: '角色', value: String(roles.length), note: roles.join(' / ') || '未分配角色' },
    { label: '数据范围', value: scope, note: '角色数据权限上限' },
  ]

  const shortcuts = [
    {
      title: '用户管理',
      desc: '账号、角色绑定与启停用',
      path: '/system/user',
      permission: 'system:user:list',
    },
    {
      title: '角色管理',
      desc: '功能权限与数据范围配置',
      path: '/system/role',
      permission: 'system:role:list',
    },
    { title: '菜单管理', desc: '菜单层级与按钮权限点', path: '/system/menu', permission: 'system:menu:list' },
  ].filter((s) => auth.hasPermission(s.permission))

  return (
    <PagePanel>
      <div className="dt-dash-body">
        {!hasTenant && (
          <AlertBox
            type="warning"
            message="当前未选择租户，暂无任何权限"
            description="请点击右上角租户切换按钮选择租户；切换后重新加载菜单与权限。"
          />
        )}
        <div className="dt-identity-strip">
          <div>
            <span className="k">租户</span>
            <span className="v">{user?.tenant_name || user?.tenantName || '—'}</span>
          </div>
          <div>
            <span className="k">账号</span>
            <span className="v mono">{user?.username || '—'}</span>
          </div>
          <div>
            <span className="k">角色</span>
            <span className="v">{roles.join(' / ') || '—'}</span>
          </div>
          <div>
            <span className="k">数据范围</span>
            <span className="v mono">{scope}</span>
          </div>
          <div>
            <span className="k">权限点</span>
            <span className="v mono">{user?.permissions?.length || 0}</span>
          </div>
        </div>

        <div className="dt-metric-grid">
          {metrics.map((metric) => (
            <div key={metric.label} className="dt-stat-card">
              <div className="dt-stat-label">{metric.label}</div>
              <div className="dt-stat-value mono">{metric.value}</div>
              <div className="dt-metric-note">{metric.note}</div>
            </div>
          ))}
        </div>

        <h2 className="dt-dash-section-title">管理入口</h2>
        <div className="dt-shortcut-grid">
          {shortcuts.map((item) => (
            <button key={item.path} className="dt-shortcut" type="button" onClick={() => navigate(item.path)}>
              <span className="dt-shortcut-title">{item.title}</span>
              <span className="dt-shortcut-desc">{item.desc}</span>
              <span className="dt-shortcut-arrow mono">→</span>
            </button>
          ))}
        </div>
      </div>
    </PagePanel>
  )
}
