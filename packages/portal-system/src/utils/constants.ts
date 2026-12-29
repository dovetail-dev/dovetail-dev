import type { Option } from '@dovetail-dev/ui'

export const SCOPE_LABELS: Record<string, string> = {
  self: '本人',
  team: '本团队',
  dept: '本部门',
  tenant: '本租户',
}

export const STATUS_OPTIONS: Option[] = [
  { label: '启用', value: 'active' },
  { label: '禁用', value: 'disabled' },
]
