import { useMemo, type ReactNode } from 'react'
import { Empty, Spinner } from './components'

export interface Column<T> {
  key: string
  title: ReactNode
  render?: (row: T, index: number) => ReactNode
  width?: number | string
}

export interface DataTableProps<T> {
  columns: Array<Column<T>>
  data: T[]
  rowKey: (row: T, index: number) => string
  loading?: boolean
  emptyText?: string
  /** 行选择：受控由宿主管理 */
  selectedKeys?: string[]
  onSelectedKeysChange?: (keys: string[]) => void
  toolbar?: ReactNode
}

export function DataTable<T>({ columns, data, rowKey, loading, emptyText, selectedKeys, onSelectedKeysChange, toolbar }: DataTableProps<T>) {
  const selectable = Boolean(onSelectedKeysChange)
  const allSelected = useMemo(
    () => Boolean(selectable && data.length > 0 && data.every((row, i) => selectedKeys?.includes(rowKey(row, i)))),
    [data, rowKey, selectedKeys, selectable],
  )

  function toggleAll() {
    if (!onSelectedKeysChange) return
    if (allSelected) onSelectedKeysChange([])
    else onSelectedKeysChange(data.map((row, i) => rowKey(row, i)))
  }

  function toggleRow(key: string) {
    if (!onSelectedKeysChange || !selectedKeys) return
    onSelectedKeysChange(
      selectedKeys.includes(key) ? selectedKeys.filter((k) => k !== key) : [...selectedKeys, key],
    )
  }

  return (
    <div>
      {toolbar}
      <div className="dt-table-wrap">
        <table className="dt-table">
          <thead>
            <tr>
              {selectable && (
                <th style={{ width: 40 }}>
                  <input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="全选" />
                </th>
              )}
              {columns.map((col) => (
                <th key={col.key} style={col.width ? { width: col.width } : undefined}>{col.title}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={columns.length + (selectable ? 1 : 0)}>
                  <div style={{ display: 'grid', placeItems: 'center', padding: 24 }}><Spinner /></div>
                </td>
              </tr>
            )}
            {!loading && data.length === 0 && (
              <tr>
                <td colSpan={columns.length + (selectable ? 1 : 0)}><Empty text={emptyText} /></td>
              </tr>
            )}
            {!loading && data.map((row, index) => {
              const key = rowKey(row, index)
              return (
                <tr key={key}>
                  {selectable && (
                    <td>
                      <input
                        type="checkbox"
                        checked={selectedKeys?.includes(key) || false}
                        onChange={() => toggleRow(key)}
                        aria-label={`选择第 ${index + 1} 行`}
                      />
                    </td>
                  )}
                  {columns.map((col) => (
                    <td key={col.key}>{col.render ? col.render(row, index) : String((row as Record<string, unknown>)[col.key] ?? '')}</td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
