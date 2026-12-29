import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type SVGProps,
} from 'react'
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  matchPath,
  useLocation,
  useNavigate,
} from 'react-router'
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query'
import {
  App as AntdApp,
  Avatar,
  Descriptions,
  Drawer,
  Form,
  Input,
  Layout,
  Menu,
  Result,
  Spin,
  type MenuProps,
} from 'antd'
import { DovetailProvider, Dropdown, Button, type MenuItem } from '@dovetail-dev/ui'
import { ApiClient, tokenStore } from './api/client'
import { useAuthStore } from './auth/store'
import { createStrategy, type LoginCredentials, type MenuNode } from './auth/strategy'
import { PersonalCenterPage, SocialCallbackPage } from './profile'
import type {
  DovetailConfirmOptions,
  DovetailContext,
  DovetailOptions,
  DovetailPackage,
  DovetailPageMeta,
  DovetailRouteMount,
} from './contracts'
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

function collectViews(pkgs: DovetailPackage[], target: DovetailOptions['target'], exclude: string[] = []) {
  const views = new Map<string, ComponentType>()
  for (const pkg of pkgs) {
    if (exclude.includes(pkg.id) || exclude.includes(pkg.name) || !pkg.targets.includes(target)) continue
    Object.entries(pkg.views || {}).forEach(([permission, component]) => views.set(permission, component))
  }
  return views
}

function collectMounts(pkgs: DovetailPackage[], target: DovetailOptions['target'], exclude: string[] = []) {
  const mounts: DovetailRouteMount[] = []
  for (const pkg of pkgs) {
    if (exclude.includes(pkg.id) || exclude.includes(pkg.name) || !pkg.targets.includes(target)) continue
    mounts.push(...(pkg.mounts || []))
  }
  return mounts
}

function collectPages(pkgs: DovetailPackage[], target: DovetailOptions['target'], exclude: string[] = []) {
  const pages: DovetailPageMeta[] = []
  for (const pkg of pkgs) {
    if (exclude.includes(pkg.id) || exclude.includes(pkg.name) || !pkg.targets.includes(target)) continue
    pages.push(...(pkg.pages || []))
  }
  return pages
}

/** 已解析为绝对路径的子页路由（宿主菜单存在时跟随菜单路径） */
interface ResolvedMount extends DovetailRouteMount {
  /** 实际路由 pattern（绝对路径） */
  fullPath: string
  /** 高亮的宿主菜单路径 */
  hostPath?: string
}

function resolveMounts(
  mounts: DovetailRouteMount[],
  menuRoutes: Array<{ path: string; permission?: string | null; title: string }>,
): ResolvedMount[] {
  const out: ResolvedMount[] = []
  for (const mount of mounts) {
    const host = menuRoutes.find((m) => m.permission === mount.under)
    if (host) {
      out.push({
        ...mount,
        fullPath: `${host.path.replace(/\/$/, '')}/${mount.path.replace(/^\//, '')}`,
        hostPath: host.path,
      })
    } else if (mount.fallbackPath) {
      out.push({ ...mount, fullPath: `/${mount.fallbackPath.replace(/^\//, '')}` })
    }
  }
  return out
}

const DovetailRuntimeContext = createContext<DovetailContext | null>(null)

export function useDovetail(): DovetailContext {
  const ctx = useContext(DovetailRuntimeContext)
  if (!ctx) throw new Error('useDovetail must be used within DovetailApp')
  // auth 从 zustand store 订阅，保证 profile/menus 加载完成后业务组件重渲染
  const auth = useAuthStore()
  return { ...ctx, auth }
}

/* ---------------------------------- 登录页 ---------------------------------- */

const DEMO_ACCOUNTS: Record<
  string,
  Array<{ label: string; username: string; password: string; tenantCode: string }>
> = {
  portal: [
    { label: '租户管理员', username: 'admin', password: 'Admin@123', tenantCode: 'demo' },
    { label: '租户二管理员', username: 'admin2', password: 'Admin@123', tenantCode: 'demo2' },
    { label: '普通成员', username: 'member01', password: 'Member@123', tenantCode: 'demo' },
  ],
  ops: [{ label: '运营管理员', username: 'ops_admin', password: 'Admin@123', tenantCode: '' }],
}

interface LoginFormValues {
  tenantCode?: string
  username: string
  password: string
  mfaCode?: string
}

interface SocialProvider {
  provider: string
  name: string
}

function DefaultLoginPage({
  onLogin,
  target,
  defaultTenantCode,
  api,
}: {
  onLogin: (creds: LoginCredentials) => Promise<void>
  target: DovetailOptions['target']
  defaultTenantCode?: string
  api: ApiClient
}) {
  const [form] = Form.useForm<LoginFormValues>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [mfaRequired, setMfaRequired] = useState(false)
  const [providers, setProviders] = useState<SocialProvider[]>([])
  const [socialBusy, setSocialBusy] = useState(false)
  const tenantCodeValue = Form.useWatch('tenantCode', form) as string | undefined

  // 门户端：按租户编码拉取已启用的三方登录入口（防抖 400ms，与旧版一致）
  useEffect(() => {
    if (target !== 'portal') return
    const code = (tenantCodeValue || '').trim()
    if (!code) {
      setProviders([])
      return
    }
    const timer = setTimeout(() => {
      if (typeof AbortController === 'undefined') return
      api
        .get<{ items: SocialProvider[] }>('api/v1/social/providers', { tenant_code: code })
        .then((d) => setProviders(d.items || []))
        .catch(() => setProviders([]))
    }, 400)
    return () => clearTimeout(timer)
  }, [target, api, tenantCodeValue])

  async function submit(values: LoginFormValues) {
    setBusy(true)
    setError('')
    try {
      await onLogin({
        username: values.username,
        password: values.password,
        tenantCode: values.tenantCode || undefined,
        mfaCode: mfaRequired ? values.mfaCode?.trim() || undefined : undefined,
      })
    } catch (err) {
      const code = (err as { code?: string }).code
      if (code === 'mfa_required') {
        setMfaRequired(true)
        setError('请输入验证器中的 6 位动态口令')
      } else {
        setError(err instanceof Error ? err.message : '登录失败')
      }
    } finally {
      setBusy(false)
    }
  }

  async function socialLogin(provider: string) {
    const code = (form.getFieldValue('tenantCode') || '').trim()
    if (!code) {
      setError('请先填写租户编码')
      return
    }
    setSocialBusy(true)
    try {
      const data = await api.get<{ authorization_url: string }>(`api/v1/social/${provider}/authorize`, {
        tenant_code: code,
      })
      const url = data.authorization_url
      window.location.href = url.startsWith('http') ? url : `/api/v1${url}`
    } catch (err) {
      setError(err instanceof Error ? err.message : '三方登录跳转失败')
    } finally {
      setSocialBusy(false)
    }
  }

  function fillDemo(account: { username: string; password: string; tenantCode: string }) {
    setMfaRequired(false)
    setError('')
    form.setFieldsValue(
      account.tenantCode
        ? {
            tenantCode: account.tenantCode,
            username: account.username,
            password: account.password,
            mfaCode: '',
          }
        : { username: account.username, password: account.password, mfaCode: '' },
    )
    void form.validateFields().catch(() => {})
  }

  const demos = DEMO_ACCOUNTS[target] ?? []
  const isPortal = target === 'portal'

  return (
    <div className="dt-login-page">
      <section className="dt-brand-pane">
        <div className="dt-brand-head">
          <span className="dt-brand-mark">TW</span>
          <span className="dt-brand-name">{isPortal ? '任务工作台' : '任务工作台 · 运营端'}</span>
        </div>
        <div className="dt-brand-body">
          {isPortal ? (
            <h1>
              让账号、权限与租户
              <br />
              收敛于一套基础框架
            </h1>
          ) : (
            <h1>
              租户、套餐与功能
              <br />
              统一运营控制台
            </h1>
          )}
          <div className="dt-brand-metrics">
            {isPortal ? (
              <>
                <div>
                  <b>04</b>
                  <span>数据视角</span>
                </div>
                <div>
                  <b>100%</b>
                  <span>操作留痕</span>
                </div>
                <div>
                  <b>RBAC</b>
                  <span>权限模型</span>
                </div>
              </>
            ) : (
              <>
                <div>
                  <b>08</b>
                  <span>管理模块</span>
                </div>
                <div>
                  <b>03</b>
                  <span>审计日志</span>
                </div>
                <div>
                  <b>GLOBAL</b>
                  <span>全局视角</span>
                </div>
              </>
            )}
          </div>
        </div>
        <div className="dt-brand-foot">{isPortal ? '任务工作台 · v1.0' : '运营控制台 · v1.0'}</div>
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
            onValuesChange={() => {
              setMfaRequired(false)
              setError('')
            }}
          >
            {isPortal && (
              <Form.Item name="tenantCode" label="租户编码">
                <Input placeholder="选填；留空则登录后无权限，需切换租户" autoComplete="organization" />
              </Form.Item>
            )}
            <Form.Item
              name="username"
              label={isPortal ? '登录账号' : '用户账号'}
              rules={[{ required: true, message: '请输入账号' }]}
            >
              <Input placeholder={isPortal ? '请输入账号' : '请输入运营账号'} autoComplete="username" />
            </Form.Item>
            <Form.Item name="password" label="密码" rules={[{ required: true, message: '请输入密码' }]}>
              <Input.Password placeholder="请输入密码" autoComplete="current-password" />
            </Form.Item>
            {mfaRequired && (
              <Form.Item name="mfaCode" label="动态口令">
                <Input placeholder="验证器中的 6 位数字" maxLength={6} autoComplete="one-time-code" />
              </Form.Item>
            )}
            {error && <p className="dt-login-error">{error}</p>}
            <Button
              variant="primary"
              size="md"
              htmlType="submit"
              loading={busy}
              className="dt-login-submit"
              block
            >
              {isPortal ? '进入工作台' : '进入控制台'}
            </Button>
          </Form>
          {isPortal && providers.length > 0 && (
            <div className="dt-social-block">
              <div className="dt-social-divider">
                <span>第三方账号登录</span>
              </div>
              <div className="dt-social-row">
                {providers.map((p) => (
                  <Button
                    key={p.provider}
                    size="sm"
                    loading={socialBusy}
                    onClick={() => void socialLogin(p.provider)}
                  >
                    {p.name}
                  </Button>
                ))}
              </div>
            </div>
          )}
          {demos.length > 0 && (
            <div className="dt-demo-block">
              <div className="dt-demo-title">演示账号</div>
              <div className="dt-demo-row">
                {demos.map((d) => (
                  <Button key={d.label} size="sm" onClick={() => fillDemo(d)}>
                    {d.label}
                  </Button>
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
    const hasChildren = Boolean(n.children && n.children.length > 0)
    if (hasChildren) {
      const children = toMenuItems(n.children || [])
      if (children.length) {
        out.push({ key: n.id, label: n.name, children })
      } else if (n.type === 'menu' && n.path) {
        out.push({ key: n.path, label: n.name })
      }
    } else if (n.type === 'menu' && n.path) {
      out.push({ key: n.path, label: n.name })
    }
  }
  return out
}

/** 当前路由对应的全部祖先节点 key（用于自动展开子菜单，支持多级）。 */
function findMenuAncestors(nodes: MenuNode[], path: string, trail: string[] = []): string[] | null {
  for (const n of nodes) {
    if (n.type === 'menu' && n.path === path) return trail
    if (n.children?.length) {
      const found = findMenuAncestors(n.children, path, [...trail, n.id])
      if (found) return found
    }
  }
  return null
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

/** 运营端个人资料抽屉：展示 /auth/me 的账号详情（门户端使用 /profile 个人中心页）。 */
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
    <Drawer open={open} title="个人资料" onClose={onClose} size={400}>
      {loading ? (
        <div style={{ display: 'grid', placeItems: 'center', padding: 48 }}>
          <Spin />
        </div>
      ) : me ? (
        <Descriptions
          column={1}
          size="small"
          bordered
          items={[
            { key: 'username', label: '账号', children: me.username || '—' },
            { key: 'real', label: '姓名', children: me.real_name || '—' },
            { key: 'roles', label: '角色', children: me.role_names?.join(' / ') || '—' },
            { key: 'dept', label: '部门', children: me.dept_name || '—' },
            { key: 'position', label: '岗位', children: me.position_name || '—' },
            { key: 'scope', label: '数据范围', children: me.data_scope || '—' },
            { key: 'email', label: '邮箱', children: me.email || '—' },
            { key: 'phone', label: '手机号', children: me.phone || '—' },
          ]}
        />
      ) : (
        <Result status="warning" title="无法加载个人资料" />
      )}
    </Drawer>
  )
}

/* ---------------------------------- 页签条 ---------------------------------- */

interface TabItem {
  key: string
  title: string
  /** 固定页签不可关闭；工作台始终固定 */
  closable: boolean
  pinned: boolean
}

/* 内联 SVG 图标，避免为壳引入图标库 */
function svgProps(width = 13): SVGProps<SVGSVGElement> {
  return {
    width,
    height: width,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
  }
}

function IconChevron({ dir }: { dir: 'left' | 'right' }) {
  return (
    <svg {...svgProps(12)}>
      <path d={dir === 'left' ? 'M9.5 3.5 5 8l4.5 4.5' : 'M6.5 3.5 11 8l-4.5 4.5'} />
    </svg>
  )
}

function IconRefresh() {
  return (
    <svg {...svgProps(13)}>
      <path d="M13.5 8a5.5 5.5 0 1 1-1.61-3.89" />
      <path d="M13.5 2.5v3.2h-3.2" />
    </svg>
  )
}

function IconClose() {
  return (
    <svg {...svgProps(11)}>
      <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
    </svg>
  )
}

function IconLock({ open = false }: { open?: boolean }) {
  return (
    <svg {...svgProps(12)} strokeWidth={1.4}>
      <rect x="4.5" y="7.5" width="7" height="5.5" rx="1" />
      {open ? <path d="M6 7.5V5.5a2 2 0 0 1 3.9-.6" /> : <path d="M6 7.5V5.5a2 2 0 0 1 4 0v2" />}
    </svg>
  )
}

function IconMore() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <circle cx="3.5" cy="8" r="1.3" />
      <circle cx="8" cy="8" r="1.3" />
      <circle cx="12.5" cy="8" r="1.3" />
    </svg>
  )
}

/**
 * 多页签条（对齐旧版 TabBar）：左右滚动按钮、可固定页签、右键菜单、
 * 右侧「更多」操作。工作台页签始终固定且不可关闭。
 */
function TabBar({
  tabs,
  activeKey,
  workspaceKey,
  onActivate,
  onReload,
  onClose,
  onTogglePin,
  onCloseLeft,
  onCloseRight,
  onCloseOthers,
  onCloseAll,
}: {
  tabs: TabItem[]
  activeKey: string
  workspaceKey?: string
  onActivate: (key: string) => void
  onReload: (key: string) => void
  onClose: (key: string) => void
  onTogglePin: (key: string) => void
  onCloseLeft: (key: string) => void
  onCloseRight: (key: string) => void
  onCloseOthers: (key: string) => void
  onCloseAll: () => void
}) {
  const listRef = useRef<HTMLDivElement | null>(null)
  const [canLeft, setCanLeft] = useState(false)
  const [canRight, setCanRight] = useState(false)
  const [menu, setMenu] = useState<{ key: string; x: number; y: number } | null>(null)

  const updateScroll = useCallback(() => {
    const el = listRef.current
    if (!el) return
    setCanLeft(el.scrollLeft > 1)
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1)
  }, [])

  useEffect(() => {
    updateScroll()
  }, [tabs, activeKey, updateScroll])

  useEffect(() => {
    const el = listRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(updateScroll)
    ro.observe(el)
    return () => ro.disconnect()
  }, [updateScroll])

  // 右键菜单：点击任意其他位置即关闭
  useEffect(() => {
    if (!menu) return
    const hide = () => setMenu(null)
    document.addEventListener('click', hide)
    return () => document.removeEventListener('click', hide)
  }, [menu])

  function scrollTabs(dir: -1 | 1) {
    const el = listRef.current
    if (!el) return
    el.scrollBy({ left: dir * Math.max(120, el.clientWidth * 0.6), behavior: 'smooth' })
  }

  function showMenu(event: ReactMouseEvent<HTMLDivElement>, key: string) {
    onActivate(key)
    setMenu({
      key,
      x: Math.max(4, Math.min(event.clientX, window.innerWidth - 180)),
      y: Math.max(4, Math.min(event.clientY, window.innerHeight - 300)),
    })
  }

  function run(action: string, key: string) {
    setMenu(null)
    if (action === 'reload') {
      onReload(key)
      return
    }
    if (action === 'pin') {
      onTogglePin(key)
      return
    }
    if (action === 'close') {
      onClose(key)
      return
    }
    if (action === 'left') {
      onCloseLeft(key)
      return
    }
    if (action === 'right') {
      onCloseRight(key)
      return
    }
    if (action === 'others') {
      onCloseOthers(key)
      return
    }
    if (action === 'all') onCloseAll()
  }

  const menuTab = menu ? tabs.find((t) => t.key === menu.key) : undefined
  const menuKey = menu?.key ?? ''
  const activePinned = tabs.find((t) => t.key === activeKey)?.pinned ?? false

  const moreItems: MenuItem[] = [
    { key: 'reload', label: '刷新当前标签页', onSelect: () => onReload(activeKey) },
    {
      key: 'pin',
      label: activePinned ? '取消固定' : '固定标签页',
      disabled: activeKey === workspaceKey,
      onSelect: () => onTogglePin(activeKey),
    },
    { key: 'left', label: '关闭左侧', onSelect: () => onCloseLeft(activeKey) },
    { key: 'right', label: '关闭右侧', onSelect: () => onCloseRight(activeKey) },
    { key: 'others', label: '关闭其他', onSelect: () => onCloseOthers(activeKey) },
    { key: 'all', label: '关闭全部', onSelect: () => onCloseAll() },
  ]

  return (
    <div className="dt-tabbar">
      <button
        type="button"
        className={`dt-tab-scroll left ${canLeft ? '' : 'hidden'}`}
        title="向左滚动标签"
        disabled={!canLeft}
        onClick={() => scrollTabs(-1)}
      >
        <IconChevron dir="left" />
      </button>
      <div ref={listRef} className="dt-tab-list" onScroll={updateScroll}>
        {tabs.map((tab) => (
          <div
            key={tab.key}
            className={`dt-tab-item ${tab.key === activeKey ? 'active' : ''}`}
            title={tab.title}
            onClick={() => onActivate(tab.key)}
            onContextMenu={(e) => {
              e.preventDefault()
              showMenu(e, tab.key)
            }}
          >
            <button
              type="button"
              className={`dt-tab-pin ${tab.pinned ? 'on' : ''}`}
              title={tab.pinned ? '取消固定' : '固定标签页'}
              disabled={tab.key === workspaceKey}
              onClick={(e) => {
                e.stopPropagation()
                onTogglePin(tab.key)
              }}
            >
              {tab.pinned ? <IconLock /> : <IconLock open />}
            </button>
            <span className="dt-tab-title">{tab.title}</span>
            {tab.closable && (
              <button
                type="button"
                className="dt-tab-close"
                title="关闭标签页"
                onClick={(e) => {
                  e.stopPropagation()
                  onClose(tab.key)
                }}
              >
                <IconClose />
              </button>
            )}
          </div>
        ))}
      </div>
      <button
        type="button"
        className={`dt-tab-scroll right ${canRight ? '' : 'hidden'}`}
        title="向右滚动标签"
        disabled={!canRight}
        onClick={() => scrollTabs(1)}
      >
        <IconChevron dir="right" />
      </button>
      <Dropdown
        trigger={
          <span className="dt-tab-more" title="标签页操作">
            <IconMore />
          </span>
        }
        items={moreItems}
        offset={[-7, 0]}
      />

      {menu && (
        <div
          className="dt-tab-context-menu"
          style={{ left: menu.x, top: menu.y }}
          onClick={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
        >
          <button type="button" className="dt-menu-item" onClick={() => run('reload', menuKey)}>
            <IconRefresh />
            <span>刷新当前标签页</span>
          </button>
          <button
            type="button"
            className="dt-menu-item"
            disabled={!menuTab?.closable}
            onClick={() => run('close', menuKey)}
          >
            <IconClose />
            <span>关闭当前</span>
          </button>
          <div className="dt-menu-divider" />
          <button type="button" className="dt-menu-item" onClick={() => run('left', menuKey)}>
            <IconChevron dir="left" />
            <span>关闭左侧</span>
          </button>
          <button type="button" className="dt-menu-item" onClick={() => run('right', menuKey)}>
            <IconChevron dir="right" />
            <span>关闭右侧</span>
          </button>
          <button type="button" className="dt-menu-item" onClick={() => run('others', menuKey)}>
            <IconClose />
            <span>关闭其他</span>
          </button>
          <button type="button" className="dt-menu-item" onClick={() => run('all', menuKey)}>
            <IconClose />
            <span>关闭全部</span>
          </button>
          <div className="dt-menu-divider" />
          <button
            type="button"
            className="dt-menu-item"
            disabled={menuKey === workspaceKey}
            onClick={() => run('pin', menuKey)}
          >
            {menuTab?.pinned ? <IconLock /> : <IconLock open />}
            <span>{menuTab?.pinned ? '取消固定' : '固定标签页'}</span>
          </button>
        </div>
      )}
    </div>
  )
}

function AppLayout({ options, mounts = [] }: { options: DovetailOptions; mounts?: ResolvedMount[] }) {
  const auth = useAuthStore()
  const dovetail = useDovetail()
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const { message } = AntdApp.useApp()
  const [collapsed, setCollapsed] = useState(false)
  const [openKeys, setOpenKeys] = useState<string[]>(
    () => findMenuAncestors(auth.menus, location.pathname) ?? [],
  )
  const [tabs, setTabs] = useState<TabItem[]>([])
  const [reloadVersions, setReloadVersions] = useState<Record<string, number>>({})
  const [profileOpen, setProfileOpen] = useState(false)
  const [switching, setSwitching] = useState(false)
  const strategy = useMemo(() => createStrategy(options.target), [options.target])

  const menuEntries = flattenMenus(auth.menus)
  const items = toMenuItems(auth.menus)
  const activeMount = mounts.find((m) => matchPath({ path: m.fullPath, end: true }, location.pathname))
  const current =
    (location.pathname === '/profile' ? '个人中心' : undefined) ||
    menuEntries.find((m) => m.path === location.pathname)?.title ||
    activeMount?.title ||
    activeMount?.key
  const selectedKey = activeMount?.hostPath || location.pathname
  const workspaceKey = menuEntries[0]?.path
  const userInfo = auth.userInfo
  const tenantLabel =
    userInfo?.tenantName || userInfo?.tenant_name || (options.target === 'ops' ? '平台运营' : '未选择租户')
  const roles = (userInfo as { roles?: string[] } | undefined)?.roles ?? []
  const dataScope = userInfo?.data_scope || userInfo?.dataScope || 'self'
  const hasTenant = Boolean(userInfo?.tenant_id || userInfo?.tenantId || userInfo?.tenant_name)

  // 菜单仅展开当前激活菜单及其祖先目录，切换路由时收起其他分支
  useEffect(() => {
    setOpenKeys(findMenuAncestors(auth.menus, selectedKey) ?? [])
  }, [selectedKey, auth.menus])

  // 多页签：路由变化时追加页签（保持打开顺序，去重）；工作台页签固定不可关闭
  useEffect(() => {
    if (!current) return
    setTabs((prev) => {
      if (prev.some((t) => t.key === location.pathname)) return prev
      const pinned = location.pathname === workspaceKey
      return [...prev, { key: location.pathname, title: current, closable: !pinned, pinned }]
    })
  }, [location.pathname, current, workspaceKey])

  function activateTab(key: string) {
    if (key !== location.pathname) navigate(key)
  }

  /** 刷新：按页签递增版本号触发重挂载，不影响其他页签 */
  function reloadTab(key: string) {
    setReloadVersions((v) => ({ ...v, [key]: (v[key] ?? 0) + 1 }))
    if (key !== location.pathname) navigate(key)
  }

  function closeTab(key: string) {
    const idx = tabs.findIndex((t) => t.key === key)
    if (idx < 0 || !tabs[idx].closable) return
    const next = tabs.filter((t) => t.key !== key)
    setTabs(next)
    if (key === location.pathname) {
      const fallback = next[Math.min(idx, next.length - 1)] ?? next[0]
      navigate(fallback ? fallback.key : workspaceKey || '/', { replace: true })
    }
  }

  /** 关闭目标左侧的可关闭页签，固定页签保留 */
  function closeLeft(key: string) {
    const idx = tabs.findIndex((t) => t.key === key)
    if (idx < 0) return
    const next = tabs.filter((t, i) => i >= idx || !t.closable)
    setTabs(next)
    if (!next.some((t) => t.key === location.pathname)) navigate(key, { replace: true })
  }

  /** 关闭目标右侧的可关闭页签，固定页签保留 */
  function closeRight(key: string) {
    const idx = tabs.findIndex((t) => t.key === key)
    if (idx < 0) return
    const next = tabs.filter((t, i) => i <= idx || !t.closable)
    setTabs(next)
    if (!next.some((t) => t.key === location.pathname)) navigate(key, { replace: true })
  }

  function closeOthers(key: string) {
    const next = tabs.filter((t) => t.key === key || !t.closable)
    setTabs(next)
    if (!next.some((t) => t.key === location.pathname)) navigate(key, { replace: true })
  }

  function closeAll() {
    const next = tabs.filter((t) => !t.closable)
    setTabs(next)
    const fallback = next[0]?.key || workspaceKey || '/'
    if (fallback !== location.pathname) navigate(fallback, { replace: true })
  }

  /** 固定/取消固定；工作台页签不可取消固定 */
  function togglePin(key: string) {
    if (key === workspaceKey) return
    setTabs((prev) => prev.map((t) => (t.key === key ? { ...t, pinned: !t.pinned, closable: t.pinned } : t)))
  }

  async function handleSwitchTenant(tenantId: string) {
    if (switching) return
    const option = auth.tenantOptions.find((item) => item.tenant_id === tenantId)
    if (!option || option.is_current) return
    const ok = await dovetail.confirm({
      title: '切换租户',
      message: `切换到「${option.tenant_name}（${option.tenant_code}）」后，当前会话令牌将失效，菜单和权限会重新加载。`,
      danger: true,
    })
    if (!ok) return
    setSwitching(true)
    try {
      await auth.switchTenant(dovetail.api, strategy, tenantId)
      queryClient.clear()
      setTabs([])
      setReloadVersions({})
      const next = flattenMenus(useAuthStore.getState().menus)[0]?.path || '/'
      navigate(next === '/' ? menuEntries[0]?.path || '/' : next, { replace: true })
      message.success(`已切换至 ${option.tenant_name}`)
    } catch (err) {
      message.error(err instanceof Error ? err.message : '切换租户失败')
    } finally {
      setSwitching(false)
    }
  }

  const tenantMenu: MenuItem[] = auth.tenantOptions.length
    ? auth.tenantOptions.map((t) => ({
        key: t.tenant_id,
        label: (
          <span className="dt-tenant-option">
            <span>
              {t.tenant_name}
              <em> · {t.tenant_code}</em>
            </span>
            {t.is_current && <span className="dt-tenant-check">✓</span>}
          </span>
        ),
        disabled: t.is_current || switching,
        onSelect: () => void handleSwitchTenant(t.tenant_id),
      }))
    : [{ key: 'no-tenant', label: '当前账号未绑定租户，请联系管理员', disabled: true }]

  const showTenantSwitch = options.target === 'portal' && Boolean(strategy.loadTenantOptions)

  const userMenu: MenuItem[] = [
    { key: 'username', label: userInfo?.username || '-', disabled: true },
    { key: 'roles', label: roles.join(' / ') || userInfo?.name || '—', disabled: true },
    {
      key: 'profile',
      label: options.target === 'portal' ? '个人中心' : '个人资料',
      onSelect: () => (options.target === 'portal' ? navigate('/profile') : setProfileOpen(true)),
    },
    {
      key: 'logout',
      label: '退出登录',
      danger: true,
      onSelect: async () => {
        const ok = await dovetail.confirm({
          title: '退出登录',
          message: '确定退出登录吗？当前会话令牌将被吊销。',
          danger: true,
        })
        if (!ok) return
        await auth.logout(dovetail.api, strategy)
        navigate('/login', { replace: true })
      },
    },
  ]

  return (
    <Layout className="dt-layout">
      <Sider
        collapsible
        collapsed={collapsed}
        trigger={null}
        width={216}
        collapsedWidth={64}
        className="dt-sider"
      >
        <div className="dt-brand">
          <span className="dt-brand-mark">TW</span>
          {!collapsed && (
            <span className="dt-brand-text">
              {options.target === 'portal' ? '任务工作台' : '任务工作台 · 运营端'}
            </span>
          )}
        </div>
        <Menu
          theme="dark"
          mode="inline"
          items={items}
          selectedKeys={[selectedKey]}
          openKeys={collapsed ? undefined : openKeys}
          onOpenChange={(keys) => {
            if (!collapsed) setOpenKeys(keys.map(String))
          }}
          onClick={({ key }) => navigate(String(key))}
        />
        {!collapsed && (
          <div className="dt-aside-foot">
            {options.target === 'portal' ? '任务工作台 · v1.0' : '运营控制台 · v1.0'}
          </div>
        )}
      </Sider>
      <Layout>
        <Header className="dt-header">
          <div className="dt-header-left">
            <Button
              variant="text"
              className="dt-collapse-btn"
              aria-label="折叠侧栏"
              onClick={() => setCollapsed((c) => !c)}
            >
              {collapsed ? '»' : '«'}
            </Button>
            <span className="dt-crumb">{current || options.title}</span>
          </div>
          <div className="dt-header-right">
            {showTenantSwitch ? (
              <>
                <Dropdown
                  trigger={
                    <span className={`dt-tenant-switch${hasTenant ? '' : ' no-tenant'}`} title="切换租户">
                      <span className="dt-tenant-icon">⇄</span>
                      <span className="dt-tenant-name">{hasTenant ? tenantLabel : '未选择租户'}</span>
                      <span className="dt-tenant-arrow">▾</span>
                    </span>
                  }
                  items={tenantMenu}
                />
                {auth.myPlan?.name && (
                  <span className={`dt-plan-tag ${auth.myPlan.plan_status || 'active'}`}>
                    {auth.myPlan.name}
                  </span>
                )}
                {auth.myPlan?.plan_status && auth.myPlan.plan_status !== 'active' && (
                  <span className="dt-plan-alert">
                    套餐{auth.myPlan.plan_status === 'grace' ? '宽限期' : '已到期'}
                  </span>
                )}
                <span className="dt-scope-tag">{dataScope}</span>
              </>
            ) : null}
            <Dropdown
              trigger={
                options.target === 'portal' ? (
                  <span className="dt-user-trigger">
                    <Avatar size={28} className="dt-user-avatar">
                      {(userInfo?.name || userInfo?.username || '用').slice(0, 1)}
                    </Avatar>
                    <span>{userInfo?.name || userInfo?.username || '用户'}</span>
                    <span className="dt-tenant-arrow">▾</span>
                  </span>
                ) : (
                  <span className="dt-user-trigger dt-user-trigger-plain">
                    <span>{userInfo?.name || userInfo?.username || '用户'}</span>
                    <span className="dt-tenant-arrow">▾</span>
                  </span>
                )
              }
              items={userMenu}
            />
          </div>
        </Header>
        {tabs.length > 0 && (
          <TabBar
            tabs={tabs}
            activeKey={location.pathname}
            workspaceKey={workspaceKey}
            onActivate={activateTab}
            onReload={reloadTab}
            onClose={closeTab}
            onTogglePin={togglePin}
            onCloseLeft={closeLeft}
            onCloseRight={closeRight}
            onCloseOthers={closeOthers}
            onCloseAll={closeAll}
          />
        )}
        <Content className="dt-content-wrap">
          <main className="dt-content" key={`${location.pathname}#${reloadVersions[location.pathname] ?? 0}`}>
            <Outlet />
          </main>
        </Content>
      </Layout>
      <ProfileDrawer open={profileOpen} api={dovetail.api} onClose={() => setProfileOpen(false)} />
    </Layout>
  )
}

function PermissionGate({ permission, children }: { permission?: string | null; children: ReactNode }) {
  const auth = useAuthStore()
  if (!auth.hasPermission(permission)) return <Result status="403" title="403" subTitle="无访问权限" />
  return <>{children}</>
}

function AppShell({
  options,
  api,
  views,
  mounts,
}: {
  options: DovetailOptions
  api: ApiClient
  views: Map<string, ComponentType>
  mounts: DovetailRouteMount[]
}) {
  const auth = useAuthStore()
  const [ready, setReady] = useState(false)
  const strategy = useMemo(() => createStrategy(options.target), [options.target])
  const navigate = useNavigate()

  useEffect(() => {
    navigateRef.current = navigate
    return () => {
      navigateRef.current = null
    }
  }, [navigate])

  useEffect(() => {
    let alive = true
    auth
      .init(api, strategy)
      .catch(() => {})
      .finally(() => {
        if (alive) setReady(true)
      })
    return () => {
      alive = false
    }
  }, [api, strategy])

  // 所有 Hook 必须在条件 return 之前调用，否则 ready 翻转时 hook 数量变化会崩溃
  const firstPath = flattenMenus(auth.menus)[0]?.path || '/'
  const menuRoutes = flattenMenus(auth.menus)
  const resolvedMounts = resolveMounts(mounts, menuRoutes)
  const handleLogin = useCallback(
    async (creds: LoginCredentials) => {
      await auth.login(api, strategy, creds)
      const next = flattenMenus(useAuthStore.getState().menus)[0]?.path || '/'
      navigateRef.current?.(next === '/' ? firstPath : next, { replace: true })
    },
    [api, strategy, auth, firstPath],
  )

  if (!ready)
    return (
      <div className="dt-boot">
        <Spin description="正在加载工作台…" />
      </div>
    )

  const renderLogin = (): ReactNode => {
    if (options.loginPage) {
      const CustomLogin = options.loginPage
      return <CustomLogin />
    }
    return (
      <DefaultLoginPage
        target={options.target}
        defaultTenantCode={options.defaultTenantCode}
        onLogin={handleLogin}
        api={api}
      />
    )
  }

  return (
    <Routes>
      {options.target === 'portal' && (
        <Route path="/social/callback" element={<SocialCallbackPage api={api} strategy={strategy} />} />
      )}
      <Route path="/login" element={auth.token ? <Navigate to={firstPath} replace /> : renderLogin()} />
      <Route
        element={
          auth.token ? (
            <AppLayout options={options} mounts={resolvedMounts} />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      >
        {options.target === 'portal' && <Route path="/profile" element={<PersonalCenterPage />} />}
        {menuRoutes.map((m) => {
          const Comp = (m.permission && views.get(m.permission)) || null
          return (
            <Route
              key={m.path}
              path={m.path}
              element={
                <PermissionGate permission={m.permission}>
                  {Comp ? (
                    <Comp />
                  ) : (
                    <Result
                      status="warning"
                      title="页面未安装"
                      subTitle={`权限点 ${m.permission || m.path} 没有对应的业务包视图`}
                    />
                  )}
                </PermissionGate>
              }
            />
          )
        })}
        {resolvedMounts.map((mount) => {
          const Comp = mount.component
          return (
            <Route
              key={mount.fullPath}
              path={mount.fullPath}
              element={
                <PermissionGate permission={mount.under}>
                  <Comp />
                </PermissionGate>
              }
            />
          )
        })}
        <Route
          index
          element={<Result status="info" title="暂无可访问页面" subTitle="安装业务包后会自动出现在菜单中" />}
        />
      </Route>
      <Route
        path="*"
        element={
          auth.token ? (
            <Result status="404" title="404" subTitle="页面不存在" />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />
    </Routes>
  )
}

// LoginPage 内需要 navigate，用模块级引用避免层层传参
const navigateRef: { current: ((path: string, opts?: { replace: boolean }) => void) | null } = {
  current: null,
}

interface SimpleMessageApi {
  success: (s: string) => void
  error: (s: string) => void
  warning: (s: string) => void
  info: (s: string) => void
}

/** antd message 桥：把 App.useApp() 的实例接到 ctx.notify 默认实现。 */
function MessageBridge({ messageRef }: { messageRef: { current: SimpleMessageApi | null } }) {
  const { message } = AntdApp.useApp()
  useEffect(() => {
    messageRef.current = message as unknown as SimpleMessageApi
  }, [message, messageRef])
  return null
}

/** Dovetail 宿主入口：自动装配已安装且匹配 target 的 @dovetail-dev/* 包。 */
export function DovetailApp({ options }: { options: DovetailOptions }) {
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
    () => collectViews(discoveredPackages as DovetailPackage[], options.target, options.exclude),
    [options.target, options.exclude],
  )
  const mounts = useMemo(
    () => collectMounts(discoveredPackages as DovetailPackage[], options.target, options.exclude),
    [options.target, options.exclude],
  )
  const pages = useMemo(
    () => collectPages(discoveredPackages as DovetailPackage[], options.target, options.exclude),
    [options.target, options.exclude],
  )
  const queryClient = useMemo(
    () => new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } }),
    [],
  )

  const ctx = useMemo<DovetailContext>(() => {
    const notify =
      options.notify ||
      ((msg: string, type = 'info') => {
        const fn = messageRef.current
        if (!fn) return
        if (type === 'success') fn.success(msg)
        else if (type === 'error') fn.error(msg)
        else if (type === 'warning') fn.warning(msg)
        else fn.info(msg)
      })
    const confirm =
      options.confirm || (async ({ message }: DovetailConfirmOptions) => window.confirm(message))
    return {
      target: options.target,
      api,
      auth: useAuthStore.getState(),
      notify,
      confirm,
      config: {},
      pages,
    }
  }, [api, options.confirm, options.notify, options.target, pages])

  return (
    <DovetailRuntimeContext.Provider value={ctx}>
      <QueryClientProvider client={queryClient}>
        <DovetailProvider target={options.target}>
          <MessageBridge messageRef={messageRef} />
          <BrowserRouter>
            <AppShell options={options} api={api} views={views} mounts={mounts} />
          </BrowserRouter>
        </DovetailProvider>
      </QueryClientProvider>
    </DovetailRuntimeContext.Provider>
  )
}

export { tokenStore, useAuthStore, flattenMenus }
