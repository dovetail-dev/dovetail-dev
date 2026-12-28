import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { Button, Badge, Card, Spinner } from './components'
import { DataTable, type Column } from './DataTable'
import { DovetailProvider } from './theme'

describe('Button', () => {
  it('loading 时禁用并显示 spinner', () => {
    render(<Button loading>保存</Button>)
    expect(screen.getByRole('button')).toBeDisabled()
    expect(document.querySelector('.ant-btn-loading')).toBeInTheDocument()
  })

  it('variant 映射 antd 类型', () => {
    render(<Button variant="danger">删除</Button>)
    const btn = screen.getByRole('button')
    expect(btn.className).toContain('ant-btn-dangerous')
  })
})

describe('Badge', () => {
  it('渲染 antd Tag', () => {
    render(<Badge type="danger">已禁用</Badge>)
    const tag = screen.getByText('已禁用')
    expect(tag.className).toContain('ant-tag')
    expect(tag.className).toContain('ant-tag-red')
  })
})

describe('Card', () => {
  it('渲染标题', () => {
    render(<Card title="概览">内容</Card>)
    expect(screen.getByText('概览')).toBeInTheDocument()
    expect(screen.getByText('内容')).toBeInTheDocument()
  })
})

interface Row {
  id: string
  name: string
}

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
      <DataTable
        data={data}
        columns={columns}
        rowKey={(r) => r.id}
        selectedKeys={keys}
        onSelectedKeysChange={setKeys}
      />
    </div>
  )
}

describe('DataTable', () => {
  it('渲染行数据', () => {
    render(<DataTableHarness />)
    expect(screen.getByText('张三')).toBeInTheDocument()
    expect(screen.getByText('李四')).toBeInTheDocument()
  })

  it('全选触发受控回调', async () => {
    const user = userEvent.setup()
    render(<DataTableHarness />)
    const checkboxes = document.querySelectorAll('input[type="checkbox"]')
    // 第一列是表头全选
    await user.click(checkboxes[0])
    expect(screen.getByTestId('count')).toHaveTextContent('2')
  })
})

describe('DovetailProvider', () => {
  it('双端主题渲染并设置 target 属性', () => {
    render(
      <DovetailProvider target="ops">
        <Spinner />
      </DovetailProvider>,
    )
    expect(document.querySelector('.ant-spin')).toBeInTheDocument()
    expect(document.documentElement.dataset.dovetailTarget).toBe('ops')
  })
})
