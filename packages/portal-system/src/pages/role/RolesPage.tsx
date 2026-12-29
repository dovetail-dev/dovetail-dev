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
  TextArea,
  TextInput,
  ToolbarSpacer,
  TreeCheck,
  type Column,
  type TreeOption,
} from '@dovetail-dev/ui'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Pager } from '../../components/Pager'
import { TotalHint } from '../../components/TotalHint'
import { SCOPE_LABELS, STATUS_OPTIONS } from '../../utils/constants'
import { errorMessage, skippedText, summarize } from '../../utils/format'
import type {
  BatchDeleteResult,
  BatchSkipped,
  BatchStatusResult,
  MenuItem,
  RoleItem,
  RolePayload,
} from '../../types'

interface RoleForm {
  name: string
  code: string
  data_scope: string
  description: string
  menu_ids: string[]
}

const EMPTY_FORM: RoleForm = { name: '', code: '', data_scope: 'self', description: '', menu_ids: [] }

function toTreeOptions(items: MenuItem[]): TreeOption[] {
  return items.map((item) => ({
    key: item.id,
    title: item.name,
    children: item.children?.length ? toTreeOptions(item.children) : undefined,
  }))
}

export function RolesPage() {
  const { api, auth, notify, confirm } = useDovetail()
  const canCreate = auth.hasPermission('system:role:create')
  const canGrant = auth.hasPermission('system:role:grant')
  const canDelete = auth.hasPermission('system:role:delete')
  const canBatch = canGrant || canDelete
  const canRowAction = auth.hasAnyPermission('system:role:create', 'system:role:grant', 'system:role:delete')

  const [rows, setRows] = useState<RoleItem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [batching, setBatching] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [status, setStatus] = useState('')
  const [applied, setApplied] = useState({ keyword: '', status: '', page: 1, size: 20 })
  const [tick, setTick] = useState(0)
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])
  const [selectedRows, setSelectedRows] = useState<RoleItem[]>([])
  const [menuTree, setMenuTree] = useState<MenuItem[]>([])

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<RoleForm>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const [copyTarget, setCopyTarget] = useState<RoleItem | null>(null)
  const [copyName, setCopyName] = useState('')
  const [copyCode, setCopyCode] = useState('')
  const [copying, setCopying] = useState(false)

  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    setLoading(true)
    api
      .get<{ items: RoleItem[]; total: number }>('api/v1/roles', {
        page_no: applied.page,
        page_size: applied.size,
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

  useEffect(() => {
    api
      .get<MenuItem[]>('api/v1/menus/tree')
      .then((d) => setMenuTree(d || []))
      .catch(() => setMenuTree([]))
  }, [api])

  function clearSelection() {
    setSelectedKeys([])
    setSelectedRows([])
  }

  function search() {
    clearSelection()
    setApplied((a) => ({ keyword: keyword.trim(), status, page: 1, size: a.size }))
  }

  function resetFilters() {
    setKeyword('')
    setStatus('')
    clearSelection()
    setApplied((a) => ({ keyword: '', status: '', page: 1, size: a.size }))
  }

  function openCreate() {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setDialogOpen(true)
  }

  function openEdit(row: RoleItem) {
    setEditingId(row.id)
    setForm({
      name: row.name,
      code: row.code,
      data_scope: row.data_scope,
      description: row.description ?? '',
      menu_ids: [...(row.menu_ids || [])],
    })
    setDialogOpen(true)
  }

  async function save() {
    if (!form.name || (!editingId && !form.code)) {
      notify('请填写角色名称与编码', 'warning')
      return
    }
    setSaving(true)
    try {
      if (editingId) {
        await api.put(`api/v1/roles/${editingId}`, {
          name: form.name,
          data_scope: form.data_scope,
          description: form.description,
          menu_ids: form.menu_ids,
        })
      } else {
        const payload: RolePayload = {
          name: form.name,
          code: form.code,
          data_scope: form.data_scope,
          description: form.description,
          menu_ids: form.menu_ids,
        }
        await api.post('api/v1/roles', payload)
      }
      notify('保存成功，权限即时生效', 'success')
      setDialogOpen(false)
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  function openCopy(row: RoleItem) {
    setCopyTarget(row)
    setCopyName(`${row.name} 副本`)
    setCopyCode(`${row.code}_copy`)
  }

  async function submitCopy() {
    if (!copyTarget) return
    if (!copyName.trim() || !copyCode.trim()) {
      notify('请填写新角色名称与编码', 'warning')
      return
    }
    setCopying(true)
    try {
      await api.post(`api/v1/roles/${copyTarget.id}/copy`, { name: copyName.trim(), code: copyCode.trim() })
      notify('角色已复制', 'success')
      setCopyTarget(null)
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setCopying(false)
    }
  }

  async function removeRole(row: RoleItem) {
    const ok = await confirm({
      title: '删除角色',
      message: `确认删除角色「${row.name}」？拥有该角色的成员将自动解绑。`,
      danger: true,
    })
    if (!ok) return
    try {
      await api.delete(`api/v1/roles/${row.id}`)
      notify('角色已删除', 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  async function batchAction(next: 'active' | 'disabled' | 'delete') {
    const ids = selectedRows.map((row) => row.id)
    if (!ids.length) {
      notify('请先勾选角色', 'warning')
      return
    }
    const action = next === 'active' ? '启用' : next === 'disabled' ? '停用' : '删除'
    const preview = summarize(selectedRows)
    const tip =
      next === 'delete'
        ? `将删除「${preview}」等 ${ids.length} 个角色；内置角色会跳过，拥有这些角色的成员将自动解绑。确认继续？`
        : next === 'disabled'
          ? `将停用「${preview}」等 ${ids.length} 个角色；内置角色会跳过。确认继续？`
          : `将启用「${preview}」等 ${ids.length} 个角色，确认继续？`
    const ok = await confirm({ title: `批量${action}角色`, message: tip, danger: next === 'delete' })
    if (!ok) return
    setBatching(true)
    try {
      let count = 0
      let skipped: BatchSkipped[] = []
      if (next === 'delete') {
        const result = await api.post<BatchDeleteResult>('api/v1/roles/batch-delete', { ids })
        count = result.deleted ?? 0
        skipped = result.skipped || []
      } else {
        const result = await api.post<BatchStatusResult>('api/v1/roles/batch-status', { ids, status: next })
        count = result.updated ?? 0
        skipped = result.skipped || []
      }
      if (skipped.length)
        notify(`已${action} ${count} 个角色，跳过 ${skipped.length} 个：${skippedText(skipped)}`, 'warning')
      else notify(`已${action} ${count} 个角色`, 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setBatching(false)
      clearSelection()
    }
  }

  const columns = useMemo<Array<Column<RoleItem>>>(() => {
    const list: Array<Column<RoleItem>> = [
      { key: 'name', title: '角色名称', width: 150, render: (r) => r.name },
      { key: 'code', title: '编码', width: 150, render: (r) => <span className="dt-mono">{r.code}</span> },
      {
        key: 'data_scope',
        title: '数据范围',
        width: 110,
        render: (r) => <span className="dt-mono">{SCOPE_LABELS[r.data_scope] ?? r.data_scope}</span>,
      },
      {
        key: 'source',
        title: '来源',
        width: 90,
        render: (r) => <TagBox>{r.is_builtin ? '内置' : '自定义'}</TagBox>,
      },
      { key: 'description', title: '说明', width: 200, ellipsis: true, render: (r) => r.description || '—' },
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
            {canGrant && (
              <Button variant="link" size="sm" onClick={() => openEdit(r)}>
                授权
              </Button>
            )}
            {canCreate && (
              <Button variant="link" size="sm" onClick={() => openCopy(r)}>
                复制
              </Button>
            )}
            {canDelete && !r.is_builtin && (
              <Button variant="link" size="sm" onClick={() => void removeRole(r)}>
                删除
              </Button>
            )}
          </>
        ),
      })
    }
    return list
  }, [canRowAction, canGrant, canCreate, canDelete])

  const treeOptions = useMemo(() => toTreeOptions(menuTree), [menuTree])

  return (
    <PagePanel
      search={
        <>
          <TextInput
            value={keyword}
            onChange={setKeyword}
            placeholder="搜索角色名称 / 编码"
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
          <Button onClick={search}>查询</Button>
          <Button onClick={resetFilters}>重置</Button>
          <ToolbarSpacer />
          <TotalHint total={total} selected={selectedRows.length} />
        </>
      }
      toolbar={
        <>
          {canCreate && (
            <Button variant="primary" onClick={openCreate}>
              新增角色
            </Button>
          )}
          {canGrant && (
            <Button
              disabled={!selectedRows.length}
              loading={batching}
              onClick={() => void batchAction('active')}
            >
              批量启用
            </Button>
          )}
          {canGrant && (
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
        emptyText="暂无角色"
      />

      <ModalDialog
        open={dialogOpen}
        title={editingId ? `编辑角色 · ${form.name}` : '新增角色'}
        width={560}
        loading={saving}
        okText="保存授权"
        onClose={() => setDialogOpen(false)}
        onOk={() => void save()}
      >
        <FormField label="角色名称">
          <TextInput
            value={form.name}
            onChange={(v) => setForm((f) => ({ ...f, name: v }))}
            width="100%"
            allowClear={false}
          />
        </FormField>
        <FormField label="角色编码">
          <TextInput
            value={form.code}
            onChange={(v) => setForm((f) => ({ ...f, code: v }))}
            width="100%"
            disabled={Boolean(editingId)}
            allowClear={false}
          />
        </FormField>
        <FormField label="数据范围">
          <SelectInput
            value={form.data_scope}
            onChange={(v) => setForm((f) => ({ ...f, data_scope: String(v ?? 'self') }))}
            width="100%"
            allowClear={false}
            options={[
              { label: '本人', value: 'self' },
              { label: '本团队', value: 'team' },
              { label: '本部门', value: 'dept' },
              { label: '本租户', value: 'tenant' },
            ]}
          />
        </FormField>
        <FormField label="说明">
          <TextArea
            value={form.description}
            onChange={(v) => setForm((f) => ({ ...f, description: v }))}
            rows={2}
          />
        </FormField>
        <FormField label="菜单与权限点">
          <TreeCheck
            treeData={treeOptions}
            checkedKeys={form.menu_ids}
            onChange={(keys) => setForm((f) => ({ ...f, menu_ids: keys }))}
          />
        </FormField>
      </ModalDialog>

      <ModalDialog
        open={Boolean(copyTarget)}
        title="复制角色"
        width={440}
        loading={copying}
        okText="确认复制"
        onClose={() => setCopyTarget(null)}
        onOk={() => void submitCopy()}
      >
        <FormField label="新角色名称" required>
          <TextInput value={copyName} onChange={setCopyName} width="100%" allowClear={false} />
        </FormField>
        <FormField label="新角色编码（唯一）" required>
          <TextInput value={copyCode} onChange={setCopyCode} width="100%" allowClear={false} />
        </FormField>
      </ModalDialog>
    </PagePanel>
  )
}

export default RolesPage
