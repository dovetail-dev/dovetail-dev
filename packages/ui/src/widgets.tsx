import type { ReactNode } from 'react'
import { Button } from './components'

/** 列表筛选区：宿主/业务包传入控件与查询按钮。 */
export function FilterBar({
  children,
  onSearch,
  onReset,
}: {
  children: ReactNode
  onSearch?: () => void
  onReset?: () => void
}) {
  return (
    <div className="dt-filterbar">
      {children}
      {onSearch && (
        <Button variant="primary" size="sm" onClick={onSearch}>
          查询
        </Button>
      )}
      {onReset && (
        <Button size="sm" onClick={onReset}>
          重置
        </Button>
      )}
    </div>
  )
}

/** 批量操作条：配合 DataTable 的行选择使用。 */
export function BatchActionBar({ selectedCount, children }: { selectedCount: number; children?: ReactNode }) {
  if (selectedCount === 0) return null
  return (
    <div className="dt-batchbar">
      <span className="dt-batchbar-count">已选 {selectedCount} 项</span>
      {children}
    </div>
  )
}
