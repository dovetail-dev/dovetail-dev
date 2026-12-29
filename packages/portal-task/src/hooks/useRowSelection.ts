import { useCallback, useState } from 'react'

/** 行选择状态（配合 DataTable 受控选择） */
export function useRowSelection<T>() {
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])
  const [selectedRows, setSelectedRows] = useState<T[]>([])
  const clear = useCallback(() => {
    setSelectedKeys([])
    setSelectedRows([])
  }, [])
  return { selectedKeys, setSelectedKeys, selectedRows, setSelectedRows, clear }
}
