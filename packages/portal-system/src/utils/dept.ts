import type { TreeSelectOption } from '@dovetail-dev/ui'
import type { DeptItem } from '../types'

/** 部门树 → TreeSelect 数据 */
export function deptTreeOptions(items: DeptItem[]): TreeSelectOption[] {
  return items.map((item) => ({
    value: item.id,
    title: item.name,
    children: item.children?.length ? deptTreeOptions(item.children) : undefined,
  }))
}

/** 部门树 → TreeSelect 数据（顶级占位项置前） */
export function toDeptSelectTree(items: DeptItem[]): TreeSelectOption[] {
  return [{ value: '', title: '无（顶级部门）' }, ...deptTreeOptions(items)]
}

export function excludeDeptSubtree(items: DeptItem[], id: string): DeptItem[] {
  return items
    .filter((item) => item.id !== id)
    .map((item) => ({ ...item, children: item.children ? excludeDeptSubtree(item.children, id) : [] }))
}
