import type { DovetailPackage } from '@dovetail-dev/core'
import { PortalAccessLogs, PortalErrorLogs, PortalOperationLogs } from './views'

/** 门户端日志域包：操作日志、访问日志与错误日志。 */
export default {
  id: 'portal-logs',
  name: '@dovetail-dev/portal-logs',
  version: '0.1.0',
  targets: ['portal'],
  permissions: ['system:operation:list', 'system:access:list', 'system:error:list'],
  views: {
    'system:operation:list': PortalOperationLogs,
    'system:access:list': PortalAccessLogs,
    'system:error:list': PortalErrorLogs,
  },
  pages: [
    { permission: 'system:operation:list', label: '操作日志', group: '系统管理' },
    { permission: 'system:access:list', label: '访问日志', group: '系统管理' },
    { permission: 'system:error:list', label: '错误日志', group: '系统管理' },
  ],
} satisfies DovetailPackage
