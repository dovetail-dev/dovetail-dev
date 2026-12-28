import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ComponentType, type FormEvent, type ReactNode } from 'react'
import { BrowserRouter, Link, Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ApiClient, tokenStore } from './api/client'
import { useAuthStore } from './auth/store'
import { createStrategy, type LoginCredentials, type MenuNode } from './auth/strategy'
import type { TesseraConfirmOptions, TesseraContext, TesseraOptions, TesseraPackage } from './contracts'
import { packages as discoveredPackages } from 'virtual:dovetail-packages'
import './shell.css'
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

/** 轻量 toast：宿主未注入 notify 实现时的默认行为。 */
function ToastHost({ items }: { items: Array<{ id: number; message: string; type: string }> }) {
  if (!items.length) return null
  return (
    <div className="dt-toast-host">
      {items.map((t) => (
        <div key={t.id} className={`dt-toast dt-toast-${t.type}`}>{t.message}</div>
      ))}
    </div>
  )
}

function DefaultLoginPage({ onLogin, target, defaultTenantCode }: {
  onLogin: (creds: LoginCredentials) => Promise<void>
  target: TesseraOptions['target']
  defaultTenantCode?: string
}) {
  const [tenantCode, setTenantCode] = useState(defaultTenantCode || (target === 'portal' ? 'demo' : ''))
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await onLogin({ username, password, tenantCode: tenantCode || undefined })
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="dt-login-page">
      <div className="dt-login-card">
        <div className="dt-login-brand"><span>DT</span><div><strong>Dovetail</strong><small>统一身份认证</small></div></div>
        <h1>登录</h1>
        <form onSubmit={submit} className="dt-login-form">
          {target === 'portal' && (
            <label>租户编码<input value={tenantCode} onChange={(e) => setTenantCode(e.target.value)} required /></label>
          )}
          <label>账号<input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required /></label>
          <label>密码<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required /></label>
          {error && <p className="dt-login-error">{error}</p>}
          <button type="submit" className="dt-btn dt-btn-primary" disabled={busy}>{busy ? '登录中…' : '登录'}</button>
        </form>
      </div>
    </div>
  )
}

function Layout({ options }: { options: TesseraOptions }) {
  const auth = useAuthStore()
  const tessera = useTessera()
  const navigate = useNavigate()
  const location = useLocation()
  const menus = flattenMenus(auth.menus)

  function renderTree(nodes: MenuNode[]): ReactNode {
    return nodes.map((n) => {
      if (n.type === 'directory') {
        return (
          <div key={n.id} className="dt-nav-group">
            <span className="dt-nav-group-label">{n.name}</span>
            {renderTree(n.children || [])}
          </div>
        )
      }
      if (n.type !== 'menu' || !n.path) return null
      const active = location.pathname === n.path
      return (
        <Link key={n.id} to={n.path} className={`dt-nav-item ${active ? 'dt-nav-active' : ''}`.trim()}>
          {n.name}
        </Link>
      )
    })
  }

  return (
    <div className="dt-layout">
      <aside className="dt-side">
        <div className="dt-side-brand"><span>DT</span><strong>{options.title}</strong></div>
        <nav className="dt-side-nav">{renderTree(auth.menus)}</nav>
      </aside>
      <div className="dt-main">
        <header className="dt-topbar">
          <span className="dt-crumb">{menus.find((m) => m.path === location.pathname)?.title || options.title}</span>
          <div className="dt-topbar-right">
            <span className="dt-tenant">{auth.userInfo?.tenantName || auth.userInfo?.tenant_name || '未选租户'}</span>
            <span className="dt-user">{auth.userInfo?.name || auth.userInfo?.username || ''}</span>
            <button
              type="button"
              className="dt-btn dt-btn-text"
              onClick={async () => {
                await auth.logout(tessera.api, createStrategy(options.target))
                navigate('/login', { replace: true })
              }}
            >
              退出
            </button>
          </div>
        </header>
        <main className="dt-content"><Outlet /></main>
      </div>
    </div>
  )
}

function PermissionGate({ permission, children }: { permission?: string | null; children: ReactNode }) {
  const auth = useAuthStore()
  if (!auth.hasPermission(permission)) return <div className="dt-error-page">403 · 无访问权限</div>
  return <>{children}</>
}

function FallbackLoginPage({ options, onLogin }: {
  options: TesseraOptions
  onLogin: (creds: LoginCredentials) => Promise<void>
}) {
  return (
    <DefaultLoginPage
      target={options.target}
      defaultTenantCode={options.defaultTenantCode}
      onLogin={onLogin}
    />
  )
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

  if (!ready) return <div className="dt-boot"><span>正在加载工作台…</span></div>

  const renderLogin = (): ReactNode => {
    if (options.loginPage) {
      const CustomLogin = options.loginPage
      return <CustomLogin />
    }
    return <FallbackLoginPage options={options} onLogin={handleLogin} />
  }

  return (
    <Routes>
      <Route path="/login" element={auth.token ? <Navigate to={firstPath} replace /> : renderLogin()} />
      <Route element={auth.token ? <Layout options={options} /> : <Navigate to="/login" replace />}>
        {menuRoutes.map((m) => {
          const Comp = (m.permission && views.get(m.permission)) || null
          return (
            <Route
              key={m.path}
              path={m.path}
              element={(
                <PermissionGate permission={m.permission}>
                  {Comp ? <Comp /> : <div className="dt-error-page">页面未安装：{m.permission || m.path}</div>}
                </PermissionGate>
              )}
            />
          )
        })}
        <Route index element={<div className="dt-error-page">暂无可访问页面</div>} />
      </Route>
      <Route path="*" element={auth.token ? <div className="dt-error-page">404 · 页面不存在</div> : <Navigate to="/login" replace />} />
    </Routes>
  )
}

// LoginPage 内需要 navigate，用模块级引用避免层层传参
const navigateRef: { current: ((path: string, opts?: { replace: boolean }) => void) | null } = { current: null }

/** Dovetail 宿主入口：自动装配已安装且匹配 target 的 @dovetail-dev/* 包。 */
export function DovetailApp({ options }: { options: TesseraOptions }) {
  const [toasts, setToasts] = useState<Array<{ id: number; message: string; type: string }>>([])

  useEffect(() => {
    document.documentElement.dataset.dovetailTarget = options.target
    document.title = options.title
  }, [options.target, options.title])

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
    const notify = options.notify || ((message: string, type = 'info') => {
      const id = Date.now() + Math.random()
      setToasts((prev) => [...prev, { id, message, type }])
      setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3000)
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
        <BrowserRouter>
          <AppShell options={options} api={api} views={views} />
        </BrowserRouter>
        <ToastHost items={toasts} />
      </QueryClientProvider>
    </TesseraRuntimeContext.Provider>
  )
}

export { tokenStore, useAuthStore, flattenMenus }
