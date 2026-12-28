import type { ComponentType } from 'react'
import type { ApiClient, NotifyType } from './api/client'
import type { AuthState } from './auth/store'

/** 应用端：同一批可选包在门户/运营宿主按 targets 选择性装配。 */
export type TesseraTarget = 'portal' | 'ops'

/**
 * 页面视图映射：key 为后端权限码。
 * 路由 path 由后端菜单管理下发，包内不写死 URL。
 */
export type TesseraViewMap = Record<string, ComponentType>

/** 默认菜单模板：仅用于后端无菜单配置时的兜底，不含 path。 */
export interface TesseraMenuTemplate {
  key: string
  label: string
  group: string
  permission?: string
  icon?: string
  order?: number
}

export type TesseraConfirmOptions = {
  title: string
  message: string
  danger?: boolean
}

/**
 * 运行时上下文：包组件通过 useTessera() 获取。
 * notify/confirm 由宿主注入实现，包内禁止直接依赖具体 UI 库。
 */
export interface TesseraContext {
  target: TesseraTarget
  api: ApiClient
  auth: AuthState
  notify: (message: string, type?: NotifyType) => void
  confirm: (options: TesseraConfirmOptions) => Promise<boolean>
  config: Record<string, unknown>
}

/**
 * 可选功能包契约。
 *
 * 开发一个 Dovetail 包：
 * 1. 独立 package，包名 `@dovetail-dev/<target>-<domain>`，package.json 声明
 *    `"tessera": { "package": true, "targets": ["portal"], "permissions": [...] }`；
 * 2. exports 提供 `"./manifest"`，导出 `satisfies TesseraPackage` 的默认对象；
 * 3. peerDependencies 锁定 `@dovetail-dev/core` 与 `@dovetail-dev/ui` 兼容主版本；
 * 4. 视觉值一律用 `var(--dovetail-*)`，包内样式用 CSS Modules 或 `dt-<pkg>-` 前缀；
 * 5. 宿主构建期自动发现并按 target 装配，无需手写注册表。
 */
export interface TesseraPackage {
  id: string
  name: string
  version?: string
  targets: TesseraTarget[]
  views?: TesseraViewMap
  menus?: TesseraMenuTemplate[]
  /** 本包声明的按钮/页面权限点，构建期输出供后端对齐 */
  permissions?: string[]
  setup?: (ctx: TesseraContext) => void
}

/** 宿主启动配置。 */
export interface TesseraOptions {
  target: TesseraTarget
  title: string
  apiBase: string
  /** OAuth client id，默认 web */
  clientId?: string
  /** 登录页默认租户编码（portal 用） */
  defaultTenantCode?: string
  /** 显式排除某些包 id/name */
  exclude?: string[]
  /** 覆盖默认登录页（提供自定义组件） */
  loginPage?: ComponentType
  /** 通知实现，默认轻量 toast */
  notify?: (message: string, type?: NotifyType) => void
  /** 确认框实现，默认 window.confirm */
  confirm?: (options: TesseraConfirmOptions) => Promise<boolean>
}
