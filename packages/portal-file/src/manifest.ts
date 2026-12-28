import type { DovetailPackage } from '@dovetail-dev/core'
import { FileConfigPage, FileListPage } from './views'

/** 门户端文件管理域包：文件列表与存储配置。 */
export default {
  id: 'portal-file',
  name: '@dovetail-dev/portal-file',
  version: '0.1.0',
  targets: ['portal'],
  permissions: ['file:list:view', 'file:config:view'],
  views: {
    'file:list:view': FileListPage,
    'file:config:view': FileConfigPage,
  },
  pages: [
    { permission: 'file:list:view', label: '文件列表', group: '文件管理' },
    { permission: 'file:config:view', label: '文件配置', group: '文件管理' },
  ],
} satisfies DovetailPackage
