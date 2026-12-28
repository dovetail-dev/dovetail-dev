import { useDovetail } from '@dovetail-dev/core'
import {
  Button,
  Pagination,
  TextInput,
  ToolbarSpacer,
  type Option,
  type TreeSelectOption,
} from '@dovetail-dev/ui'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { BatchSkipped, DeptItem } from './types'
import './system.css'

/** 表格分页器（对齐旧版 el-pagination 右下角布局） */
export function Pager({
  page,
  size,
  total,
  sizes = [10, 20, 50],
  onChange,
}: {
  page: number
  size: number
  total: number
  sizes?: number[]
  onChange: (page: number, size: number) => void
}) {
  return (
    <Pagination
      size="small"
      current={page}
      pageSize={size}
      total={total}
      showSizeChanger
      pageSizeOptions={sizes.map(String)}
      onChange={(nextPage, nextSize) => {
        if (nextSize !== size) onChange(1, nextSize)
        else onChange(nextPage, nextSize)
      }}
    />
  )
}

/** 搜索行右侧 TOTAL 提示（含已选数量） */
export function TotalHint({ total, selected }: { total: number; selected?: number }) {
  return (
    <span className="dt-total-hint dt-sys-total">
      <span>TOTAL {total}</span>
      {selected ? <span> · 已选 {selected}</span> : null}
    </span>
  )
}

/** 搜索行标准尾部：查询 / 重置 / 弹簧 / TOTAL */
export function SearchTail({
  total,
  selected,
  onSearch,
  onReset,
}: {
  total: number
  selected?: number
  onSearch: () => void
  onReset: () => void
}) {
  return (
    <>
      <Button variant="primary" onClick={onSearch}>
        查询
      </Button>
      <Button onClick={onReset}>重置</Button>
      <ToolbarSpacer />
      <TotalHint total={total} selected={selected} />
    </>
  )
}

export function errorMessage(err: unknown): string {
  return err instanceof Error && err.message ? err.message : '请求失败，请稍后重试'
}

export function summarize(
  items: Array<{ name?: string | null; username?: string | null }>,
  length = 3,
): string {
  const labels = items.slice(0, length).map((item) => item.name || item.username || '')
  return `${labels.join('、')}${items.length > length ? ' 等' : ''}`
}

export function skippedText(skipped: BatchSkipped[]): string {
  const labels = [...new Set(skipped.map((item) => item.name || item.username || ''))].slice(0, 3)
  return `${labels.join('、')}${skipped.length > 3 ? ' 等' : ''}`
}

export const SCOPE_LABELS: Record<string, string> = {
  self: '本人',
  team: '本团队',
  dept: '本部门',
  tenant: '本租户',
}

export const STATUS_OPTIONS: Option[] = [
  { label: '启用', value: 'active' },
  { label: '禁用', value: 'disabled' },
]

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

/** 左侧部门树（对齐旧版 DeptTree.vue）：标题、展开/收起、全部、筛选、选中 */
export function DeptTree({
  value,
  onChange,
}: {
  value: string | null
  onChange: (id: string | null) => void
}) {
  const { api } = useDovetail()
  const [tree, setTree] = useState<DeptItem[]>([])
  const [filter, setFilter] = useState('')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})

  const load = useCallback(() => {
    api
      .get<DeptItem[]>('api/v1/departments/tree')
      .then(setTree)
      .catch(() => setTree([]))
  }, [api])

  useEffect(() => {
    load()
  }, [load])

  const filtered = useMemo(() => filterDeptTree(tree, filter.trim()), [tree, filter])

  function toggle(id: string) {
    setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  function toggleAll() {
    const next: Record<string, boolean> = {}
    if (!allCollapsed(tree, collapsed))
      walk(tree, (node) => {
        next[node.id] = true
      })
    setCollapsed(next)
  }

  function renderNodes(nodes: DeptItem[], depth: number): ReactNode {
    return nodes.map((node) => {
      const hasChildren = Boolean(node.children && node.children.length)
      const isCollapsed = Boolean(collapsed[node.id])
      return (
        <div key={node.id}>
          <div
            className={`dt-dept-node${value === node.id ? ' active' : ''}`}
            style={{ paddingLeft: 8 + depth * 14 }}
            onClick={() => onChange(node.id)}
          >
            <button
              type="button"
              className={`dt-dept-caret${hasChildren ? '' : ' hidden'}`}
              onClick={(e) => {
                e.stopPropagation()
                toggle(node.id)
              }}
            >
              {isCollapsed ? '▸' : '▾'}
            </button>
            <span className="dt-dept-label">{node.name}</span>
          </div>
          {hasChildren && !isCollapsed && renderNodes(node.children || [], depth + 1)}
        </div>
      )
    })
  }

  return (
    <div className="dt-dept-tree">
      <div className="dt-dept-tree-head">
        <span className="dt-dept-tree-title">部门</span>
        <div className="dt-dept-tree-actions">
          <button type="button" onClick={toggleAll}>
            {allCollapsed(tree, collapsed) ? '展开' : '收起'}
          </button>
          <button type="button" onClick={() => onChange(null)}>
            全部
          </button>
        </div>
      </div>
      <TextInput value={filter} onChange={setFilter} placeholder="筛选部门" width="100%" />
      <div className="dt-dept-tree-list">
        {filtered.length === 0 ? <div className="dt-dept-empty">暂无部门</div> : renderNodes(filtered, 0)}
      </div>
    </div>
  )
}

function filterDeptTree(items: DeptItem[], keyword: string): DeptItem[] {
  if (!keyword) return items
  const out: DeptItem[] = []
  for (const item of items) {
    const children = item.children?.length ? filterDeptTree(item.children, keyword) : []
    if (item.name.includes(keyword) || children.length) out.push({ ...item, children })
  }
  return out
}

function walk(items: DeptItem[], fn: (node: DeptItem) => void) {
  for (const item of items) {
    fn(item)
    if (item.children?.length) walk(item.children, fn)
  }
}

function allCollapsed(tree: DeptItem[], collapsed: Record<string, boolean>): boolean {
  let hasBranch = false
  let all = true
  walk(tree, (node) => {
    if (node.children?.length) {
      hasBranch = true
      if (!collapsed[node.id]) all = false
    }
  })
  return hasBranch && all
}
