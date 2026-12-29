import type { ReactNode } from 'react'

/** 搜索行右侧 TOTAL 提示 */
export function TotalHint({ children }: { children: ReactNode }) {
  return <span className="dt-total-hint dt-task-total">{children}</span>
}
