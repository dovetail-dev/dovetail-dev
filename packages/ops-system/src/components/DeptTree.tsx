import { useDovetail } from '@dovetail-dev/core'
import { TextInput } from '@dovetail-dev/ui'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { TenantDeptNode } from '../types'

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
