import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router'
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query'
import { App as AntdApp, Avatar, Descriptions, Drawer, Form, Input, Layout, Menu, Result, Spin, Tabs, Tag, type MenuProps } from 'antd'
import { DovetailProvider, Dropdown, Button, type MenuItem } from '@dovetail-dev/ui'
import { ApiClient, tokenStore } from './api/client'
import { useAuthStore } from './auth/store'
import { createStrategy, type LoginCredentials, type MenuNode } from './auth/strategy'
import type { TesseraConfirmOptions, TesseraContext, TesseraOptions, TesseraPackage } from './contracts'
import { packages as discoveredPackages } from 'virtual:dovetail-packages'
import './shell.css'

const { Sider, Header, Content } = Layout

function flattenMenus(nodes: MenuNode[]): Array<{ path: string; permission?: string | null; title: string }> {
  const out: Array<{ path: string; permission?: string | null; title: string }> = []
  const walk = (list: MenuNode[]) => {
    for (const n of list) {
      if (n.type === 'menu' && n.path) out.push({ path: n.path, permission: n.permission, title: n.name })
      if (n.children?.length) walk(n.children)
    }
  }
  walk(nodes)
  return out
}

function collectViews(pkgs: TesseraPackage[], target: TesseraOptions['target'], exclude: string[] = []) {
  const views = new Map<string, ComponentType>()
  for (const pkg of pkgs) {
    if (exclude.includes(pkg.id) || exclude.includes(pkg.name) || !pkg.targets.includes(target)) continue
    Object.entries(pkg.views || {}).forEach(([permission, component]) => views.set(permission, component))
  }
  return views
}

const TesseraRuntimeContext = createContext<TesseraContext | null>(null)

export function useTessera(): TesseraContext {
  const ctx = useContext(TesseraRuntimeContext)
  if (!ctx) throw new Error('useTessera must be used within DovetailApp')
  // auth 从 zustand store 订阅，保证 profile/menus 加载完成后业务组件重渲染
  const auth = useAuthStore()
  return { ...ctx, auth }
}

/* ---------------------------------- 登录页 ---------------------------------- */

const DEMO_ACCOUNTS: Record<string, Array<{ label: string; username: string; password: string; tenantCode: string }>> = {
  portal: [
    { label: '租户管理员', username: 'admin', password: 'Admin@123', tenantCode: 'demo' },
    { label: '租户二管理员', username: 'admin2', password: 'Admin@123', tenantCode: 'demo2' },
    { label: '普通成员', username: 'member01', password: 'Member@123', tenantCode: 'demo' },
  ],
  ops: [{ label: '运营管理员', username: 'ops_admin', password: 'Admin@123', tenantCode: '' }],
}

interface LoginFormValues { tenantCode?: string; username: string; password: string }

function DefaultLoginPage({ onLogin, target, defaultTenantCode }: {
  onLogin: (creds: LoginCredentials) => Promise<void>
  target: TesseraOptions['target']
  defaultTenantCode?: string
}) {
  const [form] = Form.useForm<LoginFormValues>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(values: LoginFormValues) {
    setBusy(true)
    setError('')
    try {
      await onLogin({ username: values.username, password: values.password, tenantCode: values.tenantCode || undefined })
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败')
    } finally {
      setBusy(false)
    }
  }

  function fillDemo(account: { username: string; password: string; tenantCode: string }) {
    form.setFieldsValue(account.tenantCode ? account : { username: account.username, password: account.password })
    void form.validateFields().catch(() => {})
  }

  const demos = DEMO_ACCOUNTS[target] ?? []

  return (
    <div className="dt-login-page">
      <section className="dt-brand-pane">
        <div className="dt-brand-head">
          <span className="dt-brand-mark">DT</span>
          <span className="dt-brand-name">Dovetail</span>
        </div>
        <div className="dt-brand-body">
          <h1>让账号、权限与租户<br />收敛于一套基础框架</h1>
          <div className="dt-brand-metrics">
            <div><b>04</b><span>数据视角</span></div>
            <div><b>100%</b><span>操作留痕</span></div>
            <div><b>RBAC</b><span>权限模型</span></div>
          </div>
        </div>
        <div className="dt-brand-foot">Dovetail · 可插拔工作台</div>
      </section>
      <section className="dt-form-pane">
        <div className="dt-form-card">
          <h2 className="dt-form-title">登录</h2>
          <Form
            form={form}
            layout="vertical"
            size="large"
            requiredMark={false}
            initialValues={{ tenantCode: defaultTenantCode ?? (target === 'portal' ? 'demo' : '') }}
            onFinish={submit}
          >
            {target === 'portal' && (
              <Form.Item name="tenantCode" label="租户编码" rules={[{ required: true, message: '请输入租户编码' }]}>
                <Input placeholder="租户编码" autoComplete="organization" />
              </Form.Item>
            )}
            <Form.Item name="username" label="登录账号" rules={[{ required: true, message: '请输入账号' }]}>
              <Input placeholder="请输入账号" autoComplete="username" />
            </Form.Item>
            <Form.Item name="password" label="密码" rules={[{ required: true, message: '请输入密码' }]}>
              <Input.Password placeholder="请输入密码" autoComplete="current-password" />
            </Form.Item>
            {error && <p className="dt-login-error">{error}</p>}
            <Button variant="primary" size="md" htmlType="submit" loading={busy} className="dt-login-submit" block>
              进入工作台
            </Button>
          </Form>
          {demos.length > 0 && (
            <div className="dt-demo-block">
              <div className="dt-demo-title">演示账号</div>
              <div className="dt-demo-row">
                {demos.map((d) => (
                  <Button key={d.label} size="sm" onClick={() => fillDemo(d)}>{d.label}</Button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}

/* ---------------------------------- 布局 ---------------------------------- */

function toMenuItems(nodes: MenuNode[]): NonNullable<MenuProps['items']> {
  const out: NonNullable<MenuProps['items']> = []
  for (const n of nodes) {
    if (n.type === 'directory') {
      const children = toMenuItems(n.children || [])
      if (children.length) out.push({ key: n.id, label: n.name, children })
    } else if (n.type === 'menu' && n.path) {
      out.push({ key: n.path, label: n.name })
    }
  }
  return out
}

interface ProfileMe {
  username?: string
  real_name?: string
  email?: string
  phone?: string
  dept_name?: string
  position_name?: string
  data_scope?: string
  role_names?: string[]
  tenant_id?: string
}

/** 个人资料抽屉：展示 /auth/me 的账号详情。 */
function ProfileDrawer({ open, api, onClose }: { open: boolean; api: ApiClient; onClose: () => void }) {
  const [me, setMe] = useState<ProfileMe | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    setLoading(true)
    api
      .get<ProfileMe>('api/v1/auth/me')
      .then(setMe)
      .catch(() => setMe(null))
      .finally(() => setLoading(false))
  }, [open, api])

  return (
    <Drawer open={open} title="个人资料" onClose={onClose} width={400}>
      {loading ? (
        <div style={{ display: 'grid', placeItems: 'center', padding: 48 }}><Spin /></div>
      ) : me ? (
        <Descriptions column={1} size="small" bordered items={[
          { key: 'username', label: '账号', children: me.username || '—' },
          { key: 'real', label: '姓名', children: me.real_name || '—' },
          { key: 'roles', label: '角色', children: me.role_names?.join(' / ') || '—' },
          { key: 'dept', label: '部门', children: me.dept_name || '—' },
          { key: 'position', label: '岗位', children: me.position_name || '—' },
          { key: 'scope', label: '数据范围', children: me.data_scope || '—' },
          { key: 'email', label: '邮箱', children: me.email || '—' },
          { key: 'phone', label: '手机号', children: me.phone || '—' },
        ]} />
      ) : (
        <Result status="warning" title="无法加载个人资料" />
      )}
    </Drawer>
  )
}

function AppLayout({ options }: { options: TesseraOptions }) {
  const auth = useAuthStore()
  const tessera = useTessera()
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const { message } = AntdApp.useApp()
  const [collapsed, setCollapsed] = useState(false)
  const [tabs, setTabs] = useState<Array<{ key: string; title: string }>>([])
  const [refreshTick, setRefreshTick] = useState(0)
  const [profileOpen, setProfileOpen] = useState(false)
  const [switching, setSwitching] = useState(false)
  const strategy = useMemo(() => createStrategy(options.target), [options.target])

  const menuEntries = flattenMenus(auth.menus)
  const items = toMenuItems(auth.menus)
  const current = menuEntries.find((m) => m.path === location.pathname)?.title
  const userInfo = auth.userInfo
  const tenantLabel = userInfo?.tenantName || userInfo?.tenant_name || (options.target === 'ops' ? '平台运营' : '未选择租户')
  const roles = (userInfo as { roles?: string[] } | undefined)?.roles ?? []

  // 多页签：路由变化时追加页签（保持打开顺序，去重）
  useEffect(() => {
    if (!current) return
    setTabs((prev) => (prev.some((t) => t.key === location.pathname) ? prev : [...prev, { key: location.pathname, title: current }]))
  }, [location.pathname, current])

  function closeTab(key: string) {
    const idx = tabs.findIndex((t) => t.key === key)
    const next = tabs.filter((t) => t.key !== key)
    setTabs(next)
    if (key === location.pathname) {
      const fallback = next[idx - 1] || next[idx] || next[0]
      navigate(fallback ? fallback.key : menuEntries[0]?.path || '/', { replace: true })
    }
  }

  async function handleSwitchTenant(tenantId: string) {
    if (switching) return
    setSwitching(true)
    try {
      await auth.switchTenant(tessera.api, strategy, tenantId)
      queryClient.clear()
      setTabs([])
      const next = flattenMenus(useAuthStore.getState().menus)[0]?.path || '/'
      navigate(next === '/' ? menuEntries[0]?.path || '/' : next, { replace: true })
      message.success('租户已切换')
    } catch (err) {
      message.error(err instanceof Error ? err.message : '切换租户失败')
    } finally {
      setSwitching(false)
    }
  }

  const tenantMenu: MenuItem[] = auth.tenantOptions.length
    ? auth.tenantOptions.map((t) => ({
        key: t.tenant_id,
        label: `${t.tenant_name} · ${t.tenant_code}${t.is_current ? '（当前）' : ''}`,
        disabled: t.is_current || switching,
        onSelect: () => void handleSwitchTenant(t.tenant_id),
      }))
    : [{ key: 'no-tenant', label: '当前账号未绑定租户，请联系管理员', disabled: true }]

  const showTenantSwitch = options.target === 'portal' && Boolean(strategy.loadTenantOptions)

  const userMenu: MenuItem[] = [
    { key: 'username', label: userInfo?.username || '-', disabled: true },
    { key: 'roles', label: roles.join(' / ') || userInfo?.name || '—', disabled: true },
    { key: 'profile', label: '个人资料', onSelect: () => setProfileOpen(true) },
    { key: 'logout', label: '退出登录', danger: true, onSelect: async () => {
      await auth.logout(tessera.api, strategy)
      navigate('/login', { replace: true })
    } },
  ]

  return (
    <Layout className="dt-layout">
      <Sider collapsible collapsed={collapsed} trigger={null} width={216} collapsedWidth={64} className="dt-sider">
        <div className="dt-brand">
          <span className="dt-brand-mark">DT</span>
          {!collapsed && <span className="dt-brand-text">{options.title}</span>}
        </div>
        <Menu
          theme="dark"
          mode="inline"
          items={items}
          selectedKeys={[location.pathname]}
          defaultOpenKeys={auth.menus.filter((n) => n.type === 'directory').map((n) => n.id)}
          onClick={({ key }) => navigate(String(key))}
        />
        {!collapsed && <div className="dt-aside-foot">Dovetail · 可插拔工作台</div>}
      </Sider>
      <Layout>
        <Header className="dt-header">
          <div className="dt-header-left">
            <Button variant="text" className="dt-collapse-btn" aria-label="折叠侧栏" onClick={() => setCollapsed((c) => !c)}>
              {collapsed ? '»' : '«'}
            </Button>
            <span className="dt-crumb">{current || options.title}</span>
          </div>
          <div className="dt-header-right">
            {showTenantSwitch ? (
              <Dropdown trigger={<span className="dt-tenant-switch" title="切换租户"><Tag className="dt-tenant-tag">{tenantLabel} ▾</Tag></span>} items={tenantMenu} />
            ) : (
              <Tag className="dt-tenant-tag">{tenantLabel}</Tag>
            )}
            <Dropdown
              trigger={(
                <span className="dt-user-trigger">
                  <Avatar size={28} className="dt-user-avatar">
                    {(userInfo?.name || userInfo?.username || '用').slice(0, 1)}
                  </Avatar>
                  <span>{userInfo?.name || userInfo?.username || '用户'}</span>
                </span>
              )}
              items={userMenu}
            />
          </div>
        </Header>
        {tabs.length > 0 && (
          <div className="dt-tabbar">
            <Tabs
              type="editable-card"
              hideAdd
              size="small"
              activeKey={location.pathname}
              items={tabs.map((t) => ({ key: t.key, label: t.title }))}
              onChange={(key) => navigate(key)}
              onEdit={(target, action) => { if (action === 'remove' && typeof target === 'string') closeTab(target) }}
              tabBarExtraContent={(
                <Button variant="text" size="sm" className="dt-tab-refresh" aria-label="刷新当前页" onClick={() => setRefreshTick((t) => t + 1)}>
                  ⟳
                </Button>
              )}
            />
          </div>
        )}
        <Content className="dt-content-wrap">
          <main className="dt-content" key={`${location.pathname}#${refreshTick}`}><Outlet /></main>
        </Content>
      </Layout>
      <ProfileDrawer open={profileOpen} api={tessera.api} onClose={() => setProfileOpen(false)} />
    </Layout>
  )
}

function PermissionGate({ permission, children }: { permission?: string | null; children: ReactNode }) {
  const auth = useAuthStore()
  if (!auth.hasPermission(permission)) return <Result status="403" title="403" subTitle="无访问权限" />
  return <>{children}</>
}

function AppShell({ options, api, views }: { options: TesseraOptions; api: ApiClient; views: Map<string, ComponentType> }) {
  const auth = useAuthStore()
  const [ready, setReady] = useState(false)
  const strategy = useMemo(() => createStrategy(options.target), [options.target])
  const navigate = useNavigate()

  useEffect(() => {
    navigateRef.current = navigate
    return () => { navigateRef.current = null }
  }, [navigate])

  useEffect(() => {
    let alive = true
    auth.init(api, strategy).catch(() => {}).finally(() => { if (alive) setReady(true) })
    return () => { alive = false }
  }, [api, strategy])

  // 所有 Hook 必须在条件 return 之前调用，否则 ready 翻转时 hook 数量变化会崩溃
  const firstPath = flattenMenus(auth.menus)[0]?.path || '/'
  const menuRoutes = flattenMenus(auth.menus)
  const handleLogin = useCallback(async (creds: LoginCredentials) => {
    await auth.login(api, strategy, creds)
    const next = flattenMenus(useAuthStore.getState().menus)[0]?.path || '/'
    navigateRef.current?.(next === '/' ? firstPath : next, { replace: true })
  }, [api, strategy, auth, firstPath])

  if (!ready) return <div className="dt-boot"><Spin description="正在加载工作台…" /></div>

  const renderLogin = (): ReactNode => {
    if (options.loginPage) {
      const CustomLogin = options.loginPage
      return <CustomLogin />
    }
    return <DefaultLoginPage target={options.target} defaultTenantCode={options.defaultTenantCode} onLogin={handleLogin} />
  }

  return (
    <Routes>
      <Route path="/login" element={auth.token ? <Navigate to={firstPath} replace /> : renderLogin()} />
      <Route element={auth.token ? <AppLayout options={options} /> : <Navigate to="/login" replace />}>
        {menuRoutes.map((m) => {
          const Comp = (m.permission && views.get(m.permission)) || null
          return (
            <Route
              key={m.path}
              path={m.path}
              element={(
                <PermissionGate permission={m.permission}>
                  {Comp ? <Comp /> : <Result status="warning" title="页面未安装" subTitle={`权限点 ${m.permission || m.path} 没有对应的业务包视图`} />}
                </PermissionGate>
              )}
            />
          )
        })}
        <Route index element={<Result status="info" title="暂无可访问页面" subTitle="安装业务包后会自动出现在菜单中" />} />
      </Route>
      <Route path="*" element={auth.token ? <Result status="404" title="404" subTitle="页面不存在" /> : <Navigate to="/login" replace />} />
    </Routes>
  )
}

// LoginPage 内需要 navigate，用模块级引用避免层层传参
const navigateRef: { current: ((path: string, opts?: { replace: boolean }) => void) | null } = { current: null }

interface SimpleMessageApi {
  success: (s: string) => void
  error: (s: string) => void
  warning: (s: string) => void
  info: (s: string) => void
}

/** antd message 桥：把 App.useApp() 的实例接到 ctx.notify 默认实现。 */
function MessageBridge({ messageRef }: { messageRef: { current: SimpleMessageApi | null } }) {
  const { message } = AntdApp.useApp()
  useEffect(() => { messageRef.current = message as unknown as SimpleMessageApi }, [message, messageRef])
  return null
}

/** Dovetail 宿主入口：自动装配已安装且匹配 target 的 @dovetail-dev/* 包。 */
export function DovetailApp({ options }: { options: TesseraOptions }) {
  const messageRef = useRef<SimpleMessageApi | null>(null)

  useEffect(() => {
    document.title = options.title
  }, [options.title])

  const api = useMemo(
    () =>
      new ApiClient({
        // 空 baseUrl 必须回退到绝对 origin：ky 相对路径会基于当前页面路径解析，
        // SPA 深链（如 /dashboard/index）下请求会错误落到 /dashboard/api/...
        baseUrl: options.apiBase || window.location.origin,
        clientId: options.clientId,
        strategy: createStrategy(options.target),
        onUnauthorized: () => useAuthStore.getState().clearLocal(),
      }),
    [options.apiBase, options.clientId, options.target],
  )
  const views = useMemo(
    () => collectViews(discoveredPackages as TesseraPackage[], options.target, options.exclude),
    [options.target, options.exclude],
  )
  const queryClient = useMemo(
    () => new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } }),
    [],
  )

  const ctx = useMemo<TesseraContext>(() => {
    const notify = options.notify || ((msg: string, type = 'info') => {
      const fn = messageRef.current
      if (!fn) return
      if (type === 'success') fn.success(msg)
      else if (type === 'error') fn.error(msg)
      else if (type === 'warning') fn.warning(msg)
      else fn.info(msg)
    })
    const confirm =
      options.confirm ||
      (async ({ message }: TesseraConfirmOptions) => window.confirm(message))
    return {
      target: options.target,
      api,
      auth: useAuthStore.getState(),
      notify,
      confirm,
      config: {},
    }
  }, [api, options.confirm, options.notify, options.target])

  return (
    <TesseraRuntimeContext.Provider value={ctx}>
      <QueryClientProvider client={queryClient}>
        <DovetailProvider target={options.target}>
          <MessageBridge messageRef={messageRef} />
          <BrowserRouter>
            <AppShell options={options} api={api} views={views} />
          </BrowserRouter>
        </DovetailProvider>
      </QueryClientProvider>
    </TesseraRuntimeContext.Provider>
  )
}

export { tokenStore, useAuthStore, flattenMenus }
