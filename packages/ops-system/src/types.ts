/** 运营端平台管理域包类型定义（对齐旧版 ops-web/src/types）。 */

export interface PageData<T> {
  items: T[]
  total: number
  page: number
  size: number
}

export interface BatchSkippedItem {
  id: string
  name: string
  code?: string
  username?: string
  reason: string
}

export interface BatchStatusResult {
  updated: number
  skipped: BatchSkippedItem[]
}

export interface BatchDeleteResult {
  deleted: number
  skipped: BatchSkippedItem[]
}

/* ------------------------------ 租户 ------------------------------ */

export interface TenantItem {
  id: string
  name: string
  code: string
  status: 'active' | 'disabled'
  description: string | null
  plan_id: string | null
  plan_code: string | null
  plan_status: 'active' | 'grace' | 'expired'
  plan_expires_at: string | null
  max_storage_mb: number
  created_at: string
}

export interface TenantPayload {
  name: string
  code: string
  description?: string
  plan_code?: string
  max_storage_mb?: number
}

export interface TenantBatchDeleteResult {
  deleted: number
  unbound_members?: number
  skipped: BatchSkippedItem[]
}

/* ------------------------------ 套餐 / 功能 ------------------------------ */

export interface MenuTemplateNode {
  key: string
  name: string
  type: 'directory' | 'menu' | 'button' | 'link'
  path?: string
  url?: string | null
  icon?: string | null
  permission?: string | null
  sort?: number
  parent_key?: string | null
  children?: MenuTemplateNode[]
}

export interface PermissionOption {
  code: string
  group: string
  summary: string
  apis?: string[]
}

export interface PermissionCatalog {
  items: PermissionOption[]
  total: number
}

export interface PortalCatalog {
  permissions: PermissionCatalog
  version: string
  synced_at: string
  stale: boolean
}

export interface PlanItem {
  id: string
  code: string
  name: string
  status: 'active' | 'disabled'
  is_default: boolean
  sort: number
  max_users: number
  max_roles: number
  max_departments: number
  max_positions: number
  log_retention_days: number
  description: string | null
  feature_ids: string[]
}

export interface PlanPayload {
  code?: string
  name: string
  is_default?: boolean
  sort?: number
  max_users?: number
  max_roles?: number
  max_departments?: number
  max_positions?: number
  log_retention_days?: number
  description?: string
  feature_ids?: string[]
}

export interface FeatureItem {
  id: string
  code: string
  name: string
  category: string | null
  description: string | null
  default_menu: MenuTemplateNode[]
  permission_codes: string[]
  status: 'draft' | 'active' | 'disabled'
}

export interface FeaturePayload {
  code?: string
  name: string
  category?: string
  description?: string
  default_menu?: MenuTemplateNode[]
  permission_codes?: string[]
}

export interface FeatureOption {
  id: string
  code: string
  name: string
  category: string | null
}

export interface SubscriptionItem {
  id: string
  tenant_id: string
  plan_id: string
  plan_code: string
  plan_name: string
  limits_snapshot: Record<string, number>
  features_snapshot: string[]
  start_at: string
  end_at: string | null
  status: string
  change_type: 'create' | 'upgrade' | 'downgrade' | 'renew'
  user_id: string | null
  user_name: string | null
  reason: string | null
}

/* ------------------------------ 租户用户 / 组织 ------------------------------ */

export interface TenantUserItem {
  id: string
  user_id: string
  tenant_id: string
  username: string
  real_name: string
  phone: string | null
  email: string | null
  status: 'active' | 'disabled'
  dept_id: string | null
  position_id: string | null
  dept_name: string | null
  position_name: string | null
  role_ids: string[]
  role_names: string[]
  data_scope: string
  last_login_at: string | null
  created_at: string
}

export interface TenantUserPayload {
  username?: string
  password?: string
  real_name?: string
  phone?: string
  email?: string
  status?: 'active' | 'disabled'
  dept_id?: string | null
  position_id?: string | null
  role_ids?: string[]
}

export interface TenantRoleOption {
  id: string
  name: string
  code: string
  data_scope: string
}

export interface TenantDeptNode {
  id: string
  parent_id: string | null
  name: string
  children?: TenantDeptNode[]
}

export interface TenantPositionOption {
  id: string
  name: string
  code: string | null
  dept_id: string | null
}

export interface TenantDeptItem {
  id: string
  tenant_id: string
  parent_id: string | null
  name: string
  leader_id: string | null
  leader_name: string | null
  sort: number
  status: string
  user_count: number
  position_count: number
  created_at: string
  children?: TenantDeptItem[]
}

export interface TenantDeptPayload {
  name: string
  parent_id: string | null
  leader_id: string | null
  sort: number
}

export interface TenantPositionItem {
  id: string
  tenant_id: string
  dept_id: string | null
  name: string
  code: string | null
  dept_name: string | null
  sort: number
  status: string
  user_count: number
  created_at: string
}

export interface TenantPositionPayload {
  name: string
  dept_id: string | null
  code: string | null
  sort: number
}

/* ------------------------------ 运营用户 / 角色 / 菜单 ------------------------------ */

export interface OpsUserItem {
  id: string
  username: string
  real_name: string
  status: string
  roles: Array<{ id: string; name: string; code: string }>
}

export interface OpsRoleItem {
  id: string
  name: string
  code: string
  description: string | null
  is_builtin: boolean
  status: string
  menu_ids: string[]
}

export interface OpsMenuItem {
  id: string
  name: string
  type: 'directory' | 'menu' | 'button'
  parent_id: string | null
  path: string | null
  icon: string | null
  permission: string | null
  sort: number
  visible: boolean
  status: string
  children?: OpsMenuItem[]
}

export interface OpsMenuPayload {
  name: string
  type: OpsMenuItem['type']
  parent_id: string | null
  path: string | null
  icon: string | null
  permission: string | null
  sort: number
  visible: boolean
}

/* ------------------------------ 门户全局用户 ------------------------------ */

export interface PortalUserItem {
  id: string
  username: string
  real_name: string
  phone: string | null
  email: string | null
  tenant_count: number
  can_login: boolean
  last_login_at: string | null
  created_at: string
}

export interface PortalUserBinding {
  id: string
  tenant_id: string
  tenant_name: string
  tenant_code: string
  tenant_status: string
  status: string
  dept_id: string | null
  dept_name: string | null
  position_id: string | null
  position_name: string | null
  role_ids: string[]
  role_names: string[]
  data_scope: string
  created_at: string
}

export interface PortalUserDetail extends PortalUserItem {
  bindings: PortalUserBinding[]
}

export interface PortalUserPayload {
  username: string
  password: string
  real_name: string
  phone?: string
  email?: string
}

export interface BatchFailure {
  row: number
  username: string
  reason: string
}

export interface PortalUserBatchResult {
  total: number
  created: number
  skipped: number
  failed: number
  duplicates: BatchFailure[]
  failures: BatchFailure[]
}

export interface PortalUserBatchDeleteResult {
  deleted: number
  skipped: string[]
}

export interface PortalUserBindingPayload {
  tenant_id: string
  role_ids: string[]
  dept_id: string | null
  position_id: string | null
}

export interface DeptOption {
  id: string
  parent_id: string | null
  name: string
  sort: number
  status: string
  children?: DeptOption[]
}

export interface PositionOption {
  id: string
  name: string
  code: string | null
  dept_id: string | null
}

export interface RoleOption {
  id: string
  name: string
  code: string
  data_scope: string
}

export interface BindingOptions {
  roles: RoleOption[]
  departments: DeptOption[]
  positions: PositionOption[]
}

/* ------------------------------ OAuth 客户端 ------------------------------ */

export interface OAuthClientItem {
  id: string
  tenantId: string | null
  tenantName: string | null
  clientId: string
  clientName: string | null
  description: string | null
  logoUrl: string | null
  consentRequired: boolean
  clientType: 'public' | 'confidential'
  redirectUris: string[]
  grantTypes: string[]
  scopes: string
  accessTokenTtl: number | null
  refreshTokenTtl: number | null
  isActive: boolean
  builtIn: boolean
  createdAt: string
}

export interface OAuthClientListData {
  items: OAuthClientItem[]
  total: number
}

export interface OAuthClientDefaults {
  accessTokenTtl: number
  refreshTokenTtl: number
}

export interface OAuthClientPayload {
  clientId?: string
  clientName?: string
  description?: string
  logoUrl?: string
  consentRequired?: boolean
  clientType?: 'public' | 'confidential'
  clientSecret?: string
  redirectUris?: string[]
  grantTypes?: string[]
  scopes?: string
  accessTokenTtl?: number | null
  refreshTokenTtl?: number | null
  enabled?: boolean
  isActive?: boolean
}
