import type { DovetailPackage } from '@dovetail-dev/core'
import { OpsAccessLogs, OpsErrorLogs, OpsOperationLogs } from './views'

/** 运营端日志域包：操作日志、访问日志与错误日志。 */
export default {
  id: 'ops-logs',
  name: '@dovetail-dev/ops-logs',
  version: '0.1.0',
  targets: ['ops'],
  permissions: ['ops:log:list', 'ops:access-log:list', 'ops:error-log:list'],
  views: {
    'ops:log:list': OpsOperationLogs,
    'ops:access-log:list': OpsAccessLogs,
    'ops:error-log:list': OpsErrorLogs,
  },
  pages: [
    { permission: 'ops:log:list', label: '操作日志', group: '运营权限' },
    { permission: 'ops:access-log:list', label: '访问日志', group: '运营权限' },
    { permission: 'ops:error-log:list', label: '错误日志', group: '运营权限' },
  ],
} satisfies DovetailPackage
