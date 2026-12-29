import { useDovetail } from '@dovetail-dev/core'
import {
  Button,
  DataTable,
  FormField,
  ModalDialog,
  PagePanel,
  SelectInput,
  TagBox,
  TextInput,
  ToolbarSpacer,
  type Column,
} from '@dovetail-dev/ui'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Pager } from '../../components/Pager'
import { TotalHint } from '../../components/TotalHint'
import { useRowSelection } from '../../hooks/useRowSelection'
import { STATUS_OPTIONS } from '../../utils/constants'
import { errorMessage, previewLabels, skippedText } from '../../utils/format'
import type { BatchSkippedItem, OpsRoleItem, OpsUserItem, PageData } from '../../types'

interface UserForm {
  username: string
  password: string
  real_name: string
  role_ids: string[]
}

const EMPTY_FORM: UserForm = { username: '', password: '', real_name: '', role_ids: [] }

export function OpsUsersPage() {
  const { api, auth, notify, confirm } = useDovetail()
  const canCreate = auth.hasPermission('ops:user:create')
  const canUpdate = auth.hasPermission('ops:user:update')
  const canDelete = auth.hasPermission('ops:user:delete')
  const canResetPwd = auth.hasPermission('ops:user:reset-pwd')
  const canToggle = auth.hasPermission('ops:user:toggle')
  const canBatch = canToggle || canDelete
  const canRowAction = canCreate || canUpdate || canDelete || canResetPwd || canToggle

  const [rows, setRows] = useState<OpsUserItem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [batching, setBatching] = useState(false)
  const [roles, setRoles] = useState<OpsRoleItem[]>([])
  const [keyword, setKeyword] = useState('')
  const [status, setStatus] = useState('')
  const [roleId, setRoleId] = useState('')
  const [applied, setApplied] = useState({ page: 1, size: 20, keyword: '', status: '', roleId: '' })
  const [tick, setTick] = useState(0)
  const { selectedKeys, setSelectedKeys, selectedRows, setSelectedRows, clear } =
    useRowSelection<OpsUserItem>()

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<UserForm>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const [pwdTarget, setPwdTarget] = useState<OpsUserItem | null>(null)
  const [pwdValue, setPwdValue] = useState('')
  const [pwdSaving, setPwdSaving] = useState(false)

  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    api
      .get<OpsRoleItem[]>('api/v1/roles')
      .then((data) => setRoles(data || []))
      .catch(() => setRoles([]))
  }, [api, tick])

  useEffect(() => {
    setLoading(true)
    api
      .get<PageData<OpsUserItem>>('api/v1/users', {
        page_no: applied.page,
        page_size: applied.size,
        keyword: applied.keyword || undefined,
        status: applied.status || undefined,
        role_id: applied.roleId || undefined,
      })
      .then((data) => {
        setRows(data.items || [])
        setTotal(data.total || 0)
        clear()
      })
      .catch((err) => notify(errorMessage(err), 'error'))
      .finally(() => setLoading(false))
  }, [api, applied, tick, notify, clear])

  function applyFilter(overrides: { roleId?: string; status?: string } = {}) {
    clear()
    const nextStatus = overrides.status !== undefined ? overrides.status : status
    if (overrides.status !== undefined) setStatus(overrides.status)
    const nextRoleId = overrides.roleId !== undefined ? overrides.roleId : roleId
    setApplied((a) => ({
      page: 1,
      size: a.size,
      keyword: keyword.trim(),
      status: nextStatus,
      roleId: nextRoleId,
    }))
  }

  function resetFilters() {
    setKeyword('')
    setStatus('')
    setRoleId('')
    clear()
    setApplied((a) => ({ page: 1, size: a.size, keyword: '', status: '', roleId: '' }))
  }

  function openCreate() {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setDialogOpen(true)
  }

  function openEdit(row: OpsUserItem) {
    setEditingId(row.id)
    setForm({
      username: row.username,
      password: '',
      real_name: row.real_name,
      role_ids: (row.roles || []).map((role) => role.id),
    })
    setDialogOpen(true)
  }

  async function save() {
    if (!form.username.trim() || !form.real_name.trim()) {
      notify('请填写账号与姓名', 'warning')
      return
    }
    if (!editingId && !form.password) {
      notify('新建用户必须设置密码', 'warning')
      return
    }
    setSaving(true)
    try {
      const payload: Record<string, unknown> = {
        username: form.username,
        real_name: form.real_name,
        role_ids: form.role_ids,
      }
      if (editingId) {
        await api.put(`api/v1/users/${editingId}`, payload)
      } else {
        await api.post('api/v1/users', { ...payload, password: form.password })
      }
      notify('已保存', 'success')
      setDialogOpen(false)
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  function openPwd(row: OpsUserItem) {
    setPwdTarget(row)
    setPwdValue('')
  }

  async function savePwd() {
    if (!pwdTarget || !pwdValue) return
    setPwdSaving(true)
    try {
      await api.post(`api/v1/users/${pwdTarget.id}/reset-password`, { password: pwdValue })
      notify('密码已重置', 'success')
      setPwdTarget(null)
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setPwdSaving(false)
    }
  }

  async function toggleRow(row: OpsUserItem) {
    const next = row.status === 'active' ? 'disabled' : 'active'
    try {
      await api.patch(`api/v1/users/${row.id}/status`, undefined, { status: next })
      notify(next === 'active' ? '已启用' : '已停用', 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  async function remove(row: OpsUserItem) {
    const ok = await confirm({ title: '提示', message: `确认删除用户「${row.username}」？`, danger: true })
    if (!ok) return
    try {
      await api.delete(`api/v1/users/${row.id}`)
      notify('已删除', 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  async function batchAction(next: 'active' | 'disabled' | 'delete') {
    const ids = selectedRows.map((row) => row.id)
    if (!ids.length) {
      notify('请先勾选用户', 'warning')
      return
    }
    const action = next === 'active' ? '启用' : next === 'disabled' ? '停用' : '删除'
    const preview = previewLabels(selectedRows, 3)
    const tip =
      next === 'delete'
        ? `将删除「${preview}」等 ${ids.length} 个用户；当前登录用户与内置超级管理员会跳过。确认继续？`
        : next === 'disabled'
          ? `将停用「${preview}」等 ${ids.length} 个用户，停用后无法登录。确认继续？`
          : `将启用「${preview}」等 ${ids.length} 个用户，确认继续？`
    const ok = await confirm({ title: `批量${action}用户`, message: tip, danger: next === 'delete' })
    if (!ok) return
    setBatching(true)
    try {
      if (next === 'delete') {
        const result = await api.post<{ deleted: number; skipped: BatchSkippedItem[] }>(
          'api/v1/users/batch-delete',
          { ids },
        )
        if (result.skipped?.length) {
          notify(
            `已删除 ${result.deleted} 个用户，跳过 ${result.skipped.length} 个：${skippedText(result.skipped)}`,
            'warning',
          )
        } else {
          notify(`已删除 ${result.deleted} 个用户`, 'success')
        }
      } else {
        const result = await api.post<{ updated: number }>('api/v1/users/batch-status', { ids, status: next })
        notify(`已${action} ${result.updated} 个用户`, 'success')
      }
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setBatching(false)
    }
  }

  const columns = useMemo<Array<Column<OpsUserItem>>>(() => {
    const list: Array<Column<OpsUserItem>> = [
      { key: 'username', title: '账号', width: 140, render: (r) => r.username },
      { key: 'real_name', title: '姓名', width: 130, render: (r) => r.real_name },
      {
        key: 'roles',
        title: '角色',
        width: 180,
        render: (r) => (
          <>
            {(r.roles || []).map((role) => (
              <TagBox key={role.id}>{role.name}</TagBox>
            ))}
            {!(r.roles || []).length && '—'}
          </>
        ),
      },
      {
        key: 'status',
        title: '状态',
        width: 100,
        render: (r) => (
          <TagBox color={r.status === 'active' ? 'green' : undefined}>
            {r.status === 'active' ? '启用' : '停用'}
          </TagBox>
        ),
      },
    ]
    if (canRowAction) {
      list.push({
        key: 'actions',
        title: '操作',
        width: 300,
        render: (r) => (
          <>
            {canUpdate && (
              <Button variant="link" size="sm" onClick={() => openEdit(r)}>
                编辑
              </Button>
            )}
            {canResetPwd && (
              <Button variant="link" size="sm" onClick={() => openPwd(r)}>
                重置密码
              </Button>
            )}
            {canToggle && (
              <Button variant="link" size="sm" onClick={() => void toggleRow(r)}>
                {r.status === 'active' ? '停用' : '启用'}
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
  }, [canRowAction, canUpdate, canResetPwd, canToggle, canDelete])

  return (
    <PagePanel
      search={
        <>
          <TextInput
            value={keyword}
            onChange={setKeyword}
            placeholder="搜索账号 / 姓名"
            width={220}
            onEnter={() => applyFilter()}
          />
          <SelectInput
            value={status}
            onChange={(v) => applyFilter({ status: String(v ?? '') })}
            placeholder="状态"
            width={110}
            options={STATUS_OPTIONS}
          />
          <SelectInput
            value={roleId}
            onChange={(v) => applyFilter({ roleId: String(v ?? '') })}
            placeholder="角色"
            width={150}
            options={roles.map((role) => ({ label: role.name, value: role.id }))}
            showSearch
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
            <Button variant="primary" onClick={openCreate}>
              新增用户
            </Button>
          )}
          {canToggle && (
            <Button
              disabled={!selectedRows.length}
              loading={batching}
              onClick={() => void batchAction('active')}
            >
              批量启用
            </Button>
          )}
          {canToggle && (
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

      <ModalDialog
        open={dialogOpen}
        title={editingId ? '编辑用户' : '新增用户'}
        width={480}
        loading={saving}
        okText="确定"
        onClose={() => setDialogOpen(false)}
        onOk={() => void save()}
      >
        <FormField label="账号">
          <TextInput
            value={form.username}
            onChange={(v) => setForm((f) => ({ ...f, username: v }))}
            width="100%"
            disabled={Boolean(editingId)}
            allowClear={false}
          />
        </FormField>
        <FormField label="姓名">
          <TextInput
            value={form.real_name}
            onChange={(v) => setForm((f) => ({ ...f, real_name: v }))}
            width="100%"
            allowClear={false}
          />
        </FormField>
        {!editingId && (
          <FormField label="密码">
            <TextInput
              value={form.password}
              onChange={(v) => setForm((f) => ({ ...f, password: v }))}
              type="password"
              width="100%"
              allowClear={false}
            />
          </FormField>
        )}
        <FormField label="角色">
          <SelectInput
            value={form.role_ids}
            onChange={(v) => setForm((f) => ({ ...f, role_ids: Array.isArray(v) ? v : [] }))}
            options={roles.map((role) => ({ label: role.name, value: role.id }))}
            mode="multiple"
            width="100%"
          />
        </FormField>
      </ModalDialog>

      <ModalDialog
        open={Boolean(pwdTarget)}
        title="重置密码"
        width={400}
        loading={pwdSaving}
        okText="确定"
        onClose={() => setPwdTarget(null)}
        onOk={() => void savePwd()}
      >
        <FormField label="新密码" required>
          <TextInput
            value={pwdValue}
            onChange={setPwdValue}
            type="password"
            width="100%"
            allowClear={false}
          />
        </FormField>
      </ModalDialog>
    </PagePanel>
  )
}

export default OpsUsersPage
