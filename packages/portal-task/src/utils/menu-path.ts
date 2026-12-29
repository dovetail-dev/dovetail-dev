import type { MenuNode } from '@dovetail-dev/core'

/** 在已加载菜单中按权限点查找菜单实际路径（菜单路径由后端配置，包内不写死）。 */
export function findMenuPath(menus: MenuNode[], permission: string): string | null {
  for (const node of menus) {
    if (node.type === 'menu' && node.permission === permission && node.path) return node.path
    if (node.children?.length) {
      const found = findMenuPath(node.children, permission)
      if (found) return found
    }
  }
  return null
}

/** 任务详情地址：跟随任务列表菜单路径（对齐旧版 mount 子路由），菜单缺失时退回兜底路径。 */
export function taskDetailPath(menus: MenuNode[], taskId: string): string {
  const base = findMenuPath(menus, 'task:list:view')
  return base ? `${base.replace(/\/$/, '')}/detail/${taskId}` : `/task/detail/${taskId}`
}

/** 报告页地址（跟随菜单配置路径）。 */
export function reportPagePath(menus: MenuNode[]): string {
  return findMenuPath(menus, 'report:view') || '/report'
}
