// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="./virtual.d.ts" />
export * from './contracts'
export { ApiClient, ApiError, tokenStore, type NotifyType } from './api/client'
export {
  createStrategy,
  OpsAuthStrategy,
  PortalOAuthStrategy,
  type AuthStrategy,
  type LoginCredentials,
  type MenuNode,
  type UserInfo,
} from './auth/strategy'
export { useAuthStore, type AuthState } from './auth/store'
export { DovetailApp, useDovetail, flattenMenus } from './shell'
export { PersonalCenterPage, profileApi } from './profile'
export { useNavigate, useLocation, useParams, useSearchParams, Link } from 'react-router'
