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
  TreeCheck,
  type Column,
  type Option,
  type TreeOption,
} from '@dovetail-dev/ui'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { TotalHint } from '../../components/TotalHint'
import { useRowSelection } from '../../hooks/useRowSelection'
import { STATUS_OPTIONS } from '../../utils/constants'
import { errorMessage, previewLabels, skippedText } from '../../utils/format'
import type { BatchSkippedItem, OpsMenuItem, OpsRoleItem } from '../../types'

const BUILTIN_OPTIONS: Option[] = [
  { label: '内置角色', value: 'true' },
  { label: '自定义角色', value: 'false' },
]

function toTreeOptions(items: OpsMenuItem[]): TreeOption[] {
  return items.map((item) => ({
    key: item.id,
    title: item.name,
    children: item.children?.length ? toTreeOptions(item.children) : undefined,
  }))
}

interface RoleForm {
  name: string
  code: string
  description: string
  menu_ids: string[]
}

const EMPTY_FORM: RoleForm = { name: '', code: '', description: '', menu_ids: [] }

export function OpsRolesPage() {
  const { api, auth, notify, confirm } = useDovetail()
  const canCreate = auth.hasPermission('ops:role:create')
  const canUpdate = auth.hasPermission('ops:role:update')
  const canDelete = auth.hasPermission('ops:role:delete')
  const canToggle = auth.hasPermission('ops:role:toggle')
  const canBatch = canToggle || canDelete
  const canRowAction = canUpdate || canDelete || canToggle

  const [rows, setRows] = useState<OpsRoleItem[]>([])
  const [loading, setLoading] = useState(false)
  const [batching, setBatching] = useState(false)
  const [menus, setMenus] = useState<OpsMenuItem[]>([])
  const [keyword, setKeyword] = useState('')
  const [status, setStatus] = useState('')
  const [builtin, setBuiltin] = useState('')
  const [applied, setApplied] = useState({ keyword: '', status: '', builtin: '' })
  const [tick, setTick] = useState(0)
  const { selectedKeys, setSelectedKeys, selectedRows, setSelectedRows, clear } =
    useRowSelection<OpsRoleItem>()

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<RoleForm>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    api
      .get<OpsMenuItem[]>('api/v1/menus/tree')
      .then((data) => setMenus(data || []))
      .catch(() => setMenus([]))
  }, [api])

  useEffect(() => {
    setLoading(true)
    api
      .get<OpsRoleItem[]>('api/v1/roles', {
        keyword: applied.keyword || undefined,
        status: applied.status || undefined,
        is_builtin: applied.builtin === '' ? undefined : applied.builtin === 'true',
      })
      .then((data) => {
        setRows(data || [])
        clear()
      })
      .catch((err) => notify(errorMessage(err), 'error'))
      .finally(() => setLoading(false))
  }, [api, applied, tick, notify, clear])

  function search(overrides: Partial<typeof applied> = {}) {
    clear()
    setApplied({ keyword: keyword.trim(), status, builtin, ...overrides })
  }

  function resetFilters() {
    setKeyword('')
    setStatus('')
    setBuiltin('')
    clear()
    setApplied({ keyword: '', status: '', builtin: '' })
  }

  function openCreate() {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setDialogOpen(true)
  }

  async function openEdit(row: OpsRoleItem) {
    try {
      const detail = await api.get<OpsRoleItem>(`api/v1/roles/${row.id}`)
      setEditingId(detail.id)
      setForm({
        name: detail.name,
        code: detail.code,
        description: detail.description ?? '',
        menu_ids: detail.menu_ids || [],
      })
      setDialogOpen(true)
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  async function save() {
    if (!form.name.trim() || (!editingId && !form.code.trim())) {
      notify('请填写角色名称与编码', 'warning')
      return
    }
    setSaving(true)
    try {
      const payload: Record<string, unknown> = {
        name: form.name,
        description: form.description,
        menu_ids: form.menu_ids,
      }
      if (editingId) {
        await api.put(`api/v1/roles/${editingId}`, payload)
      } else {
        await api.post('api/v1/roles', { ...payload, code: form.code })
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

  async function toggleRow(row: OpsRoleItem) {
    const next = row.status === 'active' ? 'disabled' : 'active'
    try {
      await api.patch(`api/v1/roles/${row.id}/status`, undefined, { status: next })
      notify(next === 'active' ? '已启用' : '已停用', 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  async function remove(row: OpsRoleItem) {
    const ok = await confirm({
      title: '提示',
      message: `确认删除角色「${row.name}」？拥有该角色的用户将自动解绑。`,
      danger: true,
    })
    if (!ok) return
    try {
      await api.delete(`api/v1/roles/${row.id}`)
      notify('已删除', 'success')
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
    const preview = previewLabels(selectedRows)
    const tip =
      next === 'delete'
        ? `将删除「${preview}」等 ${ids.length} 个角色；内置角色会跳过，拥有这些角色的用户将自动解绑。确认继续？`
        : next === 'disabled'
          ? `将停用「${preview}」等 ${ids.length} 个角色，对应用户将失去这些角色的权限。确认继续？`
          : `将启用「${preview}」等 ${ids.length} 个角色，确认继续？`
    const ok = await confirm({ title: `批量${action}角色`, message: tip, danger: next === 'delete' })
    if (!ok) return
    setBatching(true)
    try {
      if (next === 'delete') {
        const result = await api.post<{ deleted: number; skipped: BatchSkippedItem[] }>(
          'api/v1/roles/batch-delete',
          { ids },
        )
        if (result.skipped?.length) {
          notify(
            `已删除 ${result.deleted} 个角色，跳过 ${result.skipped.length} 个：${skippedText(result.skipped)}`,
            'warning',
          )
        } else {
          notify(`已删除 ${result.deleted} 个角色`, 'success')
        }
      } else {
        const result = await api.post<{ updated: number }>('api/v1/roles/batch-status', { ids, status: next })
        notify(`已${action} ${result.updated} 个角色`, 'success')
      }
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setBatching(false)
    }
  }

  const columns = useMemo<Array<Column<OpsRoleItem>>>(() => {
    const list: Array<Column<OpsRoleItem>> = [
      { key: 'name', title: '角色名称', width: 150, render: (r) => r.name },
      { key: 'code', title: '编码', width: 130, render: (r) => r.code },
      { key: 'description', title: '说明', width: 180, ellipsis: true, render: (r) => r.description || '—' },
      {
        key: 'is_builtin',
        title: '内置',
        width: 80,
        render: (r) => (r.is_builtin ? <TagBox color="orange">内置</TagBox> : '—'),
      },
      {
        key: 'status',
        title: '状态',
        width: 90,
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
        width: 230,
        render: (r) => (
          <>
            {canUpdate && (
              <Button variant="link" size="sm" onClick={() => void openEdit(r)}>
                授权
              </Button>
            )}
            {canToggle && (
              <Button variant="link" size="sm" onClick={() => void toggleRow(r)}>
                {r.status === 'active' ? '停用' : '启用'}
              </Button>
            )}
            {canDelete && !r.is_builtin && (
              <Button variant="link" size="sm" onClick={() => void remove(r)}>
                删除
              </Button>
            )}
          </>
        ),
      })
    }
    return list
  }, [canRowAction, canUpdate, canToggle, canDelete])

  const treeOptions = useMemo(() => toTreeOptions(menus), [menus])

  return (
    <PagePanel
      search={
        <>
          <TextInput
            value={keyword}
            onChange={setKeyword}
            placeholder="搜索角色名称 / 编码"
            width={220}
            onEnter={() => search()}
          />
          <SelectInput
            value={status}
            onChange={(v) => {
              const next = String(v ?? '')
              setStatus(next)
              search({ status: next })
            }}
            placeholder="状态"
            width={110}
            options={STATUS_OPTIONS}
          />
          <SelectInput
            value={builtin}
            onChange={(v) => {
              const next = String(v ?? '')
              setBuiltin(next)
              search({ builtin: next })
            }}
            placeholder="角色类型"
            width={120}
            options={BUILTIN_OPTIONS}
          />
          <Button variant="primary" onClick={() => search()}>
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
              新增角色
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
        emptyText="暂无角色"
      />

      <ModalDialog
        open={dialogOpen}
        title={editingId ? '编辑角色' : '新增角色'}
        width={520}
        loading={saving}
        okText="确定"
        onClose={() => setDialogOpen(false)}
        onOk={() => void save()}
      >
        <FormField label="名称" required>
          <TextInput
            value={form.name}
            onChange={(v) => setForm((f) => ({ ...f, name: v }))}
            width="100%"
            allowClear={false}
          />
        </FormField>
        <FormField label="编码" required>
          <TextInput
            value={form.code}
            onChange={(v) => setForm((f) => ({ ...f, code: v }))}
            width="100%"
            disabled={Boolean(editingId)}
            allowClear={false}
          />
        </FormField>
        <FormField label="说明">
          <TextInput
            value={form.description}
            onChange={(v) => setForm((f) => ({ ...f, description: v }))}
            width="100%"
          />
        </FormField>
        <FormField label="菜单权限">
          <TreeCheck
            treeData={treeOptions}
            checkedKeys={form.menu_ids}
            onChange={(keys) => setForm((f) => ({ ...f, menu_ids: keys }))}
          />
        </FormField>
      </ModalDialog>
    </PagePanel>
  )
}

export default OpsRolesPage
