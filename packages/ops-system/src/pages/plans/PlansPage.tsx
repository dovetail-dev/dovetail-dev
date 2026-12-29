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
  type Column,
} from '@dovetail-dev/ui'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { TotalHint } from '../../components/TotalHint'
import { useRowSelection } from '../../hooks/useRowSelection'
import { STATUS_OPTIONS } from '../../utils/constants'
import { errorMessage, previewLabels, skippedText } from '../../utils/format'
import type { BatchDeleteResult, BatchStatusResult, FeatureOption, PlanItem, PlanPayload } from '../../types'

interface PlanForm {
  name: string
  code: string
  is_default: boolean
  sort: number
  max_users: number
  max_roles: number
  max_departments: number
  max_positions: number
  log_retention_days: number
  description: string
  feature_ids: string[]
}

const EMPTY_FORM: PlanForm = {
  name: '',
  code: '',
  is_default: false,
  sort: 0,
  max_users: 0,
  max_roles: 0,
  max_departments: 0,
  max_positions: 0,
  log_retention_days: 30,
  description: '',
  feature_ids: [],
}

function limitLabel(value: number): string {
  return value === 0 ? '不限' : String(value)
}

export function PlansPage() {
  const { api, auth, notify, confirm } = useDovetail()
  const canCreate = auth.hasPermission('ops:plan:create')
  const canUpdate = auth.hasPermission('ops:plan:update')
  const canToggle = auth.hasPermission('ops:plan:toggle')
  const canDelete = auth.hasPermission('ops:plan:delete')
  const canBatch = canToggle || canDelete
  const canRowAction = canCreate || canUpdate || canToggle

  const [rows, setRows] = useState<PlanItem[]>([])
  const [loading, setLoading] = useState(false)
  const [batching, setBatching] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [status, setStatus] = useState('')
  const [applied, setApplied] = useState({ keyword: '', status: '' })
  const [tick, setTick] = useState(0)
  const { selectedKeys, setSelectedKeys, selectedRows, setSelectedRows, clear } = useRowSelection<PlanItem>()

  const [featureOptions, setFeatureOptions] = useState<FeatureOption[]>([])
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<PlanForm>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    setLoading(true)
    Promise.all([
      api.get<{ items: PlanItem[]; total: number }>('api/v1/plans', {
        keyword: applied.keyword || undefined,
        status: applied.status || undefined,
      }),
      api.get<FeatureOption[]>('api/v1/features/options'),
    ])
      .then(([plans, options]) => {
        setRows(plans.items || [])
        setFeatureOptions(options || [])
        clear()
      })
      .catch((err) => notify(errorMessage(err), 'error'))
      .finally(() => setLoading(false))
  }, [api, applied, tick, notify, clear])

  function search() {
    clear()
    setApplied({ keyword: keyword.trim(), status })
  }

  function resetFilters() {
    setKeyword('')
    setStatus('')
    clear()
    setApplied({ keyword: '', status: '' })
  }

  function openCreate() {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setDialogOpen(true)
  }

  function openEdit(row: PlanItem) {
    setEditingId(row.id)
    setForm({
      name: row.name,
      code: row.code,
      is_default: row.is_default,
      sort: row.sort,
      max_users: row.max_users,
      max_roles: row.max_roles,
      max_departments: row.max_departments,
      max_positions: row.max_positions,
      log_retention_days: row.log_retention_days,
      description: row.description ?? '',
      feature_ids: [...(row.feature_ids || [])],
    })
    setDialogOpen(true)
  }

  async function save() {
    if (!form.name.trim() || (!editingId && !form.code.trim())) {
      notify('请填写套餐名称与编码', 'warning')
      return
    }
    setSaving(true)
    try {
      const payload: PlanPayload = { ...form }
      if (editingId) {
        await api.put(`api/v1/plans/${editingId}`, payload)
      } else {
        await api.post('api/v1/plans', payload)
      }
      notify('保存成功，已同步订阅租户的菜单', 'success')
      setDialogOpen(false)
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  async function toggleRow(row: PlanItem) {
    const next = row.status === 'active' ? 'disabled' : 'active'
    const ok = await confirm({
      title: '套餐状态',
      message: `确认${next === 'disabled' ? '停用' : '启用'}套餐「${row.name}」？`,
      danger: next === 'disabled',
    })
    if (!ok) return
    try {
      await api.patch(`api/v1/plans/${row.id}/status`, undefined, { status: next })
      notify('状态已更新', 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  async function batchAction(next: 'active' | 'disabled' | 'delete') {
    const ids = selectedRows.map((row) => row.id)
    if (!ids.length) {
      notify('请先勾选套餐', 'warning')
      return
    }
    const action = next === 'active' ? '启用' : next === 'disabled' ? '停用' : '删除'
    const preview = previewLabels(selectedRows.map((row) => ({ code: row.code })))
    const tip =
      next === 'delete'
        ? `将删除「${preview}」等 ${ids.length} 个套餐；默认套餐或仍有租户订阅的会跳过。确认继续？`
        : next === 'disabled'
          ? `将停用「${preview}」等 ${ids.length} 个套餐；仍有租户订阅的会跳过。确认继续？`
          : `将启用「${preview}」等 ${ids.length} 个套餐，确认继续？`
    const ok = await confirm({ title: `批量${action}套餐`, message: tip, danger: next === 'delete' })
    if (!ok) return
    setBatching(true)
    try {
      if (next === 'delete') {
        const result = await api.post<BatchDeleteResult>('api/v1/plans/batch-delete', { ids })
        if (result.skipped?.length) {
          notify(
            `已删除 ${result.deleted} 个套餐，跳过 ${result.skipped.length} 个：${skippedText(result.skipped)}`,
            'warning',
          )
        } else {
          notify(`已删除 ${result.deleted} 个套餐`, 'success')
        }
      } else {
        const result = await api.post<BatchStatusResult>('api/v1/plans/batch-status', { ids, status: next })
        if (result.skipped?.length) {
          notify(
            `已${action} ${result.updated} 个套餐，跳过 ${result.skipped.length} 个：${skippedText(result.skipped)}`,
            'warning',
          )
        } else {
          notify(`已${action} ${result.updated} 个套餐`, 'success')
        }
      }
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setBatching(false)
    }
  }

  const columns = useMemo<Array<Column<PlanItem>>>(() => {
    const list: Array<Column<PlanItem>> = [
      { key: 'name', title: '套餐名称', width: 140, render: (r) => r.name },
      { key: 'code', title: '编码', width: 120, render: (r) => <span className="dt-mono">{r.code}</span> },
      {
        key: 'quota',
        title: '配额（用户/角色/部门/岗位）',
        width: 220,
        render: (r) => (
          <span className="dt-mono">
            {limitLabel(r.max_users)} / {limitLabel(r.max_roles)} / {limitLabel(r.max_departments)} /{' '}
            {limitLabel(r.max_positions)}
          </span>
        ),
      },
      {
        key: 'log_retention_days',
        title: '日志保留',
        width: 110,
        render: (r) => `${r.log_retention_days} 天`,
      },
      {
        key: 'features',
        title: '功能',
        width: 200,
        render: (r) => {
          const ids = r.feature_ids || []
          if (!ids.length) return '—'
          return (
            <>
              {ids.map((id) => (
                <TagBox key={id}>{featureOptions.find((f) => f.id === id)?.name || id}</TagBox>
              ))}
            </>
          )
        },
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
              <Button variant="link" size="sm" onClick={() => void toggleRow(r)}>
                {r.status === 'active' ? '停用' : '启用'}
              </Button>
            )}
          </>
        ),
      })
    }
    return list
  }, [canRowAction, canUpdate, canToggle, featureOptions])

  const featureSelectOptions = useMemo(
    () => featureOptions.map((item) => ({ label: `${item.name}（${item.code}）`, value: item.id })),
    [featureOptions],
  )

  return (
    <PagePanel
      search={
        <>
          <TextInput
            value={keyword}
            onChange={setKeyword}
            placeholder="搜索套餐名称 / 编码"
            width={240}
            onEnter={search}
          />
          <SelectInput
            value={status}
            onChange={(v) => setStatus(String(v ?? ''))}
            placeholder="状态"
            width={120}
            options={STATUS_OPTIONS}
          />
          <Button variant="primary" onClick={search}>
            查询
          </Button>
          <Button onClick={resetFilters}>重置</Button>
          <ToolbarSpacer />
          <TotalHint total={rows.length} selected={selectedRows.length} />
        </>
      }
      toolbar={
        <>
          {canCreate && (
            <Button variant="primary" onClick={openCreate}>
              新增套餐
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
        emptyText="暂无套餐"
      />

      <ModalDialog
        open={dialogOpen}
        title={editingId ? '编辑套餐' : '新增套餐'}
        width={640}
        loading={saving}
        onClose={() => setDialogOpen(false)}
        onOk={() => void save()}
      >
        <FormField label="套餐名称">
          <TextInput
            value={form.name}
            onChange={(v) => setForm((f) => ({ ...f, name: v }))}
            width="100%"
            allowClear={false}
          />
        </FormField>
        <FormField label="套餐编码">
          <TextInput
            value={form.code}
            onChange={(v) => setForm((f) => ({ ...f, code: v }))}
            width="100%"
            disabled={Boolean(editingId)}
            placeholder="小写字母、数字、下划线、短横线"
            allowClear={false}
          />
        </FormField>
        <FormField label="套餐功能" hint="仅已发布功能可勾选；保存后自动对账订阅租户的菜单。">
          <SelectInput
            value={form.feature_ids}
            onChange={(v) => setForm((f) => ({ ...f, feature_ids: Array.isArray(v) ? v : [] }))}
            options={featureSelectOptions}
            mode="multiple"
            placeholder="选择该套餐包含的功能"
            width="100%"
          />
        </FormField>
        <div className="dt-ops-quota-grid">
          <FormField label="用户上限">
            <NumberInput
              value={form.max_users}
              onChange={(v) => setForm((f) => ({ ...f, max_users: v ?? 0 }))}
              min={0}
              width="100%"
            />
          </FormField>
          <FormField label="角色上限">
            <NumberInput
              value={form.max_roles}
              onChange={(v) => setForm((f) => ({ ...f, max_roles: v ?? 0 }))}
              min={0}
              width="100%"
            />
          </FormField>
          <FormField label="部门上限">
            <NumberInput
              value={form.max_departments}
              onChange={(v) => setForm((f) => ({ ...f, max_departments: v ?? 0 }))}
              min={0}
              width="100%"
            />
          </FormField>
          <FormField label="岗位上限">
            <NumberInput
              value={form.max_positions}
              onChange={(v) => setForm((f) => ({ ...f, max_positions: v ?? 0 }))}
              min={0}
              width="100%"
            />
          </FormField>
          <FormField label="日志保留天数">
            <NumberInput
              value={form.log_retention_days}
              onChange={(v) => setForm((f) => ({ ...f, log_retention_days: v ?? 0 }))}
              min={0}
              width="100%"
            />
          </FormField>
          <FormField label="排序">
            <NumberInput
              value={form.sort}
              onChange={(v) => setForm((f) => ({ ...f, sort: v ?? 0 }))}
              min={0}
              width="100%"
            />
          </FormField>
        </div>
        <div className="dt-ops-muted dt-ops-gap">配额填 0 表示不限。</div>
        <FormField label="说明">
          <TextArea
            value={form.description}
            onChange={(v) => setForm((f) => ({ ...f, description: v }))}
            rows={2}
          />
        </FormField>
      </ModalDialog>
    </PagePanel>
  )
}

export default PlansPage
