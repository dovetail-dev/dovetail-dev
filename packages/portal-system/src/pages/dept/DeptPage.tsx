import { useDovetail } from '@dovetail-dev/core'
import {
  Button,
  DataTable,
  FormField,
  ModalDialog,
  NumberInput,
  PagePanel,
  SelectInput,
  StatusDot,
  TextInput,
  ToolbarSpacer,
  TreeSelectInput,
  type Column,
} from '@dovetail-dev/ui'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { TotalHint } from '../../components/TotalHint'
import { errorMessage, skippedText, summarize } from '../../utils/format'
import { excludeDeptSubtree, toDeptSelectTree } from '../../utils/dept'
import type {
  BatchDeleteResult,
  BatchSkipped,
  BatchStatusResult,
  DeptItem,
  DeptPayload,
  UserItem,
} from '../../types'

interface DeptForm {
  name: string
  parent_id: string | null
  leader_id: string | null
  sort: number
}

const EMPTY_FORM: DeptForm = { name: '', parent_id: null, leader_id: null, sort: 0 }

function filterTree(items: DeptItem[], keyword: string): DeptItem[] {
  if (!keyword) return items
  const out: DeptItem[] = []
  for (const item of items) {
    const children = item.children?.length ? filterTree(item.children, keyword) : []
    if (item.name.includes(keyword) || children.length) out.push({ ...item, children })
  }
  return out
}

function countAll(items: DeptItem[]): number {
  return items.reduce((sum, item) => sum + 1 + countAll(item.children ?? []), 0)
}

export function DeptPage() {
  const { api, auth, notify, confirm } = useDovetail()
  const canCreate = auth.hasPermission('system:dept:create')
  const canUpdate = auth.hasPermission('system:dept:update')
  const canDelete = auth.hasPermission('system:dept:delete')
  const canBatch = canUpdate || canDelete
  const canRowAction = auth.hasAnyPermission('system:dept:create', 'system:dept:update', 'system:dept:delete')

  const [rows, setRows] = useState<DeptItem[]>([])
  const [loading, setLoading] = useState(false)
  const [batching, setBatching] = useState(false)
  const [filterText, setFilterText] = useState('')
  const [tick, setTick] = useState(0)
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])
  const [selectedRows, setSelectedRows] = useState<DeptItem[]>([])
  const [users, setUsers] = useState<UserItem[]>([])

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<DeptForm>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [treeOptions, setTreeOptions] = useState<ReturnType<typeof toDeptSelectTree>>([])

  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    setLoading(true)
    api
      .get<DeptItem[]>('api/v1/departments/tree')
      .then((tree) => setRows(tree || []))
      .catch((err) => notify(errorMessage(err), 'error'))
      .finally(() => setLoading(false))
  }, [api, tick, notify])

  useEffect(() => {
    api
      .get<{ items: UserItem[] }>('api/v1/users', { page_no: 1, page_size: 200 })
      .then((data) => setUsers(data.items || []))
      .catch(() => setUsers([]))
  }, [api])

  function clearSelection() {
    setSelectedKeys([])
    setSelectedRows([])
  }

  function openCreate(parentId: string | null = null) {
    setEditingId(null)
    setForm({ name: '', parent_id: parentId, leader_id: null, sort: 0 })
    setTreeOptions(toDeptSelectTree(rows))
    setDialogOpen(true)
  }

  function openEdit(row: DeptItem) {
    setEditingId(row.id)
    setForm({
      name: row.name,
      parent_id: row.parent_id ?? '',
      leader_id: row.leader_id ?? '',
      sort: row.sort,
    })
    setTreeOptions(toDeptSelectTree(excludeDeptSubtree(rows, row.id)))
    setDialogOpen(true)
  }

  async function save() {
    if (!form.name.trim()) {
      notify('请填写部门名称', 'warning')
      return
    }
    setSaving(true)
    try {
      const payload: DeptPayload = {
        name: form.name.trim(),
        parent_id: form.parent_id || null,
        leader_id: form.leader_id || null,
        sort: form.sort ?? 0,
      }
      if (editingId) await api.put(`api/v1/departments/${editingId}`, payload)
      else await api.post('api/v1/departments', payload)
      notify('保存成功', 'success')
      setDialogOpen(false)
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  async function remove(row: DeptItem) {
    const ok = await confirm({
      title: '删除部门',
      message: `确定删除部门「${row.name}」吗？若存在子部门或启用用户将被阻止。`,
      danger: true,
    })
    if (!ok) return
    try {
      await api.delete(`api/v1/departments/${row.id}`)
      notify('部门已删除', 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  async function batchAction(next: 'active' | 'disabled' | 'delete') {
    const ids = selectedRows.map((row) => row.id)
    if (!ids.length) {
      notify('请先勾选部门', 'warning')
      return
    }
    const action = next === 'active' ? '启用' : next === 'disabled' ? '停用' : '删除'
    const preview = summarize(selectedRows)
    const tip =
      next === 'delete'
        ? `将删除「${preview}」等 ${ids.length} 个部门；存在子部门、启用用户或岗位的会跳过，请按层级由下往上操作。确认继续？`
        : next === 'disabled'
          ? `将停用「${preview}」等 ${ids.length} 个部门，确认继续？`
          : `将启用「${preview}」等 ${ids.length} 个部门，确认继续？`
    const ok = await confirm({ title: `批量${action}部门`, message: tip, danger: next === 'delete' })
    if (!ok) return
    setBatching(true)
    try {
      let count = 0
      let skipped: BatchSkipped[] = []
      if (next === 'delete') {
        const result = await api.post<BatchDeleteResult>('api/v1/departments/batch-delete', { ids })
        count = result.deleted ?? 0
        skipped = result.skipped || []
      } else {
        const result = await api.post<BatchStatusResult>('api/v1/departments/batch-status', {
          ids,
          status: next,
        })
        count = result.updated ?? 0
        skipped = result.skipped || []
      }
      if (skipped.length)
        notify(`已${action} ${count} 个部门，跳过 ${skipped.length} 个：${skippedText(skipped)}`, 'warning')
      else notify(`已${action} ${count} 个部门`, 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setBatching(false)
      clearSelection()
    }
  }

  const filteredRows = useMemo(() => filterTree(rows, filterText.trim()), [rows, filterText])
  const totalCount = useMemo(() => countAll(rows), [rows])

  const columns = useMemo<Array<Column<DeptItem>>>(() => {
    const list: Array<Column<DeptItem>> = [
      { key: 'name', title: '部门名称', width: 260, render: (r) => r.name },
      { key: 'leader_name', title: '负责人', width: 130, render: (r) => r.leader_name || '—' },
      {
        key: 'user_count',
        title: '启用用户',
        width: 100,
        align: 'right',
        render: (r) => <span className="dt-mono">{r.user_count}</span>,
      },
      {
        key: 'position_count',
        title: '岗位数',
        width: 90,
        align: 'right',
        render: (r) => <span className="dt-mono">{r.position_count}</span>,
      },
      { key: 'sort', title: '排序', width: 80, align: 'right', render: (r) => r.sort },
      {
        key: 'status',
        title: '状态',
        width: 90,
        render: (r) => (
          <>
            <StatusDot status={r.status} />
            {r.status === 'active' ? '启用' : '停用'}
          </>
        ),
      },
    ]
    if (canRowAction) {
      list.push({
        key: 'actions',
        title: '操作',
        width: 200,
        render: (r) => (
          <>
            {canCreate && (
              <Button variant="link" size="sm" onClick={() => openCreate(r.id)}>
                新增下级
              </Button>
            )}
            {canUpdate && (
              <Button variant="link" size="sm" onClick={() => openEdit(r)}>
                编辑
              </Button>
            )}
            {canDelete && (
              <Button variant="link" size="sm" onClick={() => void remove(r)}>
                删除
              </Button>
            )}
          </>
        ),
      })
    }
    return list
  }, [canRowAction, canCreate, canUpdate, canDelete, rows])

  const userOptions = users.map((u) => ({ label: `${u.real_name} (${u.username})`, value: u.id }))

  return (
    <PagePanel
      search={
        <>
          <TextInput value={filterText} onChange={setFilterText} placeholder="搜索部门名称" width={240} />
          <Button onClick={() => setFilterText('')}>重置</Button>
          <ToolbarSpacer />
          <TotalHint total={totalCount} selected={selectedRows.length} />
        </>
      }
      toolbar={
        <>
          {canCreate && (
            <Button variant="primary" onClick={() => openCreate()}>
              新增部门
            </Button>
          )}
          {canUpdate && (
            <Button
              disabled={!selectedRows.length}
              loading={batching}
              onClick={() => void batchAction('active')}
            >
              批量启用
            </Button>
          )}
          {canUpdate && (
            <Button
              disabled={!selectedRows.length}
              loading={batching}
              onClick={() => void batchAction('disabled')}
            >
              批量停用
            </Button>
          )}
          {canDelete && (
            <Button
              variant="danger"
              disabled={!selectedRows.length}
              loading={batching}
              onClick={() => void batchAction('delete')}
            >
              批量删除
            </Button>
          )}
        </>
      }
    >
      <DataTable
        columns={columns}
        data={filteredRows}
        rowKey={(r) => r.id}
        loading={loading}
        tree
        selectedKeys={canBatch ? selectedKeys : undefined}
        onSelectedKeysChange={canBatch ? setSelectedKeys : undefined}
        onSelectionChange={
          canBatch
            ? (keys, selected) => {
                setSelectedKeys(keys)
                setSelectedRows(selected)
              }
            : undefined
        }
        emptyText="暂无部门"
      />

      <ModalDialog
        open={dialogOpen}
        title={editingId ? '编辑部门' : '新增部门'}
        width={500}
        loading={saving}
        onClose={() => setDialogOpen(false)}
        onOk={() => void save()}
      >
        <FormField label="部门名称">
          <TextInput
            value={form.name}
            onChange={(v) => setForm((f) => ({ ...f, name: v }))}
            placeholder="如：研发中心"
            width="100%"
            allowClear={false}
          />
        </FormField>
        <FormField label="上级部门">
          <TreeSelectInput
            value={form.parent_id}
            treeData={treeOptions}
            placeholder="不选则为顶级部门"
            onChange={(v) => setForm((f) => ({ ...f, parent_id: v }))}
          />
        </FormField>
        <FormField label="部门负责人">
          <SelectInput
            value={form.leader_id ?? ''}
            onChange={(v) => setForm((f) => ({ ...f, leader_id: String(v || '') || null }))}
            placeholder="可选"
            width="100%"
            showSearch
            options={userOptions}
          />
        </FormField>
        <FormField label="排序">
          <NumberInput
            value={form.sort}
            onChange={(v) => setForm((f) => ({ ...f, sort: v ?? 0 }))}
            min={0}
            max={9999}
          />
        </FormField>
      </ModalDialog>
    </PagePanel>
  )
}

export default DeptPage
