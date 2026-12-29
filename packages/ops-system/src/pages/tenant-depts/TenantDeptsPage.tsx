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
  type TreeSelectOption,
} from '@dovetail-dev/ui'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { TenantSelect } from '../../components/TenantSelect'
import { TotalHint } from '../../components/TotalHint'
import { useRowSelection } from '../../hooks/useRowSelection'
import { useTenants } from '../../hooks/useTenants'
import { errorMessage, previewLabels, skippedText } from '../../utils/format'
import { countTree, excludeSubtree, filterTree, toTreeNodes } from '../../utils/tree'
import type { BatchSkippedItem, PageData, TenantDeptItem, TenantUserItem } from '../../types'

interface DeptForm {
  name: string
  parent_id: string | null
  leader_id: string | null
  sort: number
}

const EMPTY_FORM: DeptForm = { name: '', parent_id: null, leader_id: null, sort: 0 }

export function TenantDeptsPage() {
  const { api, auth, notify, confirm } = useDovetail()
  const canCreate = auth.hasPermission('ops:tenant-dept:create')
  const canUpdate = auth.hasPermission('ops:tenant-dept:update')
  const canDelete = auth.hasPermission('ops:tenant-dept:delete')
  const canBatch = canUpdate || canDelete
  const canRowAction = auth.hasAnyPermission(
    'ops:tenant-dept:create',
    'ops:tenant-dept:update',
    'ops:tenant-dept:delete',
  )

  const { tenants, tenantId, setTenantId, defaultTenantId } = useTenants()
  const [rows, setRows] = useState<TenantDeptItem[]>([])
  const [loading, setLoading] = useState(false)
  const [batching, setBatching] = useState(false)
  const [filterText, setFilterText] = useState('')
  const [tick, setTick] = useState(0)
  const { selectedKeys, setSelectedKeys, selectedRows, setSelectedRows, clear } =
    useRowSelection<TenantDeptItem>()

  const [userOptions, setUserOptions] = useState<TenantUserItem[]>([])
  const [treeOptions, setTreeOptions] = useState<TreeSelectOption[]>([])
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<DeptForm>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    if (!tenantId) {
      setRows([])
      setUserOptions([])
      return
    }
    setLoading(true)
    api
      .get<TenantDeptItem[]>('api/v1/tenant-departments/tree', { tenant_id: tenantId })
      .then((data) => setRows(data || []))
      .catch((err) => notify(errorMessage(err), 'error'))
      .finally(() => setLoading(false))
  }, [api, tenantId, tick, notify])

  useEffect(() => {
    if (!tenantId) {
      setUserOptions([])
      return
    }
    api
      .get<PageData<TenantUserItem>>('api/v1/tenant-users', {
        tenant_id: tenantId,
        page_no: 1,
        page_size: 200,
      })
      .then((data) => setUserOptions(data.items || []))
      .catch(() => setUserOptions([]))
  }, [api, tenantId, tick])

  const filteredRows = useMemo(() => filterTree(rows, filterText.trim()), [rows, filterText])
  const totalCount = useMemo(() => countTree(rows), [rows])

  function onTenantChange(id: string) {
    clear()
    setTenantId(id)
  }

  function resetFilters() {
    setFilterText('')
    clear()
    if (tenantId !== defaultTenantId) {
      setTenantId(defaultTenantId)
    } else {
      reload()
    }
  }

  function openCreate(parentId: string | null = null) {
    setEditingId(null)
    setForm({ ...EMPTY_FORM, parent_id: parentId })
    setTreeOptions(toTreeNodes(rows, '无（顶级部门）'))
    setDialogOpen(true)
  }

  function openEdit(row: TenantDeptItem) {
    setEditingId(row.id)
    setForm({
      name: row.name,
      parent_id: row.parent_id ?? '',
      leader_id: row.leader_id ?? '',
      sort: row.sort,
    })
    setTreeOptions(toTreeNodes(excludeSubtree(rows, row.id), '无（顶级部门）'))
    setDialogOpen(true)
  }

  async function save() {
    if (!form.name.trim()) {
      notify('请填写部门名称', 'warning')
      return
    }
    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        parent_id: form.parent_id || null,
        leader_id: form.leader_id || null,
        sort: form.sort ?? 0,
      }
      if (editingId) {
        await api.put(`api/v1/tenant-departments/${editingId}`, payload, { tenant_id: tenantId })
      } else {
        await api.post('api/v1/tenant-departments', payload, { tenant_id: tenantId })
      }
      notify('保存成功', 'success')
      setDialogOpen(false)
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  async function remove(row: TenantDeptItem) {
    const ok = await confirm({
      title: '删除部门',
      message: `确定删除部门「${row.name}」吗？若存在子部门、启用用户或岗位将被阻止。`,
      danger: true,
    })
    if (!ok) return
    try {
      await api.delete(`api/v1/tenant-departments/${row.id}`, { tenant_id: tenantId })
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
    const preview = previewLabels(selectedRows)
    const tip =
      next === 'delete'
        ? `将删除「${preview}」等 ${ids.length} 个部门；存在子部门、启用用户或岗位的会跳过，请按层级由下往上操作。确认继续？`
        : `将${action}「${preview}」等 ${ids.length} 个部门，确认继续？`
    const ok = await confirm({ title: `批量${action}部门`, message: tip, danger: next === 'delete' })
    if (!ok) return
    setBatching(true)
    try {
      let count = 0
      let skipped: BatchSkippedItem[] = []
      if (next === 'delete') {
        const result = await api.post<{ deleted: number; skipped: BatchSkippedItem[] }>(
          'api/v1/tenant-departments/batch-delete',
          { ids },
          { tenant_id: tenantId },
        )
        count = result.deleted
        skipped = result.skipped || []
      } else {
        const result = await api.post<{ updated: number; skipped: BatchSkippedItem[] }>(
          'api/v1/tenant-departments/batch-status',
          { ids, status: next },
          { tenant_id: tenantId },
        )
        count = result.updated
        skipped = result.skipped || []
      }
      if (skipped.length) {
        notify(`已${action} ${count} 个部门，跳过 ${skipped.length} 个：${skippedText(skipped)}`, 'warning')
      } else {
        notify(`已${action} ${count} 个部门`, 'success')
      }
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setBatching(false)
    }
  }

  const columns = useMemo<Array<Column<TenantDeptItem>>>(() => {
    const list: Array<Column<TenantDeptItem>> = [
      { key: 'name', title: '部门名称', width: 220, render: (r) => r.name },
      { key: 'leader_name', title: '负责人', width: 120, render: (r) => r.leader_name || '—' },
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
  }, [canRowAction, canCreate, canUpdate, canDelete])

  return (
    <PagePanel
      search={
        <>
          <TenantSelect tenants={tenants} value={tenantId} onChange={onTenantChange} />
          <TextInput value={filterText} onChange={setFilterText} placeholder="搜索部门名称" width={240} />
          <Button onClick={resetFilters}>重置</Button>
          <ToolbarSpacer />
          <TotalHint total={totalCount} selected={selectedRows.length} />
        </>
      }
      toolbar={
        <>
          {canCreate && (
            <Button variant="primary" disabled={!tenantId} onClick={() => openCreate()}>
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
        checkStrictly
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
        <FormField label="部门名称" required>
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
            onChange={(v) => setForm((f) => ({ ...f, parent_id: v }))}
            treeData={treeOptions}
            placeholder="不选则为顶级部门"
          />
        </FormField>
        <FormField label="部门负责人">
          <SelectInput
            value={form.leader_id ?? ''}
            onChange={(v) => setForm((f) => ({ ...f, leader_id: v ? String(v) : null }))}
            options={userOptions.map((user) => ({
              label: `${user.real_name} (${user.username})`,
              value: user.id,
            }))}
            placeholder="可选"
            width="100%"
            showSearch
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

export default TenantDeptsPage
