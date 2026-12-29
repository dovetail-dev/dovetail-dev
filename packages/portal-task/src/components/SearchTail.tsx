import { Button, ToolbarSpacer } from '@dovetail-dev/ui'
import type { ReactNode } from 'react'

/** 搜索行标准尾部：查询 / 重置 / 弹簧 / TOTAL */
export function SearchTail({
  children,
  onSearch,
  onReset,
}: {
  children?: ReactNode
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
      {children}
    </>
  )
}
