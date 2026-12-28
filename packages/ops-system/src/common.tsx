import { useDovetail } from '@dovetail-dev/core'
import {
  Button,
  Pagination,
  SelectInput,
  TextInput,
  ToolbarSpacer,
  type Option,
  type TreeSelectOption,
} from '@dovetail-dev/ui'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { PageData, TenantDeptNode, TenantItem } from './types'
import './system.css'

/** 表格分页器（对齐旧版分页布局） */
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
    <span className="dt-total-hint dt-ops-total">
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

/** 勾选行名称预览（前 n 个 + 等） */
export function previewLabels(
  items: Array<{ name?: string | null; username?: string | null; code?: string | null }>,
  length = 3,
): string {
  const labels = items.slice(0, length).map((item) => item.name || item.username || item.code || '')
  return `${labels.join('、')}${items.length > length ? ' 等' : ''}`
}

/** 跳过项摘要（去重，前 n 个 + 等） */
export function skippedText(
  skipped: Array<{ name?: string | null; username?: string | null; code?: string | null }>,
  length = 3,
): string {
  const labels = [...new Set(skipped.map((item) => item.name || item.username || item.code || ''))].slice(
    0,
    length,
  )
  return `${labels.join('、')}${skipped.length > length ? ' 等' : ''}`
}

export const STATUS_OPTIONS: Option[] = [
  { label: '启用', value: 'active' },
  { label: '停用', value: 'disabled' },
]

export const USER_STATUS_OPTIONS: Option[] = [
  { label: '启用', value: 'active' },
  { label: '禁用', value: 'disabled' },
]

/* ------------------------------ 树工具 ------------------------------ */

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

/* ------------------------------ 租户选择 ------------------------------ */

/** 拉取全部租户（一次取 200 条），默认选中第一个启用租户 */
export function useTenants() {
  const { api, notify } = useDovetail()
  const [tenants, setTenants] = useState<TenantItem[]>([])
  const [tenantId, setTenantId] = useState('')

  useEffect(() => {
    let alive = true
    api
      .get<PageData<TenantItem>>('api/v1/tenants', { page_no: 1, page_size: 200 })
      .then((data) => {
        if (!alive) return
        const items = data?.items ?? []
        setTenants(items)
        setTenantId((cur) => cur || items.find((item) => item.status === 'active')?.id || items[0]?.id || '')
      })
      .catch((err) => {
        if (alive) notify(errorMessage(err), 'error')
      })
    return () => {
      alive = false
    }
  }, [api, notify])

  const defaultTenantId = useMemo(
    () => tenants.find((item) => item.status === 'active')?.id ?? tenants[0]?.id ?? '',
    [tenants],
  )

  return { tenants, tenantId, setTenantId, defaultTenantId }
}

/** 租户下拉（搜索行首列共用） */
export function TenantSelect({
  tenants,
  value,
  onChange,
  width = 180,
}: {
  tenants: TenantItem[]
  value: string
  onChange: (id: string) => void
  width?: number
}) {
  return (
    <SelectInput
      value={value}
      onChange={(next) => onChange(typeof next === 'string' ? next : '')}
      options={tenants.map((item) => ({ label: item.name, value: item.id }))}
      placeholder="选择租户"
      width={width}
      allowClear={false}
      showSearch
    />
  )
}

/* ------------------------------ 左侧部门树 ------------------------------ */

/** 租户部门树（对齐旧版 DeptTree.vue，按 tenant_id 查询） */
export function DeptTree({
  tenantId,
  value,
  onChange,
}: {
  tenantId: string
  value: string | null
  onChange: (id: string | null) => void
}) {
  const { api } = useDovetail()
  const [tree, setTree] = useState<TenantDeptNode[]>([])
  const [filter, setFilter] = useState('')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})

  useEffect(() => {
    if (!tenantId) {
      setTree([])
      return
    }
    let alive = true
    api
      .get<TenantDeptNode[]>('api/v1/tenant-users/dept-tree', { tenant_id: tenantId })
      .then((data) => {
        if (alive) setTree(data || [])
      })
      .catch(() => {
        if (alive) setTree([])
      })
    return () => {
      alive = false
    }
  }, [api, tenantId])

  const filtered = useMemo(() => filterDeptTree(tree, filter.trim()), [tree, filter])

  function toggle(id: string) {
    setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  function toggleAll() {
    const next: Record<string, boolean> = {}
    if (!allCollapsed(tree, collapsed))
      walkDept(tree, (node) => {
        next[node.id] = true
      })
    setCollapsed(next)
  }

  function renderNodes(nodes: TenantDeptNode[], depth: number): ReactNode {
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

function filterDeptTree(items: TenantDeptNode[], keyword: string): TenantDeptNode[] {
  if (!keyword) return items
  const out: TenantDeptNode[] = []
  for (const item of items) {
    const children = item.children?.length ? filterDeptTree(item.children, keyword) : []
    if (item.name.includes(keyword) || children.length) out.push({ ...item, children })
  }
  return out
}

function walkDept(items: TenantDeptNode[], fn: (node: TenantDeptNode) => void) {
  for (const item of items) {
    fn(item)
    if (item.children?.length) walkDept(item.children, fn)
  }
}

function allCollapsed(tree: TenantDeptNode[], collapsed: Record<string, boolean>): boolean {
  let hasBranch = false
  let all = true
  walkDept(tree, (node) => {
    if (node.children?.length) {
      hasBranch = true
      if (!collapsed[node.id]) all = false
    }
  })
  return hasBranch && all
}

/** 触发浏览器下载（CSV 导入模板 / 导出） */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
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

/** 行选择状态辅助：切换勾选后同步行对象 */
export function useRowSelection<T>() {
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])
  const [selectedRows, setSelectedRows] = useState<T[]>([])
  const clear = useCallback(() => {
    setSelectedKeys([])
    setSelectedRows([])
  }, [])
  return { selectedKeys, setSelectedKeys, selectedRows, setSelectedRows, clear }
}
