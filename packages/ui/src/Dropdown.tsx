import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import type { ReactNode } from 'react'

export interface MenuItem {
  key: string
  label: ReactNode
  onSelect?: () => void
  danger?: boolean
  disabled?: boolean
}

/** 下拉菜单：Radix 行为 + dt-menu 样式。 */
export function Dropdown({ trigger, items }: { trigger: ReactNode; items: MenuItem[] }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="dt-menu-content" align="end" sideOffset={4}>
          {items.map((item) => (
            <DropdownMenu.Item
              key={item.key}
              disabled={item.disabled}
              onSelect={() => item.onSelect?.()}
              className={`dt-menu-item ${item.danger ? 'dt-menu-item-danger' : ''}`}
            >
              {item.label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
