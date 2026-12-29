import { useDovetail } from '@dovetail-dev/core'
import {
  AutoCompleteInput,
  Button,
  DataTable,
  FormField,
  ModalDialog,
  NumberInput,
  PagePanel,
  RadioInput,
  SelectInput,
  TagBox,
  TextInput,
  TreeSelectInput,
  type Column,
  type Option,
  type TreeSelectOption,
} from '@dovetail-dev/ui'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { errorMessage } from '../../utils/format'
import { toTreeNodes } from '../../utils/tree'
import type { OpsMenuItem } from '../../types'

const TYPE_OPTIONS: Option[] = [
  { label: '目录', value: 'directory' },
  { label: '菜单', value: 'menu' },
  { label: '按钮', value: 'button' },
]

const TYPE_LABEL: Record<string, string> = { directory: '目录', menu: '菜单', button: '按钮' }

interface MenuForm {
  name: string
  type: OpsMenuItem['type']
  parent_id: string | null
  path: string
  icon: string
  permission: string
  sort: number
  visible: boolean
}

const EMPTY_FORM: MenuForm = {
  name: '',
  type: 'menu',
  parent_id: null,
  path: '',
  icon: '',
  permission: '',
  sort: 0,
  visible: true,
}

function buildTree(flat: OpsMenuItem[]): OpsMenuItem[] {
  const map = new Map(flat.map((m) => [m.id, { ...m, children: [] as OpsMenuItem[] }]))
  const roots: OpsMenuItem[] = []
  for (const m of map.values()) {
    if (m.parent_id && map.has(m.parent_id)) map.get(m.parent_id)!.children!.push(m)
    else roots.push(m)
  }
  return roots
}

export function OpsMenusPage() {
  const { api, auth, notify, confirm, pages } = useDovetail()
  const canCreate = auth.hasPermission('ops:menu:create')
  const canUpdate = auth.hasPermission('ops:menu:update')
  const canDelete = auth.hasPermission('ops:menu:delete')
  const canToggle = auth.hasPermission('ops:menu:toggle')
  const canRowAction = canCreate || canUpdate || canDelete || canToggle

  const [rows, setRows] = useState<OpsMenuItem[]>([])
  const [flatMenus, setFlatMenus] = useState<OpsMenuItem[]>([])
  const [loading, setLoading] = useState(false)
  const [permissionOptions, setPermissionOptions] = useState<
    Array<{ code: string; group: string; summary: string }>
  >([])
  const [tick, setTick] = useState(0)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<MenuForm>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    setLoading(true)
    api
      .get<OpsMenuItem[]>('api/v1/menus')
      .then((flat) => {
        const list = flat || []
        setFlatMenus(list)
        setRows(buildTree(list))
      })
      .catch((err) => notify(errorMessage(err), 'error'))
      .finally(() => setLoading(false))
  }, [api, tick, notify])

  useEffect(() => {
    api
      .get<{ items: Array<{ code: string; group: string; summary: string }>; total: number }>(
        'api/v1/menus/permissions',
      )
      .then((data) => setPermissionOptions(data.items || []))
      .catch(() => setPermissionOptions([]))
  }, [api, tick])

  const pageMetaMap = useMemo(() => new Map(pages.map((p) => [p.permission, p])), [pages])

  /** 父级候选项：排除按钮（权限点不能作为上级）、当前节点及其所有后代，避免形成环。 */
  const parentCandidates = useMemo<OpsMenuItem[]>(() => {
    const excluded = new Set<string>()
    if (editingId) {
      excluded.add(editingId)
      const childrenMap = new Map<string | null, OpsMenuItem[]>()
      for (const m of flatMenus) {
        const list = childrenMap.get(m.parent_id) ?? []
        list.push(m)
        childrenMap.set(m.parent_id, list)
      }
      const walk = (id: string): void => {
        for (const child of childrenMap.get(id) ?? []) {
          excluded.add(child.id)
          walk(child.id)
        }
      }
      walk(editingId)
    }
    return buildTree(flatMenus.filter((m) => m.type !== 'button' && !excluded.has(m.id)))
  }, [flatMenus, editingId])

  const parentTreeOptions = useMemo<TreeSelectOption[]>(
    () => toTreeNodes(parentCandidates),
    [parentCandidates],
  )

  const pagePermissionOptions = useMemo<Option[]>(() => {
    const list: Option[] = pages.map((p) => ({
      label: `${p.label}（${p.permission}）· ${p.group}`,
      value: p.permission,
    }))
    const current = form.permission?.trim()
    if (current && !pages.some((p) => p.permission === current)) {
      list.unshift({ label: `${current}（未登记）`, value: current })
    }
    return list
  }, [pages, form.permission])

  const buttonPermissionOptions = useMemo<Option[]>(() => {
    const items = permissionOptions.map((item) => ({
      label: `${item.code}（${item.summary}）`,
      value: item.code,
    }))
    const current = form.permission?.trim()
    if (current && !permissionOptions.some((item) => item.code === current)) {
      items.unshift({ label: `${current}（接口未声明）`, value: current })
    }
    return items
  }, [permissionOptions, form.permission])

  function openCreate(parentId: string | null = null) {
    setEditingId(null)
    setForm({ ...EMPTY_FORM, parent_id: parentId })
    setDialogOpen(true)
  }

  function openEdit(row: OpsMenuItem) {
    setEditingId(row.id)
    setForm({
      name: row.name,
      type: row.type,
      parent_id: row.parent_id,
      path: row.path ?? '',
      icon: row.icon ?? '',
      permission: row.permission ?? '',
      sort: row.sort,
      visible: row.visible,
    })
    setDialogOpen(true)
  }

  async function save() {
    if (!form.name.trim()) {
      notify('请填写菜单名称', 'warning')
      return
    }
    if (form.type !== 'button' && !form.path.trim()) {
      notify('目录与菜单需要填写路由路径', 'warning')
      return
    }
    if (form.type === 'menu' && !form.permission.trim()) {
      notify('请选择页面权限点（组件由开发期登记表按权限点解析）', 'warning')
      return
    }
    setSaving(true)
    try {
      const payload = {
        name: form.name,
        type: form.type,
        parent_id: form.parent_id,
        path: form.type === 'button' ? null : form.path || null,
        icon: form.type === 'button' ? null : form.icon || null,
        permission: form.type === 'directory' ? null : form.permission.trim() || null,
        sort: form.sort ?? 0,
        visible: form.type === 'button' ? false : form.visible,
      }
      if (editingId) {
        await api.put(`api/v1/menus/${editingId}`, payload)
      } else {
        await api.post('api/v1/menus', payload)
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

  async function toggleRow(row: OpsMenuItem) {
    const next = row.status === 'active' ? 'disabled' : 'active'
    try {
      await api.patch(`api/v1/menus/${row.id}/status`, undefined, { status: next })
      notify(next === 'active' ? '已启用' : '已停用', 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  async function remove(row: OpsMenuItem) {
    const ok = await confirm({ title: '提示', message: `确认删除菜单「${row.name}」？`, danger: true })
    if (!ok) return
    try {
      await api.delete(`api/v1/menus/${row.id}`)
      notify('已删除', 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  const columns = useMemo<Array<Column<OpsMenuItem>>>(() => {
    const list: Array<Column<OpsMenuItem>> = [
      { key: 'name', title: '菜单名称', width: 180, render: (r) => r.name },
      {
        key: 'type',
        title: '类型',
        width: 100,
        render: (r) => <TagBox>{TYPE_LABEL[r.type] || r.type}</TagBox>,
      },
      { key: 'path', title: '路径', width: 150, render: (r) => r.path || '—' },
      {
        key: 'permission',
        title: '页面权限点',
        width: 180,
        render: (r) => {
          if (!r.permission) return <span className="dt-ops-muted">—</span>
          const meta = pageMetaMap.get(r.permission)
          const unregistered = r.type === 'menu' && !meta
          return (
            <span className={unregistered ? 'dt-ops-warn' : undefined}>
              {meta ? meta.label : r.permission}
            </span>
          )
        },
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
        width: 290,
        render: (r) => (
          <>
            {canCreate && r.type !== 'button' && (
              <Button variant="link" size="sm" onClick={() => openCreate(r.id)}>
                新增子项
              </Button>
            )}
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
  }, [canRowAction, canCreate, canUpdate, canToggle, canDelete, pageMetaMap])

  return (
    <PagePanel
      toolbar={
        <>
          <Button loading={loading} onClick={reload}>
            刷新
          </Button>
          {canCreate && (
            <Button variant="primary" onClick={() => openCreate()}>
              新增菜单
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
        tree
        emptyText="暂无菜单"
      />

      <ModalDialog
        open={dialogOpen}
        title={editingId ? '编辑菜单' : '新增菜单'}
        width={560}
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
        <FormField label="类型">
          <RadioInput
            value={form.type}
            onChange={(v) => setForm((f) => ({ ...f, type: v as OpsMenuItem['type'] }))}
            options={TYPE_OPTIONS}
          />
        </FormField>
        <FormField label="上级菜单">
          <TreeSelectInput
            value={form.parent_id}
            onChange={(v) => setForm((f) => ({ ...f, parent_id: v }))}
            treeData={parentTreeOptions}
            placeholder="顶级菜单"
          />
        </FormField>
        {form.type !== 'button' && (
          <FormField label="路由路径">
            <TextInput
              value={form.path}
              onChange={(v) => setForm((f) => ({ ...f, path: v }))}
              placeholder="/ops/user"
              width="100%"
              allowClear={false}
            />
          </FormField>
        )}
        {form.type === 'menu' && (
          <FormField label="页面权限点">
            <SelectInput
              value={form.permission}
              onChange={(v) => setForm((f) => ({ ...f, permission: String(v ?? '') }))}
              options={pagePermissionOptions}
              placeholder="选择已登记的页面权限点"
              width="100%"
              showSearch
            />
          </FormField>
        )}
        {form.type !== 'button' && (
          <FormField label="图标">
            <TextInput
              value={form.icon}
              onChange={(v) => setForm((f) => ({ ...f, icon: v }))}
              placeholder="图标名，如 Setting"
              width="100%"
            />
          </FormField>
        )}
        {form.type === 'button' && (
          <FormField label="按钮权限点" hint="可从接口权限清单选择，或直接输入新的权限点编码。">
            <AutoCompleteInput
              value={form.permission}
              onChange={(v) => setForm((f) => ({ ...f, permission: v }))}
              options={buttonPermissionOptions}
              placeholder="选择或输入权限点"
              width="100%"
            />
          </FormField>
        )}
        {form.type !== 'button' && (
          <FormField label="显示">
            <RadioInput
              value={form.visible ? 'true' : 'false'}
              onChange={(v) => setForm((f) => ({ ...f, visible: v === 'true' }))}
              options={[
                { label: '显示', value: 'true' },
                { label: '隐藏', value: 'false' },
              ]}
            />
          </FormField>
        )}
        <FormField label="排序">
          <NumberInput value={form.sort} onChange={(v) => setForm((f) => ({ ...f, sort: v ?? 0 }))} min={0} />
        </FormField>
      </ModalDialog>
    </PagePanel>
  )
}

export default OpsMenusPage
