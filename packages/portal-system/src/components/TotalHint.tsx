/** 搜索行右侧 TOTAL 提示（含已选数量） */
export function TotalHint({ total, selected }: { total: number; selected?: number }) {
  return (
    <span className="dt-total-hint dt-sys-total">
      <span>TOTAL {total}</span>
      {selected ? <span> · 已选 {selected}</span> : null}
    </span>
  )
}
