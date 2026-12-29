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
  TagBox,
  TextArea,
  TextInput,
  ToolbarSpacer,
  formatDateTime,
  type Column,
} from '@dovetail-dev/ui'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Pager } from '../../components/Pager'
import { TotalHint } from '../../components/TotalHint'
import { useRowSelection } from '../../hooks/useRowSelection'
import { STATUS_OPTIONS } from '../../utils/constants'
import { errorMessage, previewLabels, skippedText } from '../../utils/format'
import type {
  PlanItem,
  SubscriptionItem,
  TenantBatchDeleteResult,
  TenantItem,
  TenantPayload,
} from '../../types'

interface TenantForm {
  name: string
  code: string
  description: string
  plan_code: string
  max_storage_mb: number
}

const EMPTY_FORM: TenantForm = { name: '', code: '', description: '', plan_code: '', max_storage_mb: 0 }

const PLAN_STATUS_TEXT: Record<string, string> = { active: '生效中', grace: '宽限期', expired: '已到期' }
const CHANGE_TYPE_TEXT: Record<string, string> = {
  create: '开通',
  upgrade: '升级',
  downgrade: '降级',
  renew: '续费',
}

export function TenantsPage() {
  const { api, auth, notify, confirm } = useDovetail()
  const canCreate = auth.hasPermission('ops:tenant:create')
  const canToggle = auth.hasPermission('ops:tenant:toggle')
  const canPlan = auth.hasPermission('ops:tenant:plan')
  const canDelete = auth.hasPermission('ops:tenant:delete')
  const canBatch = canToggle || canDelete
  const canRowAction = auth.hasAnyPermission('ops:tenant:create', 'ops:tenant:toggle', 'ops:tenant:plan')

  const [rows, setRows] = useState<TenantItem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [batching, setBatching] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [status, setStatus] = useState('')
  const [planCode, setPlanCode] = useState('')
  const [applied, setApplied] = useState({ page: 1, size: 20, keyword: '', status: '', planCode: '' })
  const [tick, setTick] = useState(0)
  const { selectedKeys, setSelectedKeys, selectedRows, setSelectedRows, clear } =
    useRowSelection<TenantItem>()

  const [plans, setPlans] = useState<PlanItem[]>([])
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<TenantForm>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const [planDialog, setPlanDialog] = useState<{
    open: boolean
    target: TenantItem | null
    planId: string
    reason: string
    saving: boolean
  }>({ open: false, target: null, planId: '', reason: '', saving: false })
  const [history, setHistory] = useState<{
    open: boolean
    target: TenantItem | null
    rows: SubscriptionItem[]
  }>({ open: false, target: null, rows: [] })

  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    api
      .get<{ items: PlanItem[]; total: number }>('api/v1/plans', { status: 'active' })
      .then((data) => setPlans(data.items || []))
      .catch(() => setPlans([]))
  }, [api])

  useEffect(() => {
    setLoading(true)
    api
      .get<{ items: TenantItem[]; total: number }>('api/v1/tenants', {
        page_no: applied.page,
        page_size: applied.size,
        keyword: applied.keyword || undefined,
        status: applied.status || undefined,
      })
      .then((data) => {
        const items = data.items || []
        // 套餐筛选在前端做（租户页数据量小，后端保持简单分页契约）
        const filtered = applied.planCode
          ? items.filter((item) => item.plan_code === applied.planCode)
          : items
        setRows(filtered)
        setTotal(applied.planCode ? filtered.length : data.total || 0)
        clear()
      })
      .catch((err) => notify(errorMessage(err), 'error'))
      .finally(() => setLoading(false))
  }, [api, applied, tick, notify, clear])

  function search(nextPlanCode = planCode) {
    clear()
    setApplied({ page: 1, size: applied.size, keyword: keyword.trim(), status, planCode: nextPlanCode })
  }

  function resetFilters() {
    setKeyword('')
    setStatus('')
    setPlanCode('')
    clear()
    setApplied((a) => ({ page: 1, size: a.size, keyword: '', status: '', planCode: '' }))
  }

  function planName(code: string | null): string {
    return plans.find((item) => item.code === code)?.name || code || '—'
  }

  function openCreate() {
    setEditingId(null)
    setForm({ ...EMPTY_FORM, plan_code: plans.find((item) => item.is_default)?.code || '' })
    setDialogOpen(true)
  }

  function openEdit(row: TenantItem) {
    setEditingId(row.id)
    setForm({
      name: row.name,
      code: row.code,
      description: row.description ?? '',
      plan_code: row.plan_code ?? '',
      max_storage_mb: row.max_storage_mb ?? 0,
    })
    setDialogOpen(true)
  }

  async function save() {
    if (!form.name.trim() || (!editingId && !form.code.trim())) {
      notify('请填写租户名称与编码', 'warning')
      return
    }
    setSaving(true)
    try {
      if (editingId) {
        await api.put(`api/v1/tenants/${editingId}`, {
          name: form.name,
          description: form.description,
          max_storage_mb: form.max_storage_mb ?? 0,
        })
      } else {
        const payload: TenantPayload = {
          name: form.name,
          code: form.code,
          description: form.description,
          plan_code: form.plan_code || undefined,
          max_storage_mb: form.max_storage_mb ?? 0,
        }
        await api.post('api/v1/tenants', payload)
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

  async function toggleRow(row: TenantItem) {
    const next = row.status === 'active' ? 'disabled' : 'active'
    const ok = await confirm({
      title: next === 'disabled' ? '停用租户' : '启用租户',
      message:
        next === 'disabled'
          ? `停用后「${row.name}」下所有用户将无法登录，数据保留。确认停用？`
          : `确认重新启用「${row.name}」？`,
      danger: next === 'disabled',
    })
    if (!ok) return
    try {
      await api.patch(`api/v1/tenants/${row.id}/status`, undefined, { status: next })
      notify(next === 'disabled' ? '租户已停用' : '租户已启用', 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  async function batchAction(next: 'active' | 'disabled' | 'delete') {
    const ids = selectedRows.map((row) => row.id)
    if (!ids.length) {
      notify('请先勾选租户', 'warning')
      return
    }
    const action = next === 'active' ? '启用' : next === 'disabled' ? '停用' : '删除'
    const preview = previewLabels(selectedRows.map((row) => ({ code: row.code })))
    const tip =
      next === 'delete'
        ? `将删除「${preview}」等 ${ids.length} 个租户；其成员绑定会解除，已登录用户将被强制退出。确认继续？`
        : next === 'disabled'
          ? `将停用「${preview}」等 ${ids.length} 个租户，停用后其成员无法登录。确认继续？`
          : `将启用「${preview}」等 ${ids.length} 个租户，确认继续？`
    const ok = await confirm({ title: `批量${action}租户`, message: tip, danger: next === 'delete' })
    if (!ok) return
    setBatching(true)
    try {
      if (next === 'delete') {
        const result = await api.post<TenantBatchDeleteResult>('api/v1/tenants/batch-delete', { ids })
        if (result.skipped?.length) {
          notify(
            `已删除 ${result.deleted} 个租户，跳过 ${result.skipped.length} 个：${skippedText(result.skipped)}`,
            'warning',
          )
        } else {
          const unbound = result.unbound_members ? `，解除 ${result.unbound_members} 个成员绑定` : ''
          notify(`已删除 ${result.deleted} 个租户${unbound}，已登录用户需重新登录`, 'success')
        }
      } else {
        const result = await api.post<{ updated: number }>('api/v1/tenants/batch-status', {
          ids,
          status: next,
        })
        notify(`已${action} ${result.updated} 个租户`, 'success')
      }
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setBatching(false)
    }
  }

  function openPlan(row: TenantItem) {
    setPlanDialog({ open: true, target: row, planId: row.plan_id || '', reason: '', saving: false })
  }

  async function changePlan() {
    const target = planDialog.target
    if (!target) return
    if (!planDialog.planId) {
      notify('请选择目标套餐', 'warning')
      return
    }
    setPlanDialog((d) => ({ ...d, saving: true }))
    try {
      await api.post(`api/v1/tenants/${target.id}/subscription`, {
        plan_id: planDialog.planId,
        reason: planDialog.reason || undefined,
      })
      notify('套餐已变更，租户菜单已自动对账', 'success')
      setPlanDialog((d) => ({ ...d, open: false }))
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setPlanDialog((d) => ({ ...d, saving: false }))
    }
  }

  function showHistory(row: TenantItem) {
    api
      .get<{ items: SubscriptionItem[]; total: number }>(`api/v1/tenants/${row.id}/subscriptions`)
      .then((data) => setHistory({ open: true, target: row, rows: data.items || [] }))
      .catch((err) => notify(errorMessage(err), 'error'))
  }

  const columns = useMemo<Array<Column<TenantItem>>>(() => {
    const list: Array<Column<TenantItem>> = [
      { key: 'name', title: '租户名称', width: 150, render: (r) => r.name },
      {
        key: 'code',
        title: '租户编码',
        width: 130,
        render: (r) => <span className="dt-mono">{r.code}</span>,
      },
      {
        key: 'plan',
        title: '套餐',
        width: 120,
        render: (r) => <TagBox color="blue">{planName(r.plan_code)}</TagBox>,
      },
      {
        key: 'plan_status',
        title: '套餐状态',
        width: 110,
        render: (r) => (
          <>
            <span className={`status-dot ${r.plan_status}`} />
            {PLAN_STATUS_TEXT[r.plan_status] || r.plan_status}
          </>
        ),
      },
      {
        key: 'plan_expires_at',
        title: '到期时间',
        width: 170,
        render: (r) => (
          <span className="dt-mono dt-ops-muted">
            {r.plan_expires_at ? formatDateTime(r.plan_expires_at) : '不限期'}
          </span>
        ),
      },
      {
        key: 'max_storage_mb',
        title: '本地存储上限',
        width: 120,
        render: (r) => (
          <span className="dt-mono">{r.max_storage_mb ? `${r.max_storage_mb} MB` : '不限'}</span>
        ),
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
      { key: 'description', title: '说明', width: 180, ellipsis: true, render: (r) => r.description || '—' },
    ]
    if (canRowAction) {
      list.push({
        key: 'actions',
        title: '操作',
        width: 280,
        render: (r) => (
          <>
            {canCreate && (
              <Button variant="link" size="sm" onClick={() => openEdit(r)}>
                编辑
              </Button>
            )}
            {canPlan && (
              <Button variant="link" size="sm" onClick={() => openPlan(r)}>
                变更套餐
              </Button>
            )}
            <Button variant="link" size="sm" onClick={() => showHistory(r)}>
              订阅记录
            </Button>
            {canToggle && (
              <Button variant="link" size="sm" onClick={() => void toggleRow(r)}>
                {r.status === 'active' ? '停用' : '启用'}
              </Button>
            )}
          </>
        ),
      })
    }
    return list
  }, [canRowAction, canCreate, canPlan, canToggle, plans])

  return (
    <PagePanel
      search={
        <>
          <TextInput
            value={keyword}
            onChange={setKeyword}
            placeholder="搜索租户名称 / 编码"
            width={220}
            onEnter={() => search()}
          />
          <SelectInput
            value={status}
            onChange={(v) => setStatus(String(v ?? ''))}
            placeholder="状态"
            width={110}
            options={STATUS_OPTIONS}
          />
          <SelectInput
            value={planCode}
            onChange={(v) => {
              const next = String(v ?? '')
              setPlanCode(next)
              search(next)
            }}
            placeholder="套餐"
            width={130}
            options={plans.map((item) => ({ label: item.name, value: item.code }))}
          />
          <Button variant="primary" onClick={() => search()}>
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
              开通租户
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
        emptyText="暂无租户"
      />

      <ModalDialog
        open={dialogOpen}
        title={editingId ? '编辑租户' : '开通租户'}
        width={480}
        loading={saving}
        onClose={() => setDialogOpen(false)}
        onOk={() => void save()}
      >
        <FormField label="租户名称">
          <TextInput
            value={form.name}
            onChange={(v) => setForm((f) => ({ ...f, name: v }))}
            width="100%"
            allowClear={false}
          />
        </FormField>
        <FormField label="租户编码">
          <TextInput
            value={form.code}
            onChange={(v) => setForm((f) => ({ ...f, code: v }))}
            width="100%"
            disabled={Boolean(editingId)}
            placeholder="字母、数字、下划线、短横线"
            allowClear={false}
          />
        </FormField>
        {!editingId && (
          <FormField label="套餐">
            <SelectInput
              value={form.plan_code}
              onChange={(v) => setForm((f) => ({ ...f, plan_code: String(v ?? '') }))}
              options={plans.map((item) => ({ label: item.name, value: item.code }))}
              width="100%"
              allowClear={false}
            />
          </FormField>
        )}
        <FormField label="本地存储上限（MB）" hint="0 表示不限；仅约束租户内置本地存储，自建 S3 不受限。">
          <NumberInput
            value={form.max_storage_mb}
            onChange={(v) => setForm((f) => ({ ...f, max_storage_mb: v ?? 0 }))}
            min={0}
            max={1048576}
            width="100%"
          />
        </FormField>
        <FormField label="说明">
          <TextArea
            value={form.description}
            onChange={(v) => setForm((f) => ({ ...f, description: v }))}
            rows={3}
          />
        </FormField>
      </ModalDialog>

      <ModalDialog
        open={planDialog.open}
        title="变更租户套餐"
        width={480}
        loading={planDialog.saving}
        okText="确认变更"
        onClose={() => setPlanDialog((d) => ({ ...d, open: false }))}
        onOk={() => void changePlan()}
      >
        <div className="dt-ops-dialog-sub">
          租户：{planDialog.target?.name}（{planDialog.target?.code}）
        </div>
        <FormField label="目标套餐">
          <SelectInput
            value={planDialog.planId}
            onChange={(v) => setPlanDialog((d) => ({ ...d, planId: String(v ?? '') }))}
            options={plans.map((item) => ({ label: `${item.name}（${item.code}）`, value: item.id }))}
            width="100%"
            allowClear={false}
          />
        </FormField>
        <FormField label="变更原因">
          <TextArea
            value={planDialog.reason}
            onChange={(v) => setPlanDialog((d) => ({ ...d, reason: v }))}
            rows={2}
          />
        </FormField>
        <div className="dt-ops-muted">
          保存后立即对该租户执行菜单对账：新增功能自动上线，移除功能仅隐藏不删除。
        </div>
      </ModalDialog>

      <ModalDialog
        open={history.open}
        title={`订阅变更记录${history.target ? ` · ${history.target.name}` : ''}`}
        width={820}
        footer={<Button onClick={() => setHistory((h) => ({ ...h, open: false }))}>关闭</Button>}
        onClose={() => setHistory((h) => ({ ...h, open: false }))}
      >
        <DataTable
          columns={[
            { key: 'plan_name', title: '套餐', width: 120, render: (r: SubscriptionItem) => r.plan_name },
            {
              key: 'change_type',
              title: '变更类型',
              width: 100,
              render: (r: SubscriptionItem) => CHANGE_TYPE_TEXT[r.change_type] || r.change_type,
            },
            {
              key: 'start_at',
              title: '起始时间',
              width: 170,
              render: (r: SubscriptionItem) => formatDateTime(r.start_at),
            },
            {
              key: 'end_at',
              title: '结束时间',
              width: 170,
              render: (r: SubscriptionItem) => (r.end_at ? formatDateTime(r.end_at) : '—'),
            },
            {
              key: 'user_name',
              title: '操作人',
              width: 110,
              render: (r: SubscriptionItem) => r.user_name || '—',
            },
            {
              key: 'reason',
              title: '原因',
              width: 160,
              ellipsis: true,
              render: (r: SubscriptionItem) => r.reason || '—',
            },
          ]}
          data={history.rows}
          rowKey={(r) => r.id}
          emptyText="暂无订阅记录"
        />
      </ModalDialog>
    </PagePanel>
  )
}

export default TenantsPage
