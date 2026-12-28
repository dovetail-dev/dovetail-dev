import { Dropdown as AntDropdown } from 'antd'
import type { ReactNode } from 'react'

export interface MenuItem {
  key: string
  label: ReactNode
  onSelect?: () => void
  danger?: boolean
  disabled?: boolean
}

/** 下拉菜单：antd Dropdown 封装。 */
export function Dropdown({ trigger, items }: { trigger: ReactNode; items: MenuItem[] }) {
  return (
    <AntDropdown
      trigger={['click']}
      placement="bottomRight"
      menu={{
        items: items.map((item) => ({
          key: item.key,
          label: item.label,
          danger: item.danger,
          disabled: item.disabled,
        })),
        onClick: ({ key }) => items.find((it) => it.key === key)?.onSelect?.(),
      }}
    >
      {trigger}
    </AntDropdown>
  )
}
