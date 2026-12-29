import { useDovetail } from '@dovetail-dev/core'
import {
  AlertBox,
  Button,
  DataTable,
  FormField,
  ModalDialog,
  PagePanel,
  SelectInput,
  TagBox,
  TextInput,
  ToolbarSpacer,
  TreeSelectInput,
  formatDateTime,
  type Column,
  type TreeSelectOption,
} from '@dovetail-dev/ui'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Pager } from '../../components/Pager'
import { TotalHint } from '../../components/TotalHint'
import { useRowSelection } from '../../hooks/useRowSelection'
import { downloadBlob } from '../../utils/download'
import { errorMessage, previewLabels } from '../../utils/format'
import { collectDeptIds, toTreeNodes } from '../../utils/tree'
import { PortalUserImportDialog } from './PortalUserImportDialog'
import type {
  BindingOptions,
  DeptOption,
  PageData,
  PortalUserBinding,
  PortalUserBindingPayload,
  PortalUserDetail,
  PortalUserItem,
  PositionOption,
  TenantItem,
} from '../../types'

interface EditBinding extends PortalUserBinding {
  original_dept_id: string | null
  original_position_id: string | null
  departments: DeptOption[]
  positions: PositionOption[]
}

interface UserForm {
  username: string
  password: string
  real_name: string
  phone: string
  email: string
}

const EMPTY_FORM: UserForm = { username: '', password: '', real_name: '', phone: '', email: '' }
const EMPTY_OPTIONS: BindingOptions = { roles: [], departments: [], positions: [] }

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

function positionsFor(
  departments: DeptOption[],
  positions: PositionOption[],
  deptId: string | null,
): PositionOption[] {
  if (!deptId) return positions
  const ids = collectDeptIds(departments, deptId)
  return positions.filter((p) => p.dept_id && ids.has(p.dept_id))
}

export function PortalUsersPage() {
  const { api, auth, notify, confirm } = useDovetail()
  const canCreate = auth.hasPermission('ops:portal-user:create')
  const canImport = auth.hasPermission('ops:portal-user:import')
  const canExport = auth.hasPermission('ops:portal-user:export')
  const canUpdate = auth.hasPermission('ops:portal-user:update')
  const canDelete = auth.hasPermission('ops:portal-user:delete')
  const canResetPwd = auth.hasPermission('ops:portal-user:reset-pwd')
  const canBind = auth.hasPermission('ops:portal-user:bind')
  const canUnbind = auth.hasPermission('ops:portal-user:unbind')
  const canBatch = canDelete || canExport
  const canRowAction = auth.hasAnyPermission(
    'ops:portal-user:update',
    'ops:portal-user:delete',
    'ops:portal-user:reset-pwd',
    'ops:portal-user:bind',
    'ops:portal-user:unbind',
  )

  const [rows, setRows] = useState<PortalUserItem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [batching, setBatching] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [applied, setApplied] = useState({ page: 1, size: 20, keyword: '' })
  const [tick, setTick] = useState(0)
  const { selectedKeys, setSelectedKeys, selectedRows, setSelectedRows, clear } =
    useRowSelection<PortalUserItem>()
  const [tenants, setTenants] = useState<TenantItem[]>([])

  const [importOpen, setImportOpen] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<UserForm>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [editBindings, setEditBindings] = useState<EditBinding[]>([])
  const [editBindingsLoading, setEditBindingsLoading] = useState(false)

  const [pwdTarget, setPwdTarget] = useState<PortalUserItem | null>(null)
  const [pwdValue, setPwdValue] = useState('')
  const [pwdSaving, setPwdSaving] = useState(false)

  const [detailVisible, setDetailVisible] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detail, setDetail] = useState<PortalUserDetail | null>(null)

  const [bindingOpen, setBindingOpen] = useState(false)
  const [bindingSaving, setBindingSaving] = useState(false)
  const [editingBindingId, setEditingBindingId] = useState<string | null>(null)
  const [bindingForm, setBindingForm] = useState<PortalUserBindingPayload>({
    tenant_id: '',
    role_ids: [],
    dept_id: null,
    position_id: null,
  })
  const [options, setOptions] = useState<BindingOptions>(EMPTY_OPTIONS)

  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    setLoading(true)
    api
      .get<PageData<PortalUserItem>>('api/v1/portal-users', {
        page_no: applied.page,
        page_size: applied.size,
        keyword: applied.keyword || undefined,
      })
      .then((data) => {
        setRows(data.items || [])
        setTotal(data.total || 0)
      })
      .catch((err) => notify(errorMessage(err), 'error'))
      .finally(() => setLoading(false))
  }, [api, applied, tick, notify])

  useEffect(() => {
    api
      .get<PageData<TenantItem>>('api/v1/tenants', { page_no: 1, page_size: 200 })
      .then((data) => setTenants((data.items || []).filter((item) => item.status === 'active')))
      .catch(() => setTenants([]))
  }, [api, tick])

  function applyFilter() {
    clear()
    setApplied((a) => ({ page: 1, size: a.size, keyword: keyword.trim() }))
  }

  function resetFilters() {
    setKeyword('')
    clear()
    setApplied((a) => ({ page: 1, size: a.size, keyword: '' }))
  }

  function onImportDone() {
    clear()
    setApplied((a) => ({ page: 1, size: a.size, keyword: a.keyword }))
    reload()
  }

  async function exportCsv(selected: boolean) {
    try {
      let blob: Blob
      let filename: string
      if (selected) {
        blob = await api.postBlob('api/v1/portal-users/export', { ids: selectedRows.map((row) => row.id) })
        filename = `门户用户_勾选_${today()}.csv`
      } else {
        blob = await api.getBlob('api/v1/portal-users/export', { keyword: applied.keyword || undefined })
        filename = `门户用户_${today()}.csv`
      }
      downloadBlob(blob, filename)
      notify('导出已开始', 'success')
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  async function batchDelete() {
    const ids = selectedRows.map((row) => row.id)
    if (!ids.length) {
      notify('请先勾选用户', 'warning')
      return
    }
    const names = previewLabels(selectedRows)
    const ok = await confirm({
      title: '批量删除全局用户',
      message: `将删除「${names}」共 ${ids.length} 个全局用户，同时解除其在所有租户的绑定、角色与部门负责人关联，账号与全部登录会话失效。确认继续？`,
      danger: true,
    })
    if (!ok) return
    setBatching(true)
    try {
      const result = await api.post<{ deleted: number; skipped: string[] }>(
        'api/v1/portal-users/batch-delete',
        { ids },
      )
      if (result.skipped?.length) {
        notify(`已删除 ${result.deleted} 个用户，跳过 ${result.skipped.length} 个`, 'warning')
      } else {
        notify(`已删除 ${result.deleted} 个用户`, 'success')
      }
      clear()
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setBatching(false)
    }
  }

  async function downloadTemplate() {
    try {
      const blob = await api.getBlob('api/v1/portal-users/import-template')
      downloadBlob(blob, '门户用户导入模板.csv')
      notify('模板已开始下载', 'success')
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  function openCreate() {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setDialogOpen(true)
  }

  async function openEdit(row: PortalUserItem) {
    setEditingId(row.id)
    setForm({
      username: row.username,
      password: '',
      real_name: row.real_name,
      phone: row.phone ?? '',
      email: row.email ?? '',
    })
    setEditBindings([])
    setDialogOpen(true)
    if (!canBind) return
    setEditBindingsLoading(true)
    try {
      const data = await api.get<PortalUserDetail>(`api/v1/portal-users/${row.id}`)
      const bindings = data.bindings || []
      const mapped = await Promise.all(
        bindings.map(async (binding): Promise<EditBinding> => {
          const opts = await api
            .get<BindingOptions>('api/v1/portal-users/binding-options', { tenant_id: binding.tenant_id })
            .catch((): BindingOptions => EMPTY_OPTIONS)
          return {
            ...binding,
            original_dept_id: binding.dept_id,
            original_position_id: binding.position_id,
            departments: opts.departments || [],
            positions: opts.positions || [],
          }
        }),
      )
      setEditBindings(mapped)
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setEditBindingsLoading(false)
    }
  }

  async function save() {
    if (!form.real_name.trim()) {
      notify('请填写姓名', 'warning')
      return
    }
    if (!editingId) {
      if (!form.username.trim()) {
        notify('请填写登录账号', 'warning')
        return
      }
      if (!form.password) {
        notify('请填写初始密码', 'warning')
        return
      }
    }
    setSaving(true)
    try {
      if (editingId) {
        await api.put(`api/v1/portal-users/${editingId}`, {
          real_name: form.real_name,
          phone: form.phone || undefined,
          email: form.email || undefined,
        })
        for (const binding of editBindings) {
          if (
            binding.dept_id === binding.original_dept_id &&
            binding.position_id === binding.original_position_id
          )
            continue
          await api.put(`api/v1/portal-users/${editingId}/bindings/${binding.id}`, {
            tenant_id: binding.tenant_id,
            role_ids: [...binding.role_ids],
            dept_id: binding.dept_id,
            position_id: binding.position_id,
          })
        }
      } else {
        await api.post('api/v1/portal-users', {
          username: form.username,
          password: form.password,
          real_name: form.real_name,
          phone: form.phone || undefined,
          email: form.email || undefined,
        })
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

  function openPwd(row: PortalUserItem) {
    setPwdTarget(row)
    setPwdValue('')
  }

  async function savePwd() {
    if (!pwdTarget) return
    if (pwdValue.length < 8) {
      notify('密码至少 8 位', 'warning')
      return
    }
    setPwdSaving(true)
    try {
      await api.post(`api/v1/portal-users/${pwdTarget.id}/reset-password`, { password: pwdValue })
      notify('密码已重置，请告知用户重新登录', 'success')
      setPwdTarget(null)
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setPwdSaving(false)
    }
  }

  async function removeUser(row: PortalUserItem) {
    const ok = await confirm({
      title: '删除全局用户',
      message: `删除「${row.username}」将同时解除其在 ${row.tenant_count} 个租户的绑定关系、角色与部门/岗位关联，账号与全部登录会话失效。确认删除？`,
      danger: true,
    })
    if (!ok) return
    try {
      await api.delete(`api/v1/portal-users/${row.id}`)
      notify('用户已删除，全部绑定已解除', 'success')
      clear()
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  async function refreshDetail(id: string) {
    try {
      const data = await api.get<PortalUserDetail>(`api/v1/portal-users/${id}`)
      setDetail(data)
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  async function openDetail(row: PortalUserItem) {
    setDetail(null)
    setDetailVisible(true)
    setDetailLoading(true)
    try {
      const data = await api.get<PortalUserDetail>(`api/v1/portal-users/${row.id}`)
      setDetail(data)
    } catch (err) {
      notify(errorMessage(err), 'error')
      setDetailVisible(false)
    } finally {
      setDetailLoading(false)
    }
  }

  async function loadOptions(tenantId: string) {
    if (!tenantId) {
      setOptions(EMPTY_OPTIONS)
      return
    }
    try {
      const data = await api.get<BindingOptions>('api/v1/portal-users/binding-options', {
        tenant_id: tenantId,
      })
      setOptions(data || EMPTY_OPTIONS)
    } catch {
      setOptions(EMPTY_OPTIONS)
    }
  }

  function openBindCreate() {
    if (!detail) return
    setEditingBindingId(null)
    setBindingForm({ tenant_id: '', role_ids: [], dept_id: null, position_id: null })
    setOptions(EMPTY_OPTIONS)
    setBindingOpen(true)
  }

  function openBindEdit(binding: PortalUserBinding) {
    setEditingBindingId(binding.id)
    setBindingForm({
      tenant_id: binding.tenant_id,
      role_ids: [...(binding.role_ids || [])],
      dept_id: binding.dept_id,
      position_id: binding.position_id,
    })
    setBindingOpen(true)
    void loadOptions(binding.tenant_id)
  }

  async function saveBinding() {
    if (!detail) return
    if (!bindingForm.tenant_id) {
      notify('请选择租户', 'warning')
      return
    }
    setBindingSaving(true)
    try {
      const payload: PortalUserBindingPayload = {
        tenant_id: bindingForm.tenant_id,
        role_ids: bindingForm.role_ids,
        dept_id: bindingForm.dept_id ?? null,
        position_id: bindingForm.position_id ?? null,
      }
      if (editingBindingId) {
        await api.put(`api/v1/portal-users/${detail.id}/bindings/${editingBindingId}`, payload)
      } else {
        await api.post(`api/v1/portal-users/${detail.id}/bindings`, payload)
      }
      notify('绑定已保存', 'success')
      setBindingOpen(false)
      await refreshDetail(detail.id)
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setBindingSaving(false)
    }
  }

  async function removeBinding(binding: PortalUserBinding) {
    if (!detail) return
    const ok = await confirm({
      title: '解除绑定',
      message: `确认解除「${detail.username}」与「${binding.tenant_name}」的绑定？该账号将无法登录此租户，之后可重新添加绑定。`,
      danger: true,
    })
    if (!ok) return
    try {
      await api.delete(`api/v1/portal-users/${detail.id}/bindings/${binding.id}`)
      notify('绑定已解除', 'success')
      await refreshDetail(detail.id)
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  function updateEditBinding(id: string, patch: Partial<EditBinding>) {
    setEditBindings((list) => list.map((binding) => (binding.id === id ? { ...binding, ...patch } : binding)))
  }

  const bindingDeptTree = useMemo<TreeSelectOption[]>(
    () => toTreeNodes(options.departments || []),
    [options.departments],
  )
  const availablePositions = useMemo(
    () => positionsFor(options.departments || [], options.positions || [], bindingForm.dept_id),
    [options, bindingForm.dept_id],
  )

  const columns = useMemo<Array<Column<PortalUserItem>>>(() => {
    const list: Array<Column<PortalUserItem>> = [
      {
        key: 'username',
        title: '登录账号',
        width: 150,
        render: (r) => <span className="dt-mono">{r.username}</span>,
      },
      { key: 'real_name', title: '姓名', width: 110, render: (r) => r.real_name },
      { key: 'phone', title: '手机号', width: 130, render: (r) => r.phone || '—' },
      {
        key: 'tenant_count',
        title: '绑定租户',
        width: 130,
        render: (r) => (
          <>
            <span className={`status-dot ${r.can_login ? 'active' : 'disabled'}`} />
            {r.tenant_count} 个{r.can_login ? '' : ' · 无法登录'}
          </>
        ),
      },
      { key: 'email', title: '邮箱', width: 170, render: (r) => r.email || '—' },
      {
        key: 'created_at',
        title: '创建时间',
        width: 170,
        render: (r) => <span className="dt-mono dt-ops-muted">{formatDateTime(r.created_at)}</span>,
      },
    ]
    if (canRowAction) {
      list.push({
        key: 'actions',
        title: '操作',
        width: 290,
        render: (r) => (
          <>
            {(canBind || canUnbind) && (
              <Button variant="link" size="sm" onClick={() => void openDetail(r)}>
                绑定关系
              </Button>
            )}
            {canUpdate && (
              <Button variant="link" size="sm" onClick={() => void openEdit(r)}>
                编辑
              </Button>
            )}
            {canResetPwd && (
              <Button variant="link" size="sm" onClick={() => openPwd(r)}>
                重置密码
              </Button>
            )}
            {canDelete && (
              <Button variant="link" size="sm" onClick={() => void removeUser(r)}>
                删除
              </Button>
            )}
          </>
        ),
      })
    }
    return list
  }, [canRowAction, canBind, canUnbind, canUpdate, canResetPwd, canDelete])

  const editBindingColumns: Array<Column<EditBinding>> = [
    { key: 'tenant_name', title: '租户', width: 130, render: (r) => r.tenant_name },
    {
      key: 'dept_id',
      title: '部门',
      width: 220,
      render: (r) => (
        <TreeSelectInput
          value={r.dept_id}
          onChange={(v) => updateEditBinding(r.id, { dept_id: v, position_id: null })}
          treeData={toTreeNodes(r.departments)}
          placeholder="请选择部门"
        />
      ),
    },
    {
      key: 'position_id',
      title: '岗位',
      width: 180,
      render: (r) => (
        <SelectInput
          value={r.position_id ?? ''}
          onChange={(v) => updateEditBinding(r.id, { position_id: v ? String(v) : null })}
          options={positionsFor(r.departments, r.positions, r.dept_id).map((p) => ({
            label: `${p.name}${p.code ? ` · ${p.code}` : ''}`,
            value: p.id,
          }))}
          placeholder="按部门筛选"
          width="100%"
        />
      ),
    },
  ]

  const bindingColumns: Array<Column<PortalUserBinding>> = [
    { key: 'tenant_name', title: '租户', width: 150, render: (r) => r.tenant_name },
    {
      key: 'tenant_code',
      title: '租户编码',
      width: 130,
      render: (r) => <span className="dt-mono">{r.tenant_code}</span>,
    },
    {
      key: 'roles',
      title: '角色',
      width: 140,
      render: (r) => (
        <>
          {(r.role_names || []).map((name) => (
            <TagBox key={name}>{name}</TagBox>
          ))}
          {!(r.role_names || []).length && '—'}
        </>
      ),
    },
    { key: 'dept_name', title: '部门', width: 110, render: (r) => r.dept_name || '—' },
    { key: 'position_name', title: '岗位', width: 110, render: (r) => r.position_name || '—' },
    {
      key: 'status',
      title: '状态',
      width: 90,
      render: (r) => (r.status === 'active' ? '启用' : '禁用'),
    },
  ]
  if (canBind || canUnbind) {
    bindingColumns.push({
      key: 'actions',
      title: '操作',
      width: 140,
      render: (r) => (
        <>
          {canBind && (
            <Button variant="link" size="sm" onClick={() => openBindEdit(r)}>
              编辑
            </Button>
          )}
          {canUnbind && (
            <Button variant="link" size="sm" onClick={() => void removeBinding(r)}>
              解绑
            </Button>
          )}
        </>
      ),
    })
  }

  return (
    <PagePanel
      search={
        <>
          <TextInput
            value={keyword}
            onChange={setKeyword}
            placeholder="搜索账号 / 姓名 / 手机号"
            width={240}
            onEnter={applyFilter}
          />
          <Button variant="primary" onClick={applyFilter}>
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
            <Button variant="primary" onClick={openCreate}>
              新建用户
            </Button>
          )}
          {canImport && <Button onClick={() => setImportOpen(true)}>批量导入</Button>}
          {canImport && <Button onClick={() => void downloadTemplate()}>下载模板</Button>}
          {canExport && <Button onClick={() => void exportCsv(false)}>导出全部</Button>}
          {canExport && (
            <Button disabled={!selectedRows.length} onClick={() => void exportCsv(true)}>
              导出勾选
            </Button>
          )}
          {canDelete && (
            <Button
              variant="danger"
              disabled={!selectedRows.length}
              loading={batching}
              onClick={() => void batchDelete()}
            >
              批量删除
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
        emptyText="暂无用户"
      />

      <PortalUserImportDialog open={importOpen} onClose={() => setImportOpen(false)} onDone={onImportDone} />

      <ModalDialog
        open={dialogOpen}
        title={editingId ? '编辑全局资料' : '新建全局用户'}
        width={editingId && canBind ? 720 : 520}
        loading={saving}
        onClose={() => setDialogOpen(false)}
        onOk={() => void save()}
      >
        {!editingId && (
          <div className="dt-ops-gap">
            <AlertBox
              type="info"
              message="新建的用户默认不绑定任何租户，处于无法登录状态。请在「绑定关系」中为其添加租户后方可登录。"
            />
          </div>
        )}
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
            <FormField label="初始密码（至少 8 位）" required>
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
        <FormField label="手机号">
          <TextInput value={form.phone} onChange={(v) => setForm((f) => ({ ...f, phone: v }))} width="100%" />
        </FormField>
        <FormField label="邮箱">
          <TextInput value={form.email} onChange={(v) => setForm((f) => ({ ...f, email: v }))} width="100%" />
        </FormField>
        {editingId && (
          <FormField label="登录账号">
            <TextInput value={form.username} width="100%" disabled />
          </FormField>
        )}
        {editingId && canBind && (
          <div className="dt-ops-edit-bindings">
            <div className="dt-ops-section-title">租户归属</div>
            {editBindingsLoading ? (
              <div className="dt-ops-hint-box">正在加载租户归属…</div>
            ) : !editBindings.length ? (
              <div className="dt-ops-hint-box">该用户尚未绑定租户，请在「绑定关系」中添加后再调整部门。</div>
            ) : (
              <DataTable
                columns={editBindingColumns}
                data={editBindings}
                rowKey={(r) => r.id}
                emptyText="暂无绑定"
              />
            )}
          </div>
        )}
      </ModalDialog>

      <ModalDialog
        open={Boolean(pwdTarget)}
        title="重置全局密码"
        width={420}
        loading={pwdSaving}
        okText="确认重置"
        onClose={() => setPwdTarget(null)}
        onOk={() => void savePwd()}
      >
        <FormField
          label="新密码（至少 8 位）"
          required
          hint={`为「${pwdTarget?.username ?? ''}」设置新密码。该密码为全局密码，将影响此账号绑定的所有租户。`}
        >
          <TextInput
            value={pwdValue}
            onChange={setPwdValue}
            type="password"
            placeholder="New@12345"
            width="100%"
            allowClear={false}
          />
        </FormField>
      </ModalDialog>

      <ModalDialog
        open={detailVisible}
        title={`绑定关系 · ${detail?.username ?? ''}`}
        width={860}
        footer={
          <div className="dt-modal-footer">
            {canBind && (
              <Button variant="primary" onClick={openBindCreate}>
                添加绑定
              </Button>
            )}
            <Button onClick={() => setDetailVisible(false)}>关闭</Button>
          </div>
        }
        onClose={() => setDetailVisible(false)}
      >
        {detailLoading ? (
          <div className="dt-ops-hint-box">正在加载绑定关系…</div>
        ) : (
          <>
            {detail && !detail.bindings.length && (
              <div className="dt-ops-gap">
                <AlertBox
                  type="warning"
                  message="该用户尚未绑定任何租户，当前无法登录。请点击下方「添加绑定」。"
                />
              </div>
            )}
            <DataTable
              columns={bindingColumns}
              data={detail?.bindings ?? []}
              rowKey={(r) => r.id}
              emptyText="暂无绑定"
            />
          </>
        )}
      </ModalDialog>

      <ModalDialog
        open={bindingOpen}
        title={editingBindingId ? '编辑绑定' : '添加绑定'}
        width={560}
        loading={bindingSaving}
        onClose={() => setBindingOpen(false)}
        onOk={() => void saveBinding()}
      >
        <FormField label="租户" required>
          <SelectInput
            value={bindingForm.tenant_id}
            onChange={(v) => {
              const next = String(v ?? '')
              setBindingForm((f) => ({ ...f, tenant_id: next }))
              void loadOptions(next)
            }}
            options={tenants.map((tenant) => ({ label: tenant.name, value: tenant.id }))}
            placeholder="请选择租户"
            width="100%"
            disabled={Boolean(editingBindingId)}
            allowClear={false}
            showSearch
          />
        </FormField>
        <FormField label="角色（可多选，权限取并集）">
          <SelectInput
            value={bindingForm.role_ids}
            onChange={(v) => setBindingForm((f) => ({ ...f, role_ids: Array.isArray(v) ? v : [] }))}
            options={(options.roles || []).map((role) => ({
              label: `${role.name} · ${role.data_scope}`,
              value: role.id,
            }))}
            mode="multiple"
            placeholder="请选择角色"
            width="100%"
          />
        </FormField>
        <FormField label="部门">
          <TreeSelectInput
            value={bindingForm.dept_id}
            onChange={(v) => setBindingForm((f) => ({ ...f, dept_id: v, position_id: null }))}
            treeData={bindingDeptTree}
            placeholder="请选择部门"
          />
        </FormField>
        <FormField label="岗位">
          <SelectInput
            value={bindingForm.position_id ?? ''}
            onChange={(v) => setBindingForm((f) => ({ ...f, position_id: v ? String(v) : null }))}
            options={availablePositions.map((position) => ({
              label: `${position.name}${position.code ? ` · ${position.code}` : ''}`,
              value: position.id,
            }))}
            placeholder="按部门筛选"
            width="100%"
          />
        </FormField>
      </ModalDialog>
    </PagePanel>
  )
}

export default PortalUsersPage
