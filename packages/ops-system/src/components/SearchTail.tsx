import { Button, ToolbarSpacer } from '@dovetail-dev/ui'
import { TotalHint } from './TotalHint'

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
