import { useCallback, useState } from 'react'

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
