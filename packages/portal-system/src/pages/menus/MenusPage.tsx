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
  SelectInput,
  TagBox,
  TextInput,
  ToolbarSpacer,
  formatDateTime,
  type Column,
} from '@dovetail-dev/ui'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { TotalHint } from '../../components/TotalHint'
import { errorMessage } from '../../utils/format'
import type { AvailableFeature, FeatureSyncResult, MenuItem, MenuPayload, RecyclableMenu } from '../../types'

interface MenuForm {
  name: string
  parent_id: string | null
  type: 'directory' | 'menu' | 'link'
  path: string
  url: string
  icon: string
  permission: string
  sort: number
  status?: string
}

const EMPTY_FORM: MenuForm = {
  name: '',
  parent_id: null,
  type: 'menu',
  path: '',
  url: '',
  icon: '',
  permission: '',
  sort: 0,
}

const TYPE_LABELS: Record<string, string> = {
  button: '按钮',
  directory: '目录',
  link: '外链',
  menu: '菜单',
}

function countMenus(nodes: MenuItem[]): number {
  return nodes.reduce((sum, node) => sum + 1 + countMenus(node.children ?? []), 0)
}

/** 与动态路由同规则：相对段按父级拼接，绝对路径原样使用 */
function joinRoute(parent: string, segment: string): string {
  const base = (parent || '').replace(/\/+$/, '')
  const raw = (segment || '').trim()
  if (!raw) return base
  if (raw.startsWith('/')) return raw.replace(/\/+$/, '')
  const part = raw.replace(/^\/+|\/+$/g, '')
  return base ? `${base}/${part}` : `/${part}`
}

/** 编辑历史完整路径时反解为相对段，未改动则保持原值 */
function routeSegment(raw: string | undefined, parent: string): string {
  const value = (raw || '').trim()
  const base = (parent || '').replace(/\/+$/, '')
  if (value.startsWith('/') && base && value.startsWith(`${base}/`)) {
    return value.slice(base.length + 1)
  }
  return value
}

function flattenMenuOptions(nodes: MenuItem[], depth = 0, acc: Array<{ label: string; value: string }> = []) {
  for (const node of nodes) {
    if (node.type === 'button') continue
    acc.push({ label: `${'　'.repeat(depth)}${node.name}`, value: node.id })
    flattenMenuOptions(node.children ?? [], depth + 1, acc)
  }
  return acc
}

export function MenusPage() {
  const { api, auth, notify, confirm, pages } = useDovetail()
  const canCreate = auth.hasPermission('system:menu:create')
  const canUpdate = auth.hasPermission('system:menu:update')
  const canDelete = auth.hasPermission('system:menu:delete')
  const canRowAction = auth.hasAnyPermission('system:menu:create', 'system:menu:update', 'system:menu:delete')

  const [rows, setRows] = useState<MenuItem[]>([])
  const [loading, setLoading] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [tick, setTick] = useState(0)
  const [availableFeatures, setAvailableFeatures] = useState<AvailableFeature[]>([])
  const [featureOpen, setFeatureOpen] = useState(false)
  const [recyclableOpen, setRecyclableOpen] = useState(false)
  const [recyclableRows, setRecyclableRows] = useState<RecyclableMenu[]>([])

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [isFeatureMenu, setIsFeatureMenu] = useState(false)
  const [sourceFeature, setSourceFeature] = useState('')
  const [form, setForm] = useState<MenuForm>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    setLoading(true)
    api
      .get<MenuItem[]>('api/v1/menus/tree')
      .then((tree) => setRows(tree || []))
      .catch((err) => notify(errorMessage(err), 'error'))
      .finally(() => setLoading(false))
    if (canCreate) {
      api
        .get<{ items: AvailableFeature[] }>('api/v1/menus/available-features')
        .then((d) => setAvailableFeatures(d.items || []))
        .catch(() => setAvailableFeatures([]))
    }
  }, [api, tick, notify, canCreate])

  const menuPaths = useMemo(() => {
    const map = new Map<string, string>()
    const walk = (nodes: MenuItem[], parentPath: string) => {
      for (const node of nodes) {
        const full = joinRoute(parentPath, node.path || '')
        if (full) map.set(node.id, full)
        walk(node.children ?? [], full)
      }
    }
    walk(rows, '')
    return map
  }, [rows])

  const filteredRows = useMemo(() => {
    const key = keyword.trim()
    if (!key) return rows
    const filter = (items: MenuItem[]): MenuItem[] => {
      const out: MenuItem[] = []
      for (const item of items) {
        const children = filter(item.children ?? [])
        if (item.name.includes(key) || (item.permission || '').includes(key) || children.length) {
          out.push({ ...item, children })
        }
      }
      return out
    }
    return filter(rows)
  }, [rows, keyword])

  const parentOptions = useMemo(() => flattenMenuOptions(rows), [rows])
  const parentRoute = form.parent_id ? menuPaths.get(form.parent_id) || '' : ''
  const segmentValue = routeSegment(form.path, parentRoute)
  const fullRoute = joinRoute(parentRoute, form.path || '')

  const permissionOptions = useMemo(() => {
    const options = pages.map((p) => ({
      label: `${p.group} · ${p.label} (${p.permission})`,
      value: p.permission,
    }))
    const key = form.permission.trim()
    if (key && !pages.some((p) => p.permission === key)) {
      options.push({ label: `${key}（未登记）`, value: key })
    }
    return options
  }, [pages, form.permission])

  const pageLabel = useCallback((code: string) => pages.find((p) => p.permission === code)?.label, [pages])
  const isRegisteredView = useCallback((code: string) => pages.some((p) => p.permission === code), [pages])

  function openCreate(parentId: string | null = null) {
    setEditingId(null)
    setIsFeatureMenu(false)
    setSourceFeature('')
    setForm({ ...EMPTY_FORM, parent_id: parentId })
    setDialogOpen(true)
  }

  function openEdit(row: MenuItem) {
    setEditingId(row.id)
    setIsFeatureMenu(Boolean(row.feature_code))
    setSourceFeature(row.feature_code || '')
    setForm({
      name: row.name,
      parent_id: row.parent_id ?? null,
      type: row.type === 'link' ? 'link' : row.type === 'directory' ? 'directory' : 'menu',
      path: row.path ?? '',
      url: row.url ?? '',
      icon: row.icon ?? '',
      permission: row.permission ?? '',
      sort: row.sort ?? 0,
      status: row.status,
    })
    setDialogOpen(true)
  }

  async function save() {
    if (!form.name.trim()) {
      notify('请填写菜单名称', 'warning')
      return
    }
    if (!isFeatureMenu && form.type === 'menu') {
      if (!form.path.trim()) {
        notify('站内菜单必须填写路由路径', 'warning')
        return
      }
      if (!form.permission.trim()) {
        notify('站内菜单请选择已登记的页面权限点，或使用「外链」类型', 'warning')
        return
      }
    }
    if (form.type === 'link' && !form.url.trim()) {
      notify('外链菜单必须填写 URL', 'warning')
      return
    }
    setSaving(true)
    try {
      const payload: MenuPayload = {
        name: form.name.trim(),
        parent_id: form.parent_id || null,
        type: form.type,
        path: form.path || undefined,
        permission: !editingId && form.type === 'menu' ? form.permission.trim() : undefined,
        icon: form.icon || undefined,
        sort: form.sort ?? 0,
        visible: true,
        status: form.status,
        url: form.type === 'link' ? form.url.trim() : undefined,
      }
      if (editingId) await api.put(`api/v1/menus/${editingId}`, payload)
      else await api.post('api/v1/menus', payload)
      notify('保存成功', 'success')
      setDialogOpen(false)
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  async function addFromFeature(code: string) {
    try {
      const result = await api.post<FeatureSyncResult>('api/v1/menus/from-feature', { feature_code: code })
      notify(`已恢复 ${result.restored} 项、新建 ${result.created} 项菜单`, 'success')
      setFeatureOpen(false)
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  async function openRecyclable() {
    try {
      const data = await api.get<{ items: RecyclableMenu[] }>('api/v1/menus/recyclable')
      setRecyclableRows(data.items || [])
      setRecyclableOpen(true)
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  async function restore(row: RecyclableMenu) {
    try {
      await api.post(`api/v1/menus/${row.id}/restore`)
      notify('菜单已恢复', 'success')
      const data = await api.get<{ items: RecyclableMenu[] }>('api/v1/menus/recyclable')
      setRecyclableRows(data.items || [])
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  async function remove(row: MenuItem) {
    const ok = await confirm({
      title: '删除菜单',
      message: `确认删除菜单「${row.name}」？已授权的角色将自动解除关联，功能菜单删除后将进入可恢复列表。`,
      danger: true,
    })
    if (!ok) return
    try {
      await api.delete(`api/v1/menus/${row.id}`)
      notify('菜单已删除', 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  const columns = useMemo<Array<Column<MenuItem>>>(() => {
    const list: Array<Column<MenuItem>> = [
      { key: 'name', title: '名称', width: 200, render: (r) => r.name },
      {
        key: 'type',
        title: '类型',
        width: 90,
        render: (r) => <TagBox>{TYPE_LABELS[r.type] || r.type}</TagBox>,
      },
      {
        key: 'path',
        title: '路径 / 外链',
        width: 200,
        ellipsis: true,
        render: (r) => <span className="dt-mono">{r.url || r.path || '—'}</span>,
      },
      {
        key: 'feature_code',
        title: '来源功能',
        width: 140,
        render: (r) =>
          r.feature_code ? <TagBox>{r.feature_code}</TagBox> : <span className="dt-sys-muted">自定义</span>,
      },
      {
        key: 'plan_state',
        title: '套餐状态',
        width: 100,
        render: (r) => (
          <span className={r.plan_state === 'suspended' ? 'dt-sys-warn' : 'dt-sys-ok'}>
            {(r.plan_state || 'active') === 'active' ? '可用' : '已挂起'}
          </span>
        ),
      },
      {
        key: 'permission',
        title: '页面权限点',
        width: 190,
        ellipsis: true,
        render: (r) => {
          if (!r.permission) return <span className="dt-sys-muted">—</span>
          const unregistered = r.type === 'menu' && !isRegisteredView(r.permission)
          return (
            <span className={unregistered ? 'dt-sys-warn' : ''}>
              {pageLabel(r.permission) || r.permission}
            </span>
          )
        },
      },
      { key: 'sort', title: '排序', width: 70, render: (r) => r.sort },
    ]
    if (canRowAction) {
      list.push({
        key: 'actions',
        title: '操作',
        width: 190,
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
  }, [canRowAction, canCreate, canUpdate, canDelete, isRegisteredView, pageLabel])

  const recyclableColumns: Array<Column<RecyclableMenu>> = [
    { key: 'name', title: '菜单名称', width: 180 },
    { key: 'feature_code', title: '来源功能', width: 150, render: (r) => r.feature_code || '—' },
    { key: 'deleted_at', title: '删除时间', width: 170, render: (r) => formatDateTime(r.deleted_at) },
    {
      key: 'actions',
      title: '操作',
      width: 90,
      render: (r) => (
        <Button variant="link" size="sm" onClick={() => void restore(r)}>
          恢复
        </Button>
      ),
    },
  ]

  return (
    <PagePanel
      search={
        <>
          <TextInput value={keyword} onChange={setKeyword} placeholder="搜索菜单名称 / 权限点" width={240} />
          <Button onClick={() => setKeyword('')}>重置</Button>
          <ToolbarSpacer />
          <TotalHint total={countMenus(filteredRows)} />
        </>
      }
      toolbar={
        <>
          <Button loading={loading} onClick={reload}>
            刷新
          </Button>
          {canCreate && (
            <Button variant="primary" onClick={() => openCreate()}>
              新增顶级菜单
            </Button>
          )}
          {canCreate && <Button onClick={() => setFeatureOpen(true)}>从功能添加</Button>}
          {canCreate && <Button onClick={() => void openRecyclable()}>恢复已删除</Button>}
        </>
      }
    >
      <DataTable
        columns={columns}
        data={filteredRows}
        rowKey={(r) => r.id}
        loading={loading}
        tree
        emptyText="暂无菜单"
      />

      <ModalDialog
        open={featureOpen}
        title="从功能添加菜单"
        width={560}
        onClose={() => setFeatureOpen(false)}
        footer={
          <div className="dt-modal-footer">
            <Button onClick={() => setFeatureOpen(false)}>关闭</Button>
          </div>
        }
      >
        {!availableFeatures.length && <div className="dt-sys-muted">当前套餐没有可添加的已发布功能。</div>}
        {availableFeatures.map((item) => (
          <div key={item.code} className="dt-sys-feature-row">
            <div>
              <div className="dt-sys-feature-name">
                {item.name} <span className="dt-mono dt-sys-muted">{item.code}</span>
              </div>
              <div className="dt-sys-muted">
                {item.category || '基础能力'} · {(item.default_menu || []).length} 个模板节点
              </div>
            </div>
            <Button variant="primary" size="sm" onClick={() => void addFromFeature(item.code)}>
              添加 / 恢复
            </Button>
          </div>
        ))}
      </ModalDialog>

      <ModalDialog
        open={recyclableOpen}
        title="已删除的功能菜单"
        width={720}
        onClose={() => setRecyclableOpen(false)}
        footer={
          <div className="dt-modal-footer">
            <Button onClick={() => setRecyclableOpen(false)}>关闭</Button>
          </div>
        }
      >
        {!recyclableRows.length ? (
          <div className="dt-sys-muted">没有可恢复的菜单。</div>
        ) : (
          <DataTable columns={recyclableColumns} data={recyclableRows} rowKey={(r) => r.id} />
        )}
      </ModalDialog>

      <ModalDialog
        open={dialogOpen}
        title={editingId ? '编辑菜单' : '新增菜单'}
        width={560}
        loading={saving}
        onClose={() => setDialogOpen(false)}
        onOk={() => void save()}
      >
        <FormField label="菜单名称">
          <TextInput
            value={form.name}
            onChange={(v) => setForm((f) => ({ ...f, name: v }))}
            width="100%"
            allowClear={false}
          />
        </FormField>
        <FormField label="上级菜单">
          <SelectInput
            value={form.parent_id ?? ''}
            onChange={(v) => setForm((f) => ({ ...f, parent_id: String(v || '') || null }))}
            placeholder="不选则为顶级"
            width="100%"
            options={parentOptions}
          />
        </FormField>
        <FormField label="类型">
          <RadioInput
            value={form.type}
            onChange={(v) => setForm((f) => ({ ...f, type: v as MenuForm['type'] }))}
            options={[
              { label: '目录', value: 'directory' },
              { label: '菜单', value: 'menu' },
              { label: '外链', value: 'link' },
            ]}
          />
        </FormField>
        {form.type !== 'link' && (
          <FormField
            label="路由段"
            hint={`完整路由：${fullRoute || '—'}（父级 + 当前段）；以 / 开头表示绝对路径、忽略父级。`}
          >
            <TextInput
              value={segmentValue}
              onChange={(v) => setForm((f) => ({ ...f, path: v.trim() }))}
              placeholder="user（相对父级）"
              width="100%"
              allowClear={false}
            />
          </FormField>
        )}
        {form.type === 'link' && (
          <FormField label="外链 URL" hint="外链在新窗口打开，不做域名白名单校验。">
            <TextInput
              value={form.url}
              onChange={(v) => setForm((f) => ({ ...f, url: v }))}
              placeholder="https://example.com"
              width="100%"
              allowClear={false}
            />
          </FormField>
        )}
        {!isFeatureMenu && form.type === 'menu' && (
          <FormField label="页面权限点">
            <SelectInput
              value={form.permission}
              onChange={(v) => setForm((f) => ({ ...f, permission: String(v ?? '') }))}
              placeholder="选择已登记的页面权限点"
              width="100%"
              showSearch
              disabled={Boolean(editingId)}
              options={permissionOptions}
            />
          </FormField>
        )}
        {isFeatureMenu && (
          <FormField label="来源功能" hint="功能菜单的路径与页面权限点由运营端功能模板写入，租户不可修改。">
            <TextInput value={sourceFeature || '功能菜单'} disabled width="100%" />
          </FormField>
        )}
        <FormField label="图标">
          <TextInput value={form.icon} onChange={(v) => setForm((f) => ({ ...f, icon: v }))} width="100%" />
        </FormField>
        <FormField label="排序">
          <NumberInput value={form.sort} onChange={(v) => setForm((f) => ({ ...f, sort: v ?? 0 }))} min={0} />
        </FormField>
        {isFeatureMenu && (
          <AlertBox type="info" message="功能菜单由套餐功能模板维护，删除后可在「恢复已删除」中还原。" />
        )}
      </ModalDialog>
    </PagePanel>
  )
}

export default MenusPage
