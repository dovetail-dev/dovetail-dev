import type { DovetailPackage } from '@dovetail-dev/core'
import { DashboardPage } from './pages/dashboard/DashboardPage'

export default {
  id: 'portal-dashboard',
  name: '@dovetail-dev/portal-dashboard',
  version: '0.1.0',
  targets: ['portal'],
  permissions: ['dashboard:view'],
  views: {
    'dashboard:view': DashboardPage,
  },
  pages: [{ permission: 'dashboard:view', label: '概览', group: '工作台' }],
} satisfies DovetailPackage
