/** 门户系统管理域类型（对齐旧版 portal-web/src/types） */

export interface PageData<T> {
  items: T[]
  total: number
  page?: number
  size?: number
}

export interface BatchSkipped {
  id: string
  name?: string
  username?: string
  reason: string
}

export interface BatchStatusResult {
  updated: number
  skipped: BatchSkipped[]
}

export interface BatchDeleteResult {
  deleted: number
  skipped: BatchSkipped[]
}

/* ------------------------------ 用户 ------------------------------ */

export interface UserItem {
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

export interface UserPayload {
  status?: 'active' | 'disabled'
  dept_id?: string | null
  position_id?: string | null
  role_ids?: string[]
}

export interface InvitationPayload {
  dept_id?: string | null
  position_id?: string | null
  role_ids?: string[]
  expires_in_days?: number
}

export interface InvitationResult {
  token: string
  path: string
  tenant_id: string
  tenant_name: string
  tenant_code: string
  inviter_name: string
  role_names: string[]
  dept_name: string | null
  position_name: string | null
  expires_at: string
  message: string
}

/* ------------------------------ 角色 ------------------------------ */

export type DataScope = 'self' | 'team' | 'dept' | 'tenant'

export interface RoleItem {
  id: string
  tenant_id: string
  name: string
  code: string
  data_scope: DataScope
  description: string | null
  is_builtin: boolean
  status: 'active' | 'disabled'
  menu_ids: string[]
  created_at: string
}

export interface RolePayload {
  name: string
  code: string
  data_scope: string
  description?: string
  menu_ids: string[]
}

export interface RoleOption {
  id: string
  name: string
  code: string
  data_scope: string
  is_builtin: boolean
}

/* ------------------------------ 菜单 ------------------------------ */

export interface MenuItem {
  id: string
  name: string
  type: 'directory' | 'menu' | 'button' | 'link'
  path?: string | null
  url?: string | null
  icon?: string | null
  permission?: string | null
  parent_id?: string | null
  sort: number
  visible?: boolean
  status?: string
  feature_code?: string | null
  feature_node?: string | null
  plan_state?: 'active' | 'suspended'
  children?: MenuItem[]
}

export interface MenuPayload {
  name: string
  parent_id?: string | null
  type: 'directory' | 'menu' | 'button' | 'link'
  path?: string
  url?: string | null
  icon?: string
  permission?: string
  sort?: number
  visible?: boolean
  status?: string
}

/* ------------------------------ 组织 ------------------------------ */

export interface DeptItem {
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
  children?: DeptItem[]
}

export interface DeptPayload {
  name: string
  parent_id?: string | null
  leader_id?: string | null
  sort?: number
  status?: string
}

export interface PositionItem {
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

export interface PositionPayload {
  name: string
  dept_id?: string | null
  code?: string | null
  sort?: number
  status?: string
}

export interface PositionOption {
  id: string
  name: string
  code: string | null
  dept_id: string | null
}

/* ------------------------------ 团队 ------------------------------ */

export interface TeamItem {
  id: string
  name: string
  code: string | null
  description: string | null
  owner_id: string
  owner_name: string | null
  status: 'active' | 'disabled'
  created_by: string
  created_at: string
  member_count: number
}

export interface TeamMember {
  user_id: string
  real_name: string
  username: string
  dept_name: string | null
  joined_at: string
}

export interface TeamDetail extends TeamItem {
  members: TeamMember[]
}

export interface TeamUserOption {
  id: string
  name: string
  username: string
  dept_id: string | null
  dept_name?: string | null
}

/* ------------------------------ 套餐 ------------------------------ */

export interface PlanFeatureItem {
  code: string
  name: string
  category: string | null
  status: string
  enabled: boolean
}

export interface MyPlan {
  code: string | null
  name: string | null
  plan_status: 'active' | 'grace' | 'expired'
  expires_at: string | null
  limits: Record<string, number>
  used: Record<string, number>
  features: PlanFeatureItem[]
  log_retention_days: number
}

export interface AvailableFeature {
  code: string
  name: string
  category: string | null
  default_menu: Array<Record<string, unknown>>
}

export interface FeatureSyncResult {
  restored: number
  created: number
}

export interface RecyclableMenu {
  id: string
  name: string
  feature_code: string | null
  feature_node: string | null
  deleted_at: string
}

/* ------------------------------ 三方登录 ------------------------------ */

export interface SocialClientItem {
  id: string
  provider: string
  provider_name: string
  client_id: string
  extra_config: Record<string, unknown>
  auto_register: boolean
  enabled: boolean
  has_secret: boolean
  created_at: string | null
}

export interface SocialClientPayload {
  provider: string
  client_id: string
  client_secret: string
  extra_config: Record<string, unknown>
  auto_register: boolean
  enabled: boolean
}

/* ------------------------------ 模型配置 ------------------------------ */

export interface ModelConfigItem {
  id: string
  name: string
  provider: string
  base_url: string
  api_key: string
  model_name: string
  enabled: boolean
  is_default: boolean
  temperature: number
  max_tokens: number
  timeout_seconds: number
  backup_model_id: string | null
  sort: number
  created_at: string
}

export interface ModelConfigPayload {
  name?: string
  provider?: string
  base_url?: string
  api_key?: string
  model_name?: string
  enabled?: boolean
  is_default?: boolean
  temperature?: number
  max_tokens?: number
  timeout_seconds?: number
  backup_model_id?: string | null
  sort?: number
}

export interface TestModelResult {
  ok: boolean
  message: string
  latency_ms: number
}

/* ------------------------------ OAuth 客户端 ------------------------------ */

export interface OAuthClientItem {
  id: string
  tenantId: string | null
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

/* ------------------------------ 会话管理（管理员） ------------------------------ */

export interface AdminSessionItem {
  jti: string
  user_id: string
  username: string
  real_name: string
  tenant_id: string
  client_id: string
  ip: string | null
  user_agent: string | null
  created_at: string
  last_used_at: string
  expires_at: string
  status: 'active' | 'expired' | 'revoked'
}

export interface RevokeSessionsResult {
  revoked: number
  skipped: number
}
