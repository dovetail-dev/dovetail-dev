import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { Button, Badge, Input } from './components'
import { DataTable, type Column } from './DataTable'
import { FormDrawer } from './Drawer'
import { z } from 'zod'

describe('Button', () => {
  it('loading 时禁用并显示 spinner', () => {
    const { container } = render(<Button loading>保存</Button>)
    expect(screen.getByRole('button')).toBeDisabled()
    expect(container.querySelector('.dt-spinner')).toBeInTheDocument()
  })
})

describe('Badge', () => {
  it('渲染类型样式', () => {
    render(<Badge type="danger">已禁用</Badge>)
    expect(screen.getByText('已禁用')).toHaveClass('dt-badge-danger')
  })
})

interface Row { id: string; name: string }

function DataTableHarness() {
  const [keys, setKeys] = useState<string[]>([])
  const columns: Array<Column<Row>> = [
    { key: 'name', title: '名称' },
    { key: 'id', title: 'ID' },
  ]
  const data: Row[] = [
    { id: '1', name: '张三' },
    { id: '2', name: '李四' },
  ]
  return (
    <div>
      <span data-testid="count">{keys.length}</span>
      <DataTable data={data} columns={columns} rowKey={(r) => r.id} selectedKeys={keys} onSelectedKeysChange={setKeys} />
    </div>
  )
}

describe('DataTable', () => {
  it('渲染行数据', () => {
    render(<DataTableHarness />)
    expect(screen.getByText('张三')).toBeInTheDocument()
    expect(screen.getByText('李四')).toBeInTheDocument()
  })

  it('勾选与全选', async () => {
    const user = userEvent.setup()
    render(<DataTableHarness />)
    await user.click(screen.getByLabelText('全选'))
    expect(screen.getByTestId('count')).toHaveTextContent('2')
    await user.click(screen.getByLabelText('选择第 1 行'))
    expect(screen.getByTestId('count')).toHaveTextContent('1')
  })
})

const formSchema = z.object({
  name: z.string().min(2, '名称至少 2 个字符'),
})

function FormDrawerHarness({ onSubmit }: { onSubmit: (v: { name: string }) => void }) {
  const [open, setOpen] = useState(true)
  if (!open) return <div data-testid="closed">closed</div>
  return (
    <FormDrawer
      open={open}
      title="新建用户"
      schema={formSchema}
      defaultValues={{ name: '' }}
      onSubmit={onSubmit}
      onClose={() => setOpen(false)}
      fields={(form) => (
        <Input
          label="名称"
          {...form.register('name')}
          error={form.formState.errors.name?.message}
        />
      )}
    />
  )
}

describe('FormDrawer', () => {
  it('校验不通过时不提交并显示错误', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(<FormDrawerHarness onSubmit={onSubmit} />)
    await user.click(screen.getByText('保存'))
    expect(await screen.findByText('名称至少 2 个字符')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('合法输入触发提交并关闭', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(<FormDrawerHarness onSubmit={onSubmit} />)
    await user.type(screen.getByLabelText('名称'), '张三丰')
    await user.click(screen.getByText('保存'))
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ name: '张三丰' }))
    expect(screen.getByTestId('closed')).toBeInTheDocument()
  })
})
