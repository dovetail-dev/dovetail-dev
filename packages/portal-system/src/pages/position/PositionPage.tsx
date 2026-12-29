import { useDovetail } from '@dovetail-dev/core'
import {
  Button,
  DataTable,
  FormField,
  ModalDialog,
  NumberInput,
  PagePanel,
  StatusDot,
  TextInput,
  ToolbarSpacer,
  TreeSelectInput,
  type Column,
} from '@dovetail-dev/ui'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { DeptTree } from '../../components/DeptTree'
import { TotalHint } from '../../components/TotalHint'
import { deptTreeOptions } from '../../utils/dept'
import { errorMessage, skippedText, summarize } from '../../utils/format'
import type {
  BatchDeleteResult,
  BatchSkipped,
  BatchStatusResult,
  DeptItem,
  PositionItem,
  PositionPayload,
} from '../../types'

interface PositionForm {
  name: string
  code: string
  dept_id: string | null
  sort: number
}

const EMPTY_FORM: PositionForm = { name: '', code: '', dept_id: null, sort: 0 }

export function PositionPage() {
  const { api, auth, notify, confirm } = useDovetail()
  const canCreate = auth.hasPermission('system:position:create')
  const canUpdate = auth.hasPermission('system:position:update')
  const canDelete = auth.hasPermission('system:position:delete')
  const canBatch = canUpdate || canDelete
  const canRowAction = auth.hasAnyPermission('system:position:update', 'system:position:delete')

  const [rows, setRows] = useState<PositionItem[]>([])
  const [loading, setLoading] = useState(false)
  const [batching, setBatching] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [deptId, setDeptId] = useState<string | null>(null)
  const [applied, setApplied] = useState({ keyword: '', deptId: null as string | null })
  const [tick, setTick] = useState(0)
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])
  const [selectedRows, setSelectedRows] = useState<PositionItem[]>([])
  const [deptTree, setDeptTree] = useState<DeptItem[]>([])

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<PositionForm>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    setLoading(true)
    api
      .get<PositionItem[]>('api/v1/positions', {
        keyword: applied.keyword || undefined,
        dept_id: applied.deptId ?? undefined,
      })
      .then((data) => setRows(data || []))
      .catch((err) => notify(errorMessage(err), 'error'))
      .finally(() => setLoading(false))
  }, [api, applied, tick, notify])

  useEffect(() => {
    api
      .get<DeptItem[]>('api/v1/departments/tree')
      .then((d) => setDeptTree(d || []))
      .catch(() => setDeptTree([]))
  }, [api, tick])

  function clearSelection() {
    setSelectedKeys([])
    setSelectedRows([])
  }

  function search() {
    clearSelection()
    setApplied({ keyword: keyword.trim(), deptId })
  }

  function resetFilters() {
    setKeyword('')
    setDeptId(null)
    clearSelection()
    setApplied({ keyword: '', deptId: null })
  }

  function onDeptChange(id: string | null) {
    setDeptId(id)
    setKeyword('')
    clearSelection()
    setApplied({ keyword: '', deptId: id })
  }

  function openCreate() {
    setEditingId(null)
    setForm({ name: '', code: '', dept_id: deptId, sort: 0 })
    setDialogOpen(true)
  }

  function openEdit(row: PositionItem) {
    setEditingId(row.id)
    setForm({ name: row.name, code: row.code ?? '', dept_id: row.dept_id, sort: row.sort })
    setDialogOpen(true)
  }

  async function save() {
    if (!form.name.trim()) {
      notify('请填写岗位名称', 'warning')
      return
    }
    if (!form.dept_id) {
      notify('请选择所属部门', 'warning')
      return
    }
    setSaving(true)
    try {
      const payload: PositionPayload = {
        name: form.name.trim(),
        dept_id: form.dept_id,
        code: form.code.trim() || null,
        sort: form.sort ?? 0,
      }
      if (editingId) await api.put(`api/v1/positions/${editingId}`, payload)
      else await api.post('api/v1/positions', payload)
      notify('保存成功', 'success')
      setDialogOpen(false)
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  async function remove(row: PositionItem) {
    const ok = await confirm({
      title: '删除岗位',
      message: `确定删除岗位「${row.name}」吗？若仍有启用用户关联将被阻止。`,
      danger: true,
    })
    if (!ok) return
    try {
      await api.delete(`api/v1/positions/${row.id}`)
      notify('岗位已删除', 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  async function batchAction(next: 'active' | 'disabled' | 'delete') {
    const ids = selectedRows.map((row) => row.id)
    if (!ids.length) {
      notify('请先勾选岗位', 'warning')
      return
    }
    const action = next === 'active' ? '启用' : next === 'disabled' ? '停用' : '删除'
    const preview = summarize(selectedRows)
    const tip =
      next === 'delete'
        ? `将删除「${preview}」等 ${ids.length} 个岗位；仍有启用用户的会跳过。确认继续？`
        : next === 'disabled'
          ? `将停用「${preview}」等 ${ids.length} 个岗位，确认继续？`
          : `将启用「${preview}」等 ${ids.length} 个岗位，确认继续？`
    const ok = await confirm({ title: `批量${action}岗位`, message: tip, danger: next === 'delete' })
    if (!ok) return
    setBatching(true)
    try {
      let count = 0
      let skipped: BatchSkipped[] = []
      if (next === 'delete') {
        const result = await api.post<BatchDeleteResult>('api/v1/positions/batch-delete', { ids })
        count = result.deleted ?? 0
        skipped = result.skipped || []
      } else {
        const result = await api.post<BatchStatusResult>('api/v1/positions/batch-status', {
          ids,
          status: next,
        })
        count = result.updated ?? 0
        skipped = result.skipped || []
      }
      if (skipped.length)
        notify(`已${action} ${count} 个岗位，跳过 ${skipped.length} 个：${skippedText(skipped)}`, 'warning')
      else notify(`已${action} ${count} 个岗位`, 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setBatching(false)
      clearSelection()
    }
  }

  const columns = useMemo<Array<Column<PositionItem>>>(() => {
    const list: Array<Column<PositionItem>> = [
      { key: 'name', title: '岗位名称', width: 170, render: (r) => r.name },
      {
        key: 'code',
        title: '岗位编码',
        width: 150,
        render: (r) => <span className="dt-mono">{r.code || '—'}</span>,
      },
      { key: 'dept_name', title: '所属部门', width: 150, render: (r) => r.dept_name || '—' },
      {
        key: 'user_count',
        title: '启用用户',
        width: 100,
        align: 'right',
        render: (r) => <span className="dt-mono">{r.user_count}</span>,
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
        width: 160,
        render: (r) => (
          <>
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
  }, [canRowAction, canUpdate, canDelete])

  const treeOptions = useMemo(() => deptTreeOptions(deptTree), [deptTree])

  return (
    <PagePanel
      aside={<DeptTree value={deptId} onChange={onDeptChange} />}
      search={
        <>
          <TextInput
            value={keyword}
            onChange={setKeyword}
            placeholder="搜索岗位名称或编码"
            width={240}
            onEnter={search}
          />
          <Button onClick={search}>查询</Button>
          <Button onClick={resetFilters}>重置</Button>
          <ToolbarSpacer />
          <TotalHint total={rows.length} selected={selectedRows.length} />
        </>
      }
      toolbar={
        <>
          {canCreate && (
            <Button variant="primary" onClick={openCreate}>
              新增岗位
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
        emptyText={deptId ? '该部门暂无岗位' : '请先在左侧选择部门'}
      />

      <ModalDialog
        open={dialogOpen}
        title={editingId ? '编辑岗位' : '新增岗位'}
        width={460}
        loading={saving}
        onClose={() => setDialogOpen(false)}
        onOk={() => void save()}
      >
        <FormField label="岗位名称">
          <TextInput
            value={form.name}
            onChange={(v) => setForm((f) => ({ ...f, name: v }))}
            placeholder="如：团队负责人"
            width="100%"
            allowClear={false}
          />
        </FormField>
        <FormField label="所属部门">
          <TreeSelectInput
            value={form.dept_id}
            treeData={treeOptions}
            placeholder="请选择部门"
            allowClear={false}
            onChange={(v) => setForm((f) => ({ ...f, dept_id: v }))}
          />
        </FormField>
        <FormField label="岗位编码">
          <TextInput
            value={form.code}
            onChange={(v) => setForm((f) => ({ ...f, code: v }))}
            placeholder="选填，租户内唯一"
            width="100%"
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

export default PositionPage
