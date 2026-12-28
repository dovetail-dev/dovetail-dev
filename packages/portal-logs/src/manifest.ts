import type { TesseraPackage } from '@dovetail-dev/core'
import { PortalAccessLogs, PortalOperationLogs } from './views'

/** 门户端日志域包：操作日志与访问日志。 */
export default {
  id: 'portal-logs',
  name: '@dovetail-dev/portal-logs',
  version: '0.1.0',
  targets: ['portal'],
  permissions: ['system:operation:list', 'system:access:list'],
  views: {
    'system:operation:list': PortalOperationLogs,
    'system:access:list': PortalAccessLogs,
  },
} satisfies TesseraPackage
