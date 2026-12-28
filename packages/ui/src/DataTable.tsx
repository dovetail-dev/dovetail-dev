import { Table } from 'antd'
import type { ReactNode } from 'react'
import './components.css'

export interface Column<T> {
  key: string
  title: ReactNode
  render?: (row: T, index: number) => ReactNode
  width?: number | string
  ellipsis?: boolean
  align?: 'left' | 'center' | 'right'
}

export interface DataTableProps<T> {
  columns: Array<Column<T>>
  data: T[]
  rowKey: (row: T) => string
  loading?: boolean
  emptyText?: string
  /** 行选择：受控由宿主管理 */
  selectedKeys?: string[]
  onSelectedKeysChange?: (keys: string[]) => void
  /** 同时回传选中行对象（批量操作常用） */
  onSelectionChange?: (keys: string[], rows: T[]) => void
  toolbar?: ReactNode
  bordered?: boolean
  size?: 'small' | 'middle'
  /** 树形表格：数据行以 children 嵌套，默认展开全部 */
  tree?: boolean
  /** 树形展开行（受控）；不传时默认展开全部 */
  expandedRowKeys?: string[]
  /** 树形展开行变化回调 */
  onExpandedRowsChange?: (keys: string[]) => void
  /** 树形勾选不级联（对齐旧版 el-table 逐行勾选） */
  checkStrictly?: boolean
  /** 行点击（选中当前行等场景） */
  onRowClick?: (row: T) => void
  /** 行附加类名（高亮当前行等场景） */
  rowClassName?: (row: T) => string | undefined
}

export function DataTable<T>({
  columns,
  data,
  rowKey,
  loading,
  emptyText = '暂无数据',
  selectedKeys,
  onSelectedKeysChange,
  onSelectionChange,
  toolbar,
  bordered = true,
  size = 'small',
  tree = false,
  expandedRowKeys,
  onExpandedRowsChange,
  checkStrictly = false,
  onRowClick,
  rowClassName,
}: DataTableProps<T>) {
  const selectable = Boolean(onSelectedKeysChange)
  return (
    <div className="dt-dtable">
      {toolbar && <div className="dt-dtable-toolbar">{toolbar}</div>}
      <div className="dt-dtable-body">
        <Table<T>
          size={size}
          bordered={bordered}
          rowKey={rowKey}
          columns={columns.map((c) => ({
            key: c.key,
            dataIndex: c.key,
            title: c.title,
            width: c.width,
            ellipsis: c.ellipsis,
            align: c.align,
            render: c.render ? (_: unknown, row: T, index: number) => c.render!(row, index) : undefined,
          }))}
          dataSource={data}
          loading={loading}
          pagination={false}
          rowSelection={
            selectable
              ? {
                  selectedRowKeys: selectedKeys ?? [],
                  onChange: (keys, rows) => {
                    const next = keys.map(String)
                    onSelectedKeysChange?.(next)
                    onSelectionChange?.(next, rows as T[])
                  },
                  columnWidth: 42,
                  checkStrictly,
                }
              : undefined
          }
          locale={{ emptyText }}
          expandable={
            tree
              ? {
                  ...(expandedRowKeys !== undefined
                    ? { expandedRowKeys }
                    : { defaultExpandAllRows: true }),
                  onExpandedRowsChange: (keys) => onExpandedRowsChange?.(keys.map(String)),
                  indentSize: 20,
                }
              : undefined
          }
          rowClassName={rowClassName ? (row) => rowClassName(row) ?? '' : undefined}
          onRow={
            onRowClick
              ? (row) => ({ onClick: () => onRowClick(row), style: { cursor: 'pointer' } })
              : undefined
          }
        />
      </div>
    </div>
  )
}
