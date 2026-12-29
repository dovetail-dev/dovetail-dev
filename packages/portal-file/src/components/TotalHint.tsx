import type { ReactNode } from 'react'

export function TotalHint({ children }: { children: ReactNode }) {
  return <span className="dt-total-hint dt-file-total">{children}</span>
}
