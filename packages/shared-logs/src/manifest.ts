import type { TesseraPackage } from '@dovetail-dev/core'
import {
  OpsAccessLogs,
  OpsErrorLogs,
  OpsOperationLogs,
  PortalAccessLogs,
  PortalOperationLogs,
} from './views'

/**
 * 两端共享的日志域包：同一实现按权限码挂载到 portal 与 ops，
 * 是「逐域补包 + 跨端复用」的样板包。
 */
export default {
  id: 'shared-logs',
  name: '@dovetail-dev/shared-logs',
  version: '0.1.0',
  targets: ['portal', 'ops'],
  permissions: [
    'system:operation:list',
    'system:access:list',
    'ops:log:list',
    'ops:access-log:list',
    'ops:error-log:list',
  ],
  views: {
    'system:operation:list': PortalOperationLogs,
    'system:access:list': PortalAccessLogs,
    'ops:log:list': OpsOperationLogs,
    'ops:access-log:list': OpsAccessLogs,
    'ops:error-log:list': OpsErrorLogs,
  },
} satisfies TesseraPackage
