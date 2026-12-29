import { useDovetail } from '@dovetail-dev/core'
import {
  AlertBox,
  Button,
  DataTable,
  FormField,
  ModalDialog,
  NumberInput,
  PagePanel,
  RadioInput,
  ReadonlyBox,
  SelectInput,
  StatusDot,
  TagBox,
  TextInput,
  ToolbarSpacer,
  TreeSelectInput,
  formatDateTime,
  type Column,
} from '@dovetail-dev/ui'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { DeptTree } from '../../components/DeptTree'
import { Pager } from '../../components/Pager'
import { TotalHint } from '../../components/TotalHint'
import { toDeptSelectTree } from '../../utils/dept'
import { errorMessage, skippedText, summarize } from '../../utils/format'
import type {
  BatchDeleteResult,
  BatchStatusResult,
  DeptItem,
  InvitationResult,
  PositionOption,
  RoleOption,
  UserItem,
  UserPayload,
} from '../../types'

interface EditForm {
  status: 'active' | 'disabled'
  dept_id: string | null
  position_id: string | null
  role_ids: string[]
}

interface InviteForm {
  dept_id: string | null
  position_id: string | null
  role_ids: string[]
  expires_in_days: number
}

const EMPTY_EDIT: EditForm = { status: 'active', dept_id: null, position_id: null, role_ids: [] }

export function UsersPage() {
  const { api, auth, notify, confirm } = useDovetail()
  const canCreate = auth.hasPermission('system:user:create')
  const canUpdate = auth.hasPermission('system:user:update')
  const canToggle = auth.hasPermission('system:user:toggle')
  const canDelete = auth.hasPermission('system:user:delete')
  const canBatch = canToggle || canDelete
  const canRowAction = auth.hasAnyPermission('system:user:update', 'system:user:toggle', 'system:user:delete')

  const [rows, setRows] = useState<UserItem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [batching, setBatching] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [status, setStatus] = useState('')
  const [deptId, setDeptId] = useState<string | null>(null)
  const [applied, setApplied] = useState({
    keyword: '',
    status: '',
    deptId: null as string | null,
    page: 1,
    size: 20,
  })
  const [tick, setTick] = useState(0)
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])
  const [selectedRows, setSelectedRows] = useState<UserItem[]>([])

  const [roleOptions, setRoleOptions] = useState<RoleOption[]>([])
  const [positionOptions, setPositionOptions] = useState<PositionOption[]>([])
  const [deptTree, setDeptTree] = useState<DeptItem[]>([])

  // 编辑成员
  const [editOpen, setEditOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editForm, setEditForm] = useState<EditForm>(EMPTY_EDIT)
  const [saving, setSaving] = useState(false)
  // 邀请用户
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteForm, setInviteForm] = useState<InviteForm>({
    dept_id: null,
    position_id: null,
    role_ids: [],
    expires_in_days: 7,
  })
  const [inviteSaving, setInviteSaving] = useState(false)
  const [inviteResult, setInviteResult] = useState<InvitationResult | null>(null)

  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    setLoading(true)
    api
      .get<{ items: UserItem[]; total: number }>('api/v1/users', {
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
  }, [api, applied, tick, notify])

  useEffect(() => {
    api
      .get<RoleOption[]>('api/v1/roles/options')
      .then((d) => setRoleOptions(d || []))
      .catch(() => setRoleOptions([]))
    api
      .get<DeptItem[]>('api/v1/departments/tree')
      .then((d) => setDeptTree(d || []))
      .catch(() => setDeptTree([]))
  }, [api, tick])

  function loadPositions(dept: string | null) {
    api
      .get<PositionOption[]>('api/v1/positions/options', dept ? { dept_id: dept } : undefined)
      .then((d) => setPositionOptions(d || []))
      .catch(() => setPositionOptions([]))
  }

  function clearSelection() {
    setSelectedKeys([])
    setSelectedRows([])
  }

  function applyFilter(nextDept = deptId) {
    clearSelection()
    setApplied((a) => ({ keyword: keyword.trim(), status, deptId: nextDept, page: 1, size: a.size }))
  }

  function resetFilters() {
    setKeyword('')
    setStatus('')
    setDeptId(null)
    clearSelection()
    setApplied((a) => ({ keyword: '', status: '', deptId: null, page: 1, size: a.size }))
  }

  function onDeptChange(id: string | null) {
    setDeptId(id)
    applyFilter(id)
  }

  function openEdit(row: UserItem) {
    setEditingId(row.id)
    setEditForm({
      status: row.status,
      dept_id: row.dept_id,
      position_id: row.position_id,
      role_ids: [...row.role_ids],
    })
    loadPositions(row.dept_id)
    setEditOpen(true)
  }

  async function saveMember() {
    if (!editingId) return
    setSaving(true)
    try {
      const payload: UserPayload = {
        status: editForm.status,
        dept_id: editForm.dept_id,
        position_id: editForm.position_id,
        role_ids: editForm.role_ids,
      }
      await api.put(`api/v1/users/${editingId}`, payload)
      notify('成员信息已更新', 'success')
      setEditOpen(false)
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  function openInvite() {
    setInviteResult(null)
    setInviteForm({ dept_id: deptId, position_id: null, role_ids: [], expires_in_days: 7 })
    loadPositions(deptId)
    setInviteOpen(true)
  }

  async function createInvite() {
    setInviteSaving(true)
    try {
      const result = await api.post<InvitationResult>('api/v1/users/invitations', inviteForm)
      setInviteResult(result)
      notify('邀请链接已生成', 'success')
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setInviteSaving(false)
    }
  }

  async function copyInvite() {
    if (!inviteResult) return
    const url = `${window.location.origin}${inviteResult.path}`
    try {
      await navigator.clipboard.writeText(url)
      notify('链接已复制', 'success')
    } catch {
      notify('复制失败，请手动选择链接复制', 'warning')
    }
  }

  async function removeMember(row: UserItem) {
    const ok = await confirm({
      title: '移除成员',
      message: `确认将「${row.username}」移出当前租户？账号本身保留，仍可属于其他租户。`,
      danger: true,
    })
    if (!ok) return
    try {
      await api.delete(`api/v1/users/${row.id}`)
      notify('成员已移除', 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  async function quickToggle(row: UserItem) {
    const next = row.status === 'active' ? 'disabled' : 'active'
    const ok = await confirm({
      title: next === 'disabled' ? '禁用用户' : '启用用户',
      message:
        next === 'disabled' ? '禁用后该用户将无法登录，其历史数据保留。确认禁用？' : '确认启用该用户？',
      danger: next === 'disabled',
    })
    if (!ok) return
    try {
      const result = await api.post<BatchStatusResult>('api/v1/users/batch-status', {
        ids: [row.id],
        status: next,
      })
      if (result.skipped?.length) notify(result.skipped[0].reason || '操作未生效', 'warning')
      else notify('操作成功', 'success')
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
    const preview = summarize(selectedRows.map((r) => ({ username: r.username })))
    const tip =
      next === 'delete'
        ? `将「${preview}」等 ${ids.length} 个成员移出当前租户；当前登录用户会跳过。确认继续？`
        : next === 'disabled'
          ? `将停用「${preview}」等 ${ids.length} 个成员，停用后无法登录；当前登录用户会跳过。确认继续？`
          : `将启用「${preview}」等 ${ids.length} 个成员，确认继续？`
    const ok = await confirm({ title: `批量${action}成员`, message: tip, danger: next !== 'active' })
    if (!ok) return
    setBatching(true)
    try {
      let count = 0
      let skipped = [] as BatchDeleteResult['skipped']
      if (next === 'delete') {
        const result = await api.post<BatchDeleteResult>('api/v1/users/batch-delete', { ids })
        count = result.deleted ?? 0
        skipped = result.skipped || []
      } else {
        const result = await api.post<BatchStatusResult>('api/v1/users/batch-status', { ids, status: next })
        count = result.updated ?? 0
        skipped = result.skipped || []
      }
      if (skipped.length)
        notify(`已${action} ${count} 个成员，跳过 ${skipped.length} 个：${skippedText(skipped)}`, 'warning')
      else notify(`已${action} ${count} 个成员`, 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setBatching(false)
      clearSelection()
    }
  }

  const columns = useMemo<Array<Column<UserItem>>>(() => {
    const list: Array<Column<UserItem>> = [
      {
        key: 'username',
        title: '账号',
        width: 130,
        render: (r) => <span className="dt-mono">{r.username}</span>,
      },
      { key: 'real_name', title: '姓名', width: 100, render: (r) => r.real_name || '—' },
      { key: 'dept_name', title: '部门', width: 130, render: (r) => r.dept_name || '—' },
      { key: 'position_name', title: '岗位', width: 130, render: (r) => r.position_name || '—' },
      { key: 'phone', title: '手机号', width: 130, render: (r) => r.phone || '—' },
      {
        key: 'roles',
        title: '角色',
        width: 190,
        render: (r) => (
          <>
            {(r.role_names || []).map((name) => (
              <TagBox key={name}>{name}</TagBox>
            ))}
            {!(r.role_names || []).length ? '—' : null}
          </>
        ),
      },
      {
        key: 'data_scope',
        title: '数据范围',
        width: 110,
        render: (r) => <span className="dt-mono">{r.data_scope}</span>,
      },
      {
        key: 'status',
        title: '状态',
        width: 90,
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
            {canToggle && (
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
  }, [canRowAction, canUpdate, canToggle, canDelete])

  const roleSelectOptions = roleOptions.map((r) => ({ label: `${r.name} · ${r.data_scope}`, value: r.id }))
  const positionSelectOptions = positionOptions.map((p) => ({
    label: `${p.name}${p.code ? ` · ${p.code}` : ''}`,
    value: p.id,
  }))
  const deptSelectTree = useMemo(() => toDeptSelectTree(deptTree), [deptTree])

  return (
    <PagePanel
      aside={<DeptTree value={deptId} onChange={onDeptChange} />}
      search={
        <>
          <TextInput
            value={keyword}
            onChange={setKeyword}
            placeholder="搜索账号 / 姓名 / 手机号"
            width={240}
            onEnter={() => applyFilter()}
          />
          <SelectInput
            value={status}
            onChange={(v) => {
              setStatus(String(v ?? ''))
            }}
            placeholder="状态"
            width={120}
            options={[
              { label: '启用', value: 'active' },
              { label: '禁用', value: 'disabled' },
            ]}
          />
          <Button onClick={() => applyFilter()}>查询</Button>
          <Button onClick={resetFilters}>重置</Button>
          <ToolbarSpacer />
          <TotalHint total={total} selected={selectedRows.length} />
        </>
      }
      toolbar={
        <>
          {canCreate && (
            <Button variant="primary" onClick={openInvite}>
              邀请用户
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
          sizes={[10, 20, 50]}
          onChange={(p, s) => {
            clearSelection()
            setApplied((a) => ({ ...a, page: p, size: s }))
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
        emptyText="暂无成员"
      />

      <ModalDialog
        open={editOpen}
        title="编辑成员"
        width={480}
        loading={saving}
        onClose={() => setEditOpen(false)}
        onOk={() => void saveMember()}
      >
        <FormField label="所属部门">
          <TreeSelectInput
            value={editForm.dept_id}
            treeData={deptSelectTree}
            placeholder="请选择部门"
            onChange={(v) => {
              setEditForm((f) => ({ ...f, dept_id: v || null, position_id: null }))
              loadPositions(v || null)
            }}
          />
        </FormField>
        <FormField label="岗位">
          <SelectInput
            value={editForm.position_id ?? ''}
            onChange={(v) => setEditForm((f) => ({ ...f, position_id: String(v || '') || null }))}
            placeholder="按所属部门筛选"
            width="100%"
            options={positionSelectOptions}
          />
        </FormField>
        <FormField label="角色">
          <SelectInput
            value={editForm.role_ids}
            onChange={(v) => setEditForm((f) => ({ ...f, role_ids: Array.isArray(v) ? v : [] }))}
            mode="multiple"
            placeholder="可多选，权限取并集、数据范围取最大"
            width="100%"
            options={roleSelectOptions}
          />
        </FormField>
        <FormField label="状态">
          <RadioInput
            value={editForm.status}
            onChange={(v) => setEditForm((f) => ({ ...f, status: v === 'disabled' ? 'disabled' : 'active' }))}
            options={[
              { label: '启用', value: 'active' },
              { label: '禁用', value: 'disabled' },
            ]}
          />
        </FormField>
      </ModalDialog>

      <ModalDialog
        open={inviteOpen}
        title="邀请用户加入当前租户"
        width={520}
        loading={inviteSaving}
        okText={inviteResult ? '复制链接' : '生成邀请链接'}
        cancelText={inviteResult ? '关闭' : '取消'}
        onClose={() => setInviteOpen(false)}
        onOk={() => {
          if (inviteResult) void copyInvite()
          else void createInvite()
        }}
      >
        {!inviteResult ? (
          <>
            <div className="dt-hint-box">
              生成链接后发给受邀人：已有账号可登录后确认加入，新账号可先注册再确认加入。租户不会创建账号或设置密码。
            </div>
            <FormField label="加入后所属部门">
              <TreeSelectInput
                value={inviteForm.dept_id}
                treeData={deptSelectTree}
                placeholder="请选择部门"
                onChange={(v) => {
                  setInviteForm((f) => ({ ...f, dept_id: v || null, position_id: null }))
                  loadPositions(v || null)
                }}
              />
            </FormField>
            <FormField label="加入后岗位">
              <SelectInput
                value={inviteForm.position_id ?? ''}
                onChange={(v) => setInviteForm((f) => ({ ...f, position_id: String(v || '') || null }))}
                placeholder="按所属部门筛选"
                width="100%"
                options={positionSelectOptions}
              />
            </FormField>
            <FormField label="加入后角色">
              <SelectInput
                value={inviteForm.role_ids}
                onChange={(v) => setInviteForm((f) => ({ ...f, role_ids: Array.isArray(v) ? v : [] }))}
                mode="multiple"
                placeholder="可多选，权限取并集、数据范围取最大"
                width="100%"
                options={roleSelectOptions}
              />
            </FormField>
            <FormField label="有效期（天）">
              <NumberInput
                value={inviteForm.expires_in_days}
                onChange={(v) => setInviteForm((f) => ({ ...f, expires_in_days: v ?? 7 }))}
                min={1}
                max={30}
              />
            </FormField>
          </>
        ) : (
          <>
            <AlertBox
              type="success"
              message={`邀请链接已生成，请复制并发送给受邀人（${inviteResult.tenant_name}）。`}
            />
            <ReadonlyBox value={`${window.location.origin}${inviteResult.path}`} />
            <div className="dt-sys-meta">
              <span>有效期至 {formatDateTime(inviteResult.expires_at)}</span>
              <span>角色：{inviteResult.role_names?.join('、') || '无'}</span>
            </div>
          </>
        )}
      </ModalDialog>
    </PagePanel>
  )
}

export default UsersPage
