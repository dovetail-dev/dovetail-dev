import type { TreeSelectOption } from '@dovetail-dev/ui'

export interface TreeLike {
  id: string
  name: string
  children?: TreeLike[]
}

/** 树 → TreeSelect 数据（选填顶级占位项置前） */
export function toTreeNodes<T extends TreeLike>(items: T[], withRoot?: string): TreeSelectOption[] {
  const nodes: TreeSelectOption[] = items.map((item) => ({
    value: item.id,
    title: item.name,
    children: item.children?.length ? toTreeNodes(item.children as T[]) : undefined,
  }))
  if (withRoot !== undefined) nodes.unshift({ value: '', title: withRoot })
  return nodes
}

/** 树过滤：命中的节点保留，并保留命中子节点的祖先 */
export function filterTree<T extends { name: string; children?: T[] }>(items: T[], keyword: string): T[] {
  if (!keyword) return items
  const out: T[] = []
  for (const item of items) {
    const children = item.children?.length ? filterTree(item.children, keyword) : []
    if (item.name.includes(keyword) || children.length) out.push({ ...item, children })
  }
  return out
}

/** 统计树节点总数 */
export function countTree(items: Array<{ children?: unknown[] }>): number {
  return items.reduce<number>((sum, item) => {
    const children = (item.children ?? []) as Array<{ children?: unknown[] }>
    return sum + 1 + countTree(children)
  }, 0)
}

/** 排除某节点及其子树（编辑部门时避免把自己挂到自己下面） */
export function excludeSubtree<T extends { id: string; children?: T[] }>(items: T[], id: string): T[] {
  return items
    .filter((item) => item.id !== id)
    .map((item) => ({ ...item, children: item.children ? excludeSubtree(item.children, id) : [] }))
}

/** 按部门子树筛选岗位（含子部门） */
export function collectDeptIds(
  items: Array<{ id: string; parent_id: string | null }>,
  rootId: string | null,
): Set<string> {
  const ids = new Set<string>()
  if (!rootId) return ids
  const walk = (id: string): void => {
    ids.add(id)
    for (const item of items) {
      if (item.parent_id === id) walk(item.id)
    }
  }
  walk(rootId)
  return ids
}
