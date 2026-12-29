import { useNavigate, useDovetail } from '@dovetail-dev/core'
import { PagePanel } from '@dovetail-dev/ui'
import { useMemo } from 'react'
import './dashboard.css'

/** 运营台概览（对齐旧版 ops-web/views/dashboard）：身份条 + 指标卡 + 管理入口。 */
export function OpsDashboardPage() {
  const { auth } = useDovetail()
  const navigate = useNavigate()
  const user = auth.userInfo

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

  const roles = user?.roles || []
  const isSuper = Boolean(user?.isSuper || user?.is_super)
  const metrics = [
    { label: '可访问页面', value: String(pageCount), note: '菜单配置下发' },
    { label: '权限点', value: String(user?.permissions?.length ?? 0), note: '当前账号授权' },
    { label: '角色', value: String(roles.length), note: '已分配角色' },
    { label: '管理视角', value: isSuper ? '全局' : '受限', note: isSuper ? '超级管理员' : '按角色授权' },
  ]

  const shortcuts = [
    { title: '租户管理', desc: '开通租户、变更套餐', path: '/tenant', perm: 'ops:tenant:list' },
    { title: '套餐管理', desc: '配额与功能配置', path: '/plan', perm: 'ops:plan:list' },
    { title: '功能管理', desc: '发布功能与菜单模板', path: '/feature', perm: 'ops:feature:list' },
    { title: '用户', desc: '运营端账号与角色', path: '/ops/user', perm: 'ops:user:list' },
    { title: '运营角色', desc: '角色与菜单授权', path: '/ops/role', perm: 'ops:role:list' },
    { title: '运营菜单', desc: '导航菜单维护', path: '/ops/menu', perm: 'ops:menu:list' },
    { title: '操作日志', desc: '写操作记录', path: '/ops/log', perm: 'ops:log:list' },
  ].filter((item) => auth.hasPermission(item.perm))

  return (
    <PagePanel
      toolbar={<span className="dt-odash-welcome mono">{user?.name || user?.username || '用户'}</span>}
    >
      <div className="dt-odash-body">
        <div className="dt-identity-strip">
          <div>
            <span className="k">账号</span>
            <span className="v mono">{user?.username || '—'}</span>
          </div>
          <div>
            <span className="k">角色</span>
            <span className="v">{roles.join(' / ') || '—'}</span>
          </div>
          <div>
            <span className="k">视角</span>
            <span className="v">{isSuper ? '全局' : '受限'}</span>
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
