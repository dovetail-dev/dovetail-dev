import { Dropdown as AntDropdown } from 'antd'
import type { ReactNode } from 'react'

export interface MenuItem {
  key: string
  label: ReactNode
  onSelect?: () => void
  danger?: boolean
  disabled?: boolean
}

export interface DropdownProps {
  trigger: ReactNode
  items: MenuItem[]
  /** 浮层相对触发点的偏移 [x, y]，用于避免贴边时溢出视口 */
  offset?: [number, number]
}

/** 下拉菜单：antd Dropdown 封装。 */
export function Dropdown({ trigger, items, offset }: DropdownProps) {
  return (
    <AntDropdown
      trigger={['click']}
      placement="bottomRight"
      align={offset ? { offset } : undefined}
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
