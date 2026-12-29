import type { DovetailPackage } from '@dovetail-dev/core'
import { OpsDashboardPage } from './pages/dashboard/OpsDashboardPage'

export default {
  id: 'ops-dashboard',
  name: '@dovetail-dev/ops-dashboard',
  version: '0.1.0',
  targets: ['ops'],
  permissions: ['ops:dashboard:view'],
  views: {
    'ops:dashboard:view': OpsDashboardPage,
  },
  pages: [{ permission: 'ops:dashboard:view', label: '概览', group: '工作台' }],
} satisfies DovetailPackage
