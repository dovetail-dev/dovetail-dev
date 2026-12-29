import { useDovetail } from '@dovetail-dev/core'
import {
  Button,
  DataTable,
  Empty,
  FormField,
  ModalDialog,
  PagePanel,
  SelectInput,
  StatusDot,
  TextArea,
  TextInput,
  ToolbarSpacer,
  type Column,
} from '@dovetail-dev/ui'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { TotalHint } from '../../components/TotalHint'
import { errorMessage } from '../../utils/format'
import type { TeamDetail, TeamItem, TeamUserOption } from '../../types'

interface TeamForm {
  name: string
  code: string
  description: string
  status: 'active' | 'disabled'
}

const EMPTY_FORM: TeamForm = { name: '', code: '', description: '', status: 'active' }

export function TeamPage() {
  const { api, auth, notify, confirm } = useDovetail()
  const me = auth.userInfo?.sub || ''
  const isTenantAdmin = (auth.userInfo?.data_scope || auth.userInfo?.dataScope) === 'tenant'
  const canCreate = auth.hasPermission('system:team:create')
  const canUpdate = auth.hasPermission('system:team:update')
  const canDelete = auth.hasPermission('system:team:delete')
  const canMember = auth.hasPermission('system:team:member')
  const canTransfer = auth.hasPermission('system:team:transfer')

  const isOwner = (row: TeamItem) => row.owner_id === me
  const canEdit = (row: TeamItem) => canUpdate && isOwner(row)
  const canManageMembers = (row: TeamItem) => canMember && isOwner(row)
  const canRemove = (row: TeamItem) => canDelete && isOwner(row)
  const canTransferTeam = (row: TeamItem) => canTransfer && (isOwner(row) || isTenantAdmin)

  const [rows, setRows] = useState<TeamItem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [status, setStatus] = useState('')
  const [applied, setApplied] = useState({ keyword: '', status: '' })
  const [tick, setTick] = useState(0)
  const [users, setUsers] = useState<TeamUserOption[]>([])

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<TeamForm>(EMPTY_FORM)
  const [initialMemberIds, setInitialMemberIds] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  const [memberOpen, setMemberOpen] = useState(false)
  const [memberTarget, setMemberTarget] = useState<TeamItem | null>(null)
  const [memberIds, setMemberIds] = useState<string[]>([])
  const [memberSaving, setMemberSaving] = useState(false)

  const [transferOpen, setTransferOpen] = useState(false)
  const [transferTarget, setTransferTarget] = useState<TeamItem | null>(null)
  const [transferOwnerId, setTransferOwnerId] = useState('')
  const [transferring, setTransferring] = useState(false)

  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    setLoading(true)
    api
      .get<{ items: TeamItem[]; total: number }>('api/v1/teams', {
        keyword: applied.keyword || undefined,
        status: applied.status || undefined,
      })
      .then((data) => {
        setRows(data.items || [])
        setTotal(data.total || 0)
      })
      .catch((err) => notify(errorMessage(err), 'error'))
      .finally(() => setLoading(false))
  }, [api, applied, tick, notify])

  const ensureUsers = useCallback(() => {
    if (users.length) return
    api
      .get<{ items: TeamUserOption[] }>('api/v1/teams/available-users')
      .then((data) => setUsers(data.items || []))
      .catch((err) => notify(errorMessage(err), 'error'))
  }, [api, users.length, notify])

  function search() {
    setApplied({ keyword: keyword.trim(), status })
  }

  function reset() {
    setKeyword('')
    setStatus('')
    setApplied({ keyword: '', status: '' })
  }

  function openCreate() {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setInitialMemberIds([])
    ensureUsers()
    setDialogOpen(true)
  }

  function openEdit(row: TeamItem) {
    setEditingId(row.id)
    setForm({ name: row.name, code: row.code ?? '', description: row.description ?? '', status: row.status })
    ensureUsers()
    setDialogOpen(true)
  }

  async function save() {
    const name = form.name.trim()
    if (!name) {
      notify('请填写团队名称', 'warning')
      return
    }
    setSaving(true)
    try {
      if (editingId) {
        await api.put(`api/v1/teams/${editingId}`, {
          name,
          code: form.code.trim() || undefined,
          description: form.description.trim() || undefined,
          status: form.status,
        })
        notify('团队信息已更新', 'success')
      } else {
        await api.post('api/v1/teams', {
          name,
          code: form.code.trim() || undefined,
          description: form.description.trim() || undefined,
          member_ids: [...initialMemberIds],
        })
        notify('虚拟团队已创建，你已成为团队所有者', 'success')
      }
      setDialogOpen(false)
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  async function openMembers(row: TeamItem) {
    setMemberTarget(row)
    setMemberIds([])
    setMemberOpen(true)
    ensureUsers()
    try {
      const detail = await api.get<TeamDetail>(`api/v1/teams/${row.id}`)
      setMemberIds((detail.members || []).map((m) => m.user_id))
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  async function saveMembers() {
    if (!memberTarget) return
    setMemberSaving(true)
    try {
      await api.put(`api/v1/teams/${memberTarget.id}/members`, { member_ids: memberIds })
      notify('团队成员已更新', 'success')
      setMemberOpen(false)
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setMemberSaving(false)
    }
  }

  async function toggleStatus(row: TeamItem) {
    const next = row.status === 'active' ? 'disabled' : 'active'
    try {
      await api.put(`api/v1/teams/${row.id}`, { status: next })
      notify(next === 'active' ? '团队已启用' : '团队已停用', 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  async function remove(row: TeamItem) {
    const ok = await confirm({
      title: '删除虚拟团队',
      message: `删除「${row.name}」后团队成员关系将同时解除，各业务模块中对该团队的引用会被自动清理，业务数据本身保留。确认删除？`,
      danger: true,
    })
    if (!ok) return
    try {
      await api.delete(`api/v1/teams/${row.id}`)
      notify('团队已删除', 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  function openTransfer(row: TeamItem) {
    setTransferTarget(row)
    setTransferOwnerId('')
    ensureUsers()
    setTransferOpen(true)
  }

  async function submitTransfer() {
    if (!transferTarget || !transferOwnerId) {
      notify('请选择新的团队所有者', 'warning')
      return
    }
    if (transferOwnerId === transferTarget.owner_id) {
      notify('新所有者与当前所有者相同', 'warning')
      return
    }
    setTransferring(true)
    try {
      await api.post(`api/v1/teams/${transferTarget.id}/transfer`, { owner_id: transferOwnerId })
      notify('团队已转移，原所有者不再拥有管理权限', 'success')
      setTransferOpen(false)
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setTransferring(false)
    }
  }

  const userOptions = useMemo(
    () =>
      users.map((u) => ({
        label: `${u.name} (${u.username}) · ${u.dept_name || '未分配部门'}`,
        value: u.id,
      })),
    [users],
  )

  const columns = useMemo<Array<Column<TeamItem>>>(
    () => [
      { key: 'name', title: '团队名称', width: 200, render: (r) => r.name },
      { key: 'code', title: '编码', width: 130, render: (r) => r.code || '—' },
      {
        key: 'owner',
        title: '所有者',
        width: 140,
        render: (r) => (
          <>
            {r.owner_name || r.owner_id}
            {isOwner(r) && <span className="dt-sys-owner-tag">我</span>}
          </>
        ),
      },
      {
        key: 'member_count',
        title: '成员数',
        width: 90,
        align: 'right',
        render: (r) => <span className="dt-mono">{r.member_count}</span>,
      },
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
      { key: 'description', title: '说明', width: 200, ellipsis: true, render: (r) => r.description || '—' },
      {
        key: 'created_at',
        title: '创建时间',
        width: 170,
        render: (r) => <span className="dt-mono">{r.created_at}</span>,
      },
      {
        key: 'actions',
        title: '操作',
        width: 280,
        render: (r) => (
          <>
            {canEdit(r) && (
              <Button variant="link" size="sm" onClick={() => openEdit(r)}>
                编辑
              </Button>
            )}
            {canManageMembers(r) && (
              <Button variant="link" size="sm" onClick={() => void openMembers(r)}>
                成员管理
              </Button>
            )}
            {canEdit(r) && (
              <Button variant="link" size="sm" onClick={() => void toggleStatus(r)}>
                {r.status === 'active' ? '停用' : '启用'}
              </Button>
            )}
            {canTransferTeam(r) && (
              <Button variant="link" size="sm" onClick={() => openTransfer(r)}>
                转移
              </Button>
            )}
            {canRemove(r) && (
              <Button variant="link" size="sm" onClick={() => void remove(r)}>
                删除
              </Button>
            )}
            {!canEdit(r) && !canTransferTeam(r) && <span className="dt-sys-muted">仅查看</span>}
          </>
        ),
      },
    ],
    [me, isTenantAdmin, canUpdate, canMember, canDelete, canTransfer],
  )

  const selectedMembers = users.filter((u) => memberIds.includes(u.id))

  return (
    <PagePanel
      search={
        <>
          <TextInput
            value={keyword}
            onChange={setKeyword}
            placeholder="搜索团队名称或编码"
            width={240}
            onEnter={search}
          />
          <SelectInput
            value={status}
            onChange={(v) => {
              const next = String(v ?? '')
              setStatus(next)
              setApplied({ keyword: keyword.trim(), status: next })
            }}
            placeholder="状态"
            width={110}
            options={[
              { label: '启用', value: 'active' },
              { label: '停用', value: 'disabled' },
            ]}
          />
          <Button onClick={search}>查询</Button>
          <Button onClick={reset}>重置</Button>
          <ToolbarSpacer />
          <TotalHint total={total} />
        </>
      }
      toolbar={
        canCreate ? (
          <Button variant="primary" onClick={openCreate}>
            新建团队
          </Button>
        ) : undefined
      }
    >
      <DataTable
        columns={columns}
        data={rows}
        rowKey={(r) => r.id}
        loading={loading}
        emptyText="暂无虚拟团队"
      />

      <ModalDialog
        open={dialogOpen}
        title={editingId ? '编辑虚拟团队' : '新建虚拟团队'}
        width={560}
        loading={saving}
        onClose={() => setDialogOpen(false)}
        onOk={() => void save()}
      >
        <FormField label="团队名称">
          <TextInput
            value={form.name}
            onChange={(v) => setForm((f) => ({ ...f, name: v }))}
            placeholder="如：Q4 交付联合团队"
            width="100%"
            allowClear={false}
          />
        </FormField>
        <FormField label="编码（选填）">
          <TextInput
            value={form.code}
            onChange={(v) => setForm((f) => ({ ...f, code: v }))}
            placeholder="租户内唯一"
            width="100%"
          />
        </FormField>
        <FormField label="说明">
          <TextArea
            value={form.description}
            onChange={(v) => setForm((f) => ({ ...f, description: v }))}
            rows={2}
          />
        </FormField>
        {!editingId && (
          <FormField label="初始成员（可跨部门多选，创建后也可在成员管理中调整）">
            <SelectInput
              value={initialMemberIds}
              onChange={(v) => setInitialMemberIds(Array.isArray(v) ? v : [])}
              mode="multiple"
              showSearch
              placeholder="可留空，创建后再添加"
              width="100%"
              options={userOptions}
            />
          </FormField>
        )}
        <div className="dt-hint-box">
          团队所有者自动拥有管理权与团队数据可见性；创建后可在「成员管理」中添加跨部门成员。
        </div>
      </ModalDialog>

      <ModalDialog
        open={memberOpen}
        title={`成员管理 · ${memberTarget?.name ?? ''}`}
        width={620}
        loading={memberSaving}
        okText="保存成员"
        onClose={() => setMemberOpen(false)}
        onOk={() => void saveMembers()}
      >
        <div className="dt-sys-member-grid">
          <div className="dt-sys-member-col">
            <div className="dt-sys-member-heading">已选成员（{memberIds.length}）</div>
            {!selectedMembers.length ? (
              <Empty text="暂无成员" />
            ) : (
              selectedMembers.map((u) => (
                <div key={u.id} className="dt-sys-member-row">
                  <span>
                    {u.name} <span className="dt-sys-muted">({u.dept_name || '未分配部门'})</span>
                  </span>
                  <Button
                    variant="link"
                    size="sm"
                    onClick={() => setMemberIds((ids) => ids.filter((id) => id !== u.id))}
                  >
                    移除
                  </Button>
                </div>
              ))
            )}
          </div>
          <div className="dt-sys-member-col">
            <div className="dt-sys-member-heading">同租户成员（按部门分组，可跨部门选择）</div>
            <SelectInput
              value={memberIds}
              onChange={(v) => setMemberIds(Array.isArray(v) ? v : [])}
              mode="multiple"
              showSearch
              placeholder="搜索并选择成员"
              width="100%"
              options={userOptions}
            />
          </div>
        </div>
        <div className="dt-hint-box">团队成员可跨部门协作；所有人均须属于当前租户且处于启用状态。</div>
      </ModalDialog>

      <ModalDialog
        open={transferOpen}
        title={`转移团队 · ${transferTarget?.name ?? ''}`}
        width={480}
        loading={transferring}
        okText="确认转移"
        onClose={() => setTransferOpen(false)}
        onOk={() => void submitTransfer()}
      >
        <FormField label="新的所有者">
          <SelectInput
            value={transferOwnerId}
            onChange={(v) => setTransferOwnerId(String(v ?? ''))}
            placeholder="选择同租户活跃成员"
            width="100%"
            showSearch
            options={userOptions}
          />
        </FormField>
        <div className="dt-hint-box">
          转移后你将立即失去该团队的管理权限（若仍是成员则保留成员身份）；其他模块中的团队关联不受影响。
        </div>
      </ModalDialog>
    </PagePanel>
  )
}

export default TeamPage
