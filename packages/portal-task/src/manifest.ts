import type { DovetailPackage } from '@dovetail-dev/core'
import {
  NotificationPage,
  ReportPage,
  ReportTemplatePage,
  TaskDashboardPage,
  TaskDetailPage,
  TaskListPage,
} from './views'

/** 门户端任务工作台域包：任务仪表盘、任务列表与详情、消息中心、报告生成与模板。 */
export default {
  id: 'portal-task',
  name: '@dovetail-dev/portal-task',
  version: '0.1.0',
  targets: ['portal'],
  permissions: [
    'task:dashboard:view',
    'task:list:view',
    'notification:view',
    'report:view',
    'report-template:view',
  ],
  views: {
    'task:dashboard:view': TaskDashboardPage,
    'task:list:view': TaskListPage,
    'notification:view': NotificationPage,
    'report:view': ReportPage,
    'report-template:view': ReportTemplatePage,
  },
  mounts: [
    {
      key: 'task:detail',
      under: 'task:list:view',
      path: 'detail/:taskId',
      component: TaskDetailPage,
      title: '任务详情',
      fallbackPath: 'task/detail/:taskId',
    },
  ],
  pages: [
    { permission: 'task:dashboard:view', label: '任务仪表盘', group: '任务管理' },
    { permission: 'task:list:view', label: '任务列表', group: '任务管理' },
    { permission: 'notification:view', label: '消息中心', group: '任务管理' },
    { permission: 'report:view', label: '报告生成', group: '任务管理' },
    { permission: 'report-template:view', label: '报告模板', group: '任务管理' },
  ],
} satisfies DovetailPackage
