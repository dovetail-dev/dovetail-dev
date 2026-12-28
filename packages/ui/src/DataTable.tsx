import { Table } from 'antd'
import type { ReactNode } from 'react'
import './components.css'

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
  return (
    <div className="dt-dtable">
      {toolbar && <div className="dt-dtable-toolbar">{toolbar}</div>}
      <div className="dt-dtable-body">
        <Table<T>
          size="middle"
          rowKey={(row) => rowKey(row, data.indexOf(row))}
          columns={columns.map((c) => ({
            key: c.key,
            dataIndex: c.key,
            title: c.title,
            width: c.width,
            render: c.render
              ? (_: unknown, row: T, index: number) => c.render!(row, index)
              : undefined,
          }))}
          dataSource={data}
          loading={loading}
          pagination={false}
          rowSelection={selectable
            ? {
                selectedRowKeys: selectedKeys ?? [],
                onChange: (keys) => onSelectedKeysChange!(keys.map(String)),
                columnWidth: 40,
              }
            : undefined}
          locale={{ emptyText }}
        />
      </div>
    </div>
  )
}
