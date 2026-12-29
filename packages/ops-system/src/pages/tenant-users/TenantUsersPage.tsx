import { useDovetail } from '@dovetail-dev/core'
import {
  Button,
  DataTable,
  FormField,
  ModalDialog,
  PagePanel,
  SelectInput,
  StatusDot,
  TagBox,
  TextInput,
  ToolbarSpacer,
  TreeSelectInput,
  type Column,
  type TreeSelectOption,
} from '@dovetail-dev/ui'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { DeptTree } from '../../components/DeptTree'
import { Pager } from '../../components/Pager'
import { TenantSelect } from '../../components/TenantSelect'
import { TotalHint } from '../../components/TotalHint'
import { useRowSelection } from '../../hooks/useRowSelection'
import { useTenants } from '../../hooks/useTenants'
import { USER_STATUS_OPTIONS } from '../../utils/constants'
import { errorMessage, previewLabels, skippedText } from '../../utils/format'
import { toTreeNodes } from '../../utils/tree'
import type {
  BatchSkippedItem,
  PageData,
  TenantDeptNode,
  TenantPositionOption,
  TenantRoleOption,
  TenantUserItem,
} from '../../types'

interface UserForm {
  username: string
  password: string
  real_name: string
  phone: string
  email: string
  dept_id: string | null
  position_id: string | null
  role_ids: string[]
}

const EMPTY_FORM: UserForm = {
  username: '',
  password: '',
  real_name: '',
  phone: '',
  email: '',
  dept_id: null,
  position_id: null,
  role_ids: [],
}

export function TenantUsersPage() {
  const { api, auth, notify, confirm } = useDovetail()
  const canCreate = auth.hasPermission('ops:tenant-user:create')
  const canUpdate = auth.hasPermission('ops:tenant-user:update')
  const canDelete = auth.hasPermission('ops:tenant-user:delete')
  const canBatch = canUpdate || canDelete
  const canRowAction = auth.hasAnyPermission('ops:tenant-user:update', 'ops:tenant-user:delete')

  const { tenants, tenantId, setTenantId, defaultTenantId } = useTenants()
  const [rows, setRows] = useState<TenantUserItem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [batching, setBatching] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [status, setStatus] = useState('')
  const [deptId, setDeptId] = useState<string | null>(null)
  const [applied, setApplied] = useState({
    page: 1,
    size: 20,
    keyword: '',
    status: '',
    deptId: null as string | null,
  })
  const [tick, setTick] = useState(0)
  const { selectedKeys, setSelectedKeys, selectedRows, setSelectedRows, clear } =
    useRowSelection<TenantUserItem>()

  const [roleOptions, setRoleOptions] = useState<TenantRoleOption[]>([])
  const [deptTreeOptions, setDeptTreeOptions] = useState<TreeSelectOption[]>([])
  const [positionOptions, setPositionOptions] = useState<TenantPositionOption[]>([])

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<UserForm>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    if (!tenantId) {
      setRoleOptions([])
      setDeptTreeOptions([])
      return
    }
    api
      .get<TenantRoleOption[]>('api/v1/tenant-users/roles', { tenant_id: tenantId })
      .then((data) => setRoleOptions(data || []))
      .catch(() => setRoleOptions([]))
    api
      .get<TenantDeptNode[]>('api/v1/tenant-users/dept-tree', { tenant_id: tenantId })
      .then((data) => setDeptTreeOptions(toTreeNodes(data || [])))
      .catch(() => setDeptTreeOptions([]))
  }, [api, tenantId])

  useEffect(() => {
    if (!tenantId) {
      setRows([])
      setTotal(0)
      return
    }
    setLoading(true)
    api
      .get<PageData<TenantUserItem>>('api/v1/tenant-users', {
        tenant_id: tenantId,
        page_no: applied.page,
        page_size: applied.size,
        keyword: applied.keyword || undefined,
        status: applied.status || undefined,
        dept_id: applied.deptId ?? undefined,
      })
      .then((data) => {
        setRows(data.items || [])
        setTotal(data.total || 0)
      })
      .catch((err) => notify(errorMessage(err), 'error'))
      .finally(() => setLoading(false))
  }, [api, tenantId, applied, tick, notify])

  function applyFilter(overrides: { deptId?: string | null; status?: string } = {}) {
    clear()
    const nextDept = overrides.deptId !== undefined ? overrides.deptId : deptId
    if (overrides.deptId !== undefined) setDeptId(overrides.deptId)
    const nextStatus = overrides.status !== undefined ? overrides.status : status
    if (overrides.status !== undefined) setStatus(overrides.status)
    setApplied({ page: 1, size: applied.size, keyword: keyword.trim(), status: nextStatus, deptId: nextDept })
  }

  function onTenantChange(id: string) {
    setTenantId(id)
    setDeptId(null)
    clear()
    setApplied((a) => ({ ...a, page: 1, deptId: null }))
  }

  function resetFilters() {
    setKeyword('')
    setStatus('')
    clear()
    if (tenantId !== defaultTenantId) {
      onTenantChange(defaultTenantId)
    } else {
      setApplied((a) => ({ ...a, page: 1, keyword: '', status: '' }))
    }
  }

  async function loadPositions(nextDeptId: string | null, keepPositionId?: string | null) {
    if (!tenantId) {
      setPositionOptions([])
      return
    }
    try {
      const list = await api.get<TenantPositionOption[]>('api/v1/tenant-users/position-options', {
        tenant_id: tenantId,
        dept_id: nextDeptId ?? undefined,
      })
      const items = list || []
      setPositionOptions(items)
      setForm((f) => {
        if (f.position_id && !items.some((item) => item.id === f.position_id)) {
          return { ...f, position_id: null }
        }
        if (keepPositionId) return { ...f, position_id: keepPositionId }
        return f
      })
    } catch {
      setPositionOptions([])
    }
  }

  function openCreate() {
    const admin = roleOptions.find((role) => role.code === 'tenant_admin')
    setEditingId(null)
    setForm({
      ...EMPTY_FORM,
      dept_id: deptId,
      role_ids: admin ? [admin.id] : [],
    })
    void loadPositions(deptId)
    setDialogOpen(true)
  }

  function openEdit(row: TenantUserItem) {
    setEditingId(row.id)
    setForm({
      username: row.username,
      password: '',
      real_name: row.real_name,
      phone: row.phone ?? '',
      email: row.email ?? '',
      dept_id: row.dept_id,
      position_id: row.position_id,
      role_ids: [...(row.role_ids || [])],
    })
    void loadPositions(row.dept_id, row.position_id)
    setDialogOpen(true)
  }

  function changeDept(nextDeptId: string | null) {
    setForm((f) => ({ ...f, dept_id: nextDeptId, position_id: null }))
    void loadPositions(nextDeptId)
  }

  async function save() {
    if (!form.real_name.trim()) {
      notify('请填写姓名', 'warning')
      return
    }
    if (!editingId && !form.username.trim()) {
      notify('请填写登录账号', 'warning')
      return
    }
    setSaving(true)
    try {
      if (editingId) {
        await api.put(
          `api/v1/tenant-users/${editingId}`,
          {
            real_name: form.real_name,
            phone: form.phone || undefined,
            email: form.email || undefined,
            dept_id: form.dept_id,
            position_id: form.position_id,
            role_ids: form.role_ids,
          },
          { tenant_id: tenantId },
        )
      } else {
        await api.post(
          'api/v1/tenant-users',
          {
            username: form.username,
            password: form.password || undefined,
            real_name: form.real_name,
            phone: form.phone || undefined,
            email: form.email || undefined,
            dept_id: form.dept_id,
            position_id: form.position_id,
            role_ids: form.role_ids,
          },
          { tenant_id: tenantId },
        )
      }
      notify('保存成功', 'success')
      setDialogOpen(false)
      setApplied((a) => ({ ...a, page: 1 }))
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  async function quickToggle(row: TenantUserItem) {
    const next = row.status === 'active' ? 'disabled' : 'active'
    const ok = await confirm({
      title: next === 'disabled' ? '禁用成员' : '启用成员',
      message: next === 'disabled' ? '禁用后该成员将无法登录当前租户，确认禁用？' : '确认启用该成员？',
      danger: next === 'disabled',
    })
    if (!ok) return
    try {
      await api.put(`api/v1/tenant-users/${row.id}`, { status: next }, { tenant_id: tenantId })
      notify('操作成功', 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  async function removeMember(row: TenantUserItem) {
    const ok = await confirm({
      title: '移除成员',
      message: `确认将「${row.username}」移出该租户？账号本身保留，仍可属于其他租户。`,
      danger: true,
    })
    if (!ok) return
    try {
      await api.delete(`api/v1/tenant-users/${row.id}`, { tenant_id: tenantId })
      notify('成员已移除', 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  async function batchAction(next: 'active' | 'disabled' | 'delete') {
    const ids = selectedRows.map((row) => row.id)
    if (!ids.length) {
      notify('请先勾选成员', 'warning')
      return
    }
    const action = next === 'active' ? '启用' : next === 'disabled' ? '停用' : '移除'
    const preview = previewLabels(selectedRows, 3)
    const tip =
      next === 'delete'
        ? `将「${preview}」等 ${ids.length} 个成员移出该租户，确认继续？`
        : `将${action}「${preview}」等 ${ids.length} 个成员，确认继续？`
    const ok = await confirm({ title: `批量${action}成员`, message: tip, danger: next === 'delete' })
    if (!ok) return
    setBatching(true)
    try {
      let count = 0
      let skipped: BatchSkippedItem[] = []
      if (next === 'delete') {
        const result = await api.post<{ deleted: number; skipped: BatchSkippedItem[] }>(
          'api/v1/tenant-users/batch-delete',
          { ids },
          { tenant_id: tenantId },
        )
        count = result.deleted
        skipped = result.skipped || []
      } else {
        const result = await api.post<{ updated: number; skipped: BatchSkippedItem[] }>(
          'api/v1/tenant-users/batch-status',
          { ids, status: next },
          { tenant_id: tenantId },
        )
        count = result.updated
        skipped = result.skipped || []
      }
      if (skipped.length) {
        notify(`已${action} ${count} 个成员，跳过 ${skipped.length} 个：${skippedText(skipped)}`, 'warning')
      } else {
        notify(`已${action} ${count} 个成员`, 'success')
      }
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setBatching(false)
    }
  }

  const columns = useMemo<Array<Column<TenantUserItem>>>(() => {
    const list: Array<Column<TenantUserItem>> = [
      {
        key: 'username',
        title: '账号',
        width: 130,
        render: (r) => <span className="dt-mono">{r.username}</span>,
      },
      { key: 'real_name', title: '姓名', width: 100, render: (r) => r.real_name },
      { key: 'dept_name', title: '部门', width: 120, render: (r) => r.dept_name || '—' },
      { key: 'position_name', title: '岗位', width: 120, render: (r) => r.position_name || '—' },
      { key: 'phone', title: '手机号', width: 130, render: (r) => r.phone || '—' },
      {
        key: 'roles',
        title: '角色',
        width: 160,
        render: (r) => (
          <>
            {(r.role_names || []).map((name) => (
              <TagBox key={name}>{name}</TagBox>
            ))}
            {!(r.role_names || []).length && '—'}
          </>
        ),
      },
      {
        key: 'data_scope',
        title: '数据范围',
        width: 100,
        render: (r) => <span className="dt-mono">{r.data_scope}</span>,
      },
      {
        key: 'status',
        title: '状态',
        width: 88,
        render: (r) => (
          <>
            <StatusDot status={r.status} />
            {r.status === 'active' ? '启用' : '禁用'}
          </>
        ),
      },
    ]
    if (canRowAction) {
      list.push({
        key: 'actions',
        title: '操作',
        width: 180,
        render: (r) => (
          <>
            {canUpdate && (
              <Button variant="link" size="sm" onClick={() => openEdit(r)}>
                编辑
              </Button>
            )}
            {canUpdate && (
              <Button variant="link" size="sm" onClick={() => void quickToggle(r)}>
                {r.status === 'active' ? '禁用' : '启用'}
              </Button>
            )}
            {canDelete && (
              <Button variant="link" size="sm" onClick={() => void removeMember(r)}>
                移除
              </Button>
            )}
          </>
        ),
      })
    }
    return list
  }, [canRowAction, canUpdate, canDelete])

  return (
    <PagePanel
      aside={
        <DeptTree
          key={tenantId}
          tenantId={tenantId}
          value={deptId}
          onChange={(id) => applyFilter({ deptId: id })}
        />
      }
      search={
        <>
          <TenantSelect tenants={tenants} value={tenantId} onChange={onTenantChange} />
          <TextInput
            value={keyword}
            onChange={setKeyword}
            placeholder="搜索账号 / 姓名 / 手机号"
            width={220}
            onEnter={() => applyFilter()}
          />
          <SelectInput
            value={status}
            onChange={(v) => applyFilter({ status: String(v ?? '') })}
            placeholder="状态"
            width={110}
            options={USER_STATUS_OPTIONS}
          />
          <Button variant="primary" onClick={() => applyFilter()}>
            查询
          </Button>
          <Button onClick={resetFilters}>重置</Button>
          <ToolbarSpacer />
          <TotalHint total={total} selected={selectedRows.length} />
        </>
      }
      toolbar={
        <>
          {canCreate && (
            <Button variant="primary" disabled={!tenantId} onClick={openCreate}>
              新增成员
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
              批量移除
            </Button>
          )}
        </>
      }
      footer={
        <Pager
          page={applied.page}
          size={applied.size}
          total={total}
          onChange={(page, size) => {
            clear()
            setApplied((a) => ({ ...a, page, size }))
          }}
        />
      }
    >
      <DataTable
        columns={columns}
        data={rows}
        rowKey={(r) => r.id}
        loading={loading}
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
        emptyText={tenantId ? '暂无成员' : '请先选择租户'}
      />

      <ModalDialog
        open={dialogOpen}
        title={editingId ? '编辑成员' : '新增成员'}
        width={540}
        loading={saving}
        onClose={() => setDialogOpen(false)}
        onOk={() => void save()}
      >
        {!editingId && (
          <>
            <FormField label="登录账号" required>
              <TextInput
                value={form.username}
                onChange={(v) => setForm((f) => ({ ...f, username: v }))}
                width="100%"
                allowClear={false}
              />
            </FormField>
            <FormField label="初始密码（新账号必填，邀请已有账号可留空）">
              <TextInput
                value={form.password}
                onChange={(v) => setForm((f) => ({ ...f, password: v }))}
                type="password"
                width="100%"
                allowClear={false}
              />
            </FormField>
          </>
        )}
        <FormField label="姓名" required>
          <TextInput
            value={form.real_name}
            onChange={(v) => setForm((f) => ({ ...f, real_name: v }))}
            width="100%"
            allowClear={false}
          />
        </FormField>
        <FormField label="所属部门">
          <TreeSelectInput
            value={form.dept_id}
            onChange={changeDept}
            treeData={deptTreeOptions}
            placeholder="请选择部门"
          />
        </FormField>
        <FormField label="岗位">
          <SelectInput
            value={form.position_id ?? ''}
            onChange={(v) => setForm((f) => ({ ...f, position_id: v ? String(v) : null }))}
            options={positionOptions.map((item) => ({
              label: `${item.name}${item.code ? ` · ${item.code}` : ''}`,
              value: item.id,
            }))}
            placeholder="按所属部门筛选"
            width="100%"
          />
        </FormField>
        <FormField label="手机号">
          <TextInput value={form.phone} onChange={(v) => setForm((f) => ({ ...f, phone: v }))} width="100%" />
        </FormField>
        <FormField label="邮箱">
          <TextInput value={form.email} onChange={(v) => setForm((f) => ({ ...f, email: v }))} width="100%" />
        </FormField>
        <FormField label="角色">
          <SelectInput
            value={form.role_ids}
            onChange={(v) => setForm((f) => ({ ...f, role_ids: Array.isArray(v) ? v : [] }))}
            options={roleOptions.map((role) => ({
              label: `${role.name} · ${role.data_scope}`,
              value: role.id,
            }))}
            mode="multiple"
            placeholder="可多选，权限取并集、数据范围取最大"
            width="100%"
          />
        </FormField>
      </ModalDialog>
    </PagePanel>
  )
}

export default TenantUsersPage
