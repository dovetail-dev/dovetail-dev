import { SelectInput } from '@dovetail-dev/ui'
import type { TenantItem } from '../types'

/** 租户下拉（搜索行首列共用） */
export function TenantSelect({
  tenants,
  value,
  onChange,
  width = 180,
}: {
  tenants: TenantItem[]
  value: string
  onChange: (id: string) => void
  width?: number
}) {
  return (
    <SelectInput
      value={value}
      onChange={(next) => onChange(typeof next === 'string' ? next : '')}
      options={tenants.map((item) => ({ label: item.name, value: item.id }))}
      placeholder="选择租户"
      width={width}
      allowClear={false}
      showSearch
    />
  )
}
