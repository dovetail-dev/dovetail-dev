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
  type Option,
} from '@dovetail-dev/ui'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRowSelection } from '../../hooks/useRowSelection'
import { errorMessage, previewLabels } from '../../utils/format'
import {
  FeatureMenuEditor,
  collectPermissions,
  stripEmptyTemplate,
  validateMenuTemplate,
} from './FeatureMenuEditor'
import type {
  FeatureItem,
  FeaturePayload,
  MenuTemplateNode,
  PermissionOption,
  PortalCatalog,
} from '../../types'

interface FeatureForm {
  code: string
  name: string
  category: string
  description: string
  default_menu: MenuTemplateNode[]
}

const EMPTY_FORM: FeatureForm = { code: '', name: '', category: '', description: '', default_menu: [] }

const STATUS_FILTER_OPTIONS: Option[] = [
  { label: '草稿', value: 'draft' },
  { label: '已发布', value: 'active' },
  { label: '已下架', value: 'disabled' },
]

const STATUS_LABEL: Record<string, string> = { draft: '草稿', active: '已发布', disabled: '已下架' }

function statusColor(status: string): string | undefined {
  if (status === 'active') return 'green'
  if (status === 'disabled') return 'orange'
  return undefined
}

function countNodes(nodes: MenuTemplateNode[]): number {
  return nodes.reduce((sum, node) => sum + 1 + countNodes(node.children || []), 0)
}

export function FeaturesPage() {
  const { api, auth, notify, confirm } = useDovetail()
  const canCreate = auth.hasPermission('ops:feature:create')
  const canUpdate = auth.hasPermission('ops:feature:update')
  const canPublish = auth.hasPermission('ops:feature:publish')
  const canDelete = auth.hasPermission('ops:feature:delete')
  const canBatch = canPublish || canDelete
  const canRowAction = canUpdate || canPublish

  const [rows, setRows] = useState<FeatureItem[]>([])
  const [loading, setLoading] = useState(false)
  const [batching, setBatching] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [applied, setApplied] = useState({ keyword: '', status: '' })
  const [tick, setTick] = useState(0)
  const { selectedKeys, setSelectedKeys, selectedRows, setSelectedRows, clear } =
    useRowSelection<FeatureItem>()

  const [portalCatalog, setPortalCatalog] = useState<PortalCatalog | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<FeatureForm>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    setLoading(true)
    Promise.all([
      api.get<FeatureItem[]>('api/v1/features', {
        keyword: applied.keyword || undefined,
        status: applied.status || undefined,
      }),
      api.get<PortalCatalog>('api/v1/portal-catalog').catch(() => null),
    ])
      .then(([items, catalog]) => {
        setRows(items || [])
        clear()
        if (catalog) setPortalCatalog(catalog)
      })
      .catch((err) => notify(errorMessage(err), 'error'))
      .finally(() => setLoading(false))
  }, [api, applied, tick, notify, clear])

  const permissionOptions = useMemo<PermissionOption[]>(
    () => portalCatalog?.permissions?.items ?? [],
    [portalCatalog],
  )

  function search() {
    clear()
    setApplied({ keyword: keyword.trim(), status: statusFilter })
  }

  function resetFilters() {
    setKeyword('')
    setStatusFilter('')
    clear()
    setApplied({ keyword: '', status: '' })
  }

  async function syncCatalog() {
    try {
      const catalog = await api.post<PortalCatalog>('api/v1/portal-catalog/refresh')
      setPortalCatalog(catalog)
      notify('已同步门户权限点目录', 'success')
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  function openCreate() {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setDialogOpen(true)
  }

  function openEdit(row: FeatureItem) {
    setEditingId(row.id)
    setForm({
      code: row.code,
      name: row.name,
      category: row.category ?? '',
      description: row.description ?? '',
      default_menu: JSON.parse(JSON.stringify(row.default_menu || [])) as MenuTemplateNode[],
    })
    setDialogOpen(true)
  }

  async function save() {
    if (!form.name.trim() || (!editingId && !form.code.trim())) {
      notify('请填写功能名称与编码', 'warning')
      return
    }
    const errors = validateMenuTemplate(form.default_menu || [])
    if (errors.length) {
      notify(`菜单模板配置有误：${errors.slice(0, 3).join('；')}${errors.length > 3 ? '…' : ''}`, 'warning')
      return
    }
    setSaving(true)
    try {
      const payload: FeaturePayload = {
        code: form.code,
        name: form.name,
        category: form.category,
        description: form.description,
        default_menu: (form.default_menu || []).map(stripEmptyTemplate),
        permission_codes: collectPermissions(form.default_menu || []),
      }
      if (editingId) {
        await api.put(`api/v1/features/${editingId}`, payload)
      } else {
        await api.post('api/v1/features', payload)
      }
      notify('保存成功，功能默认为草稿状态', 'success')
      setDialogOpen(false)
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  async function publish(row: FeatureItem, next: FeatureItem['status']) {
    const label = next === 'active' ? '发布' : next === 'disabled' ? '下架' : '转为草稿'
    const ok = await confirm({
      title: `${label}功能`,
      message: `${label}功能「${row.name}」后，将立即对订阅它的租户执行菜单对账。确认继续？`,
      danger: next === 'disabled',
    })
    if (!ok) return
    try {
      await api.patch(`api/v1/features/${row.id}/status`, undefined, { status: next })
      notify(`功能已${label}`, 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  async function batchAction(next: 'active' | 'disabled' | 'delete') {
    const ids = selectedRows.map((row) => row.id)
    if (!ids.length) {
      notify('请先勾选功能', 'warning')
      return
    }
    const action = next === 'active' ? '发布' : next === 'disabled' ? '下架' : '删除'
    const preview = previewLabels(selectedRows)
    const tip =
      next === 'delete'
        ? `将删除「${preview}」等 ${ids.length} 个功能；已被套餐引用的功能会跳过。确认继续？`
        : `将${action}「${preview}」等 ${ids.length} 个功能，确认继续？`
    const ok = await confirm({ title: `批量${action}功能`, message: tip, danger: next === 'delete' })
    if (!ok) return
    setBatching(true)
    try {
      if (next === 'delete') {
        const result = await api.post<{ deleted: number; skipped: Array<{ code: string; name: string }> }>(
          'api/v1/features/batch-delete',
          { ids },
        )
        if (result.skipped?.length) {
          const codes = [...new Set(result.skipped.map((item) => item.code))].slice(0, 3).join('、')
          const suffix = result.skipped.length > 3 ? ' 等' : ''
          notify(
            `已删除 ${result.deleted} 个功能，跳过 ${result.skipped.length} 个（被套餐引用）：${codes}${suffix}`,
            'warning',
          )
        } else {
          notify(`已删除 ${result.deleted} 个功能`, 'success')
        }
      } else {
        const result = await api.post<{ updated: number }>('api/v1/features/batch-status', {
          ids,
          status: next,
        })
        notify(`已${action} ${result.updated} 个功能`, 'success')
      }
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setBatching(false)
    }
  }

  const columns = useMemo<Array<Column<FeatureItem>>>(() => {
    const list: Array<Column<FeatureItem>> = [
      { key: 'name', title: '功能名称', width: 150, render: (r) => r.name },
      { key: 'code', title: '编码', width: 140, render: (r) => <span className="dt-mono">{r.code}</span> },
      { key: 'category', title: '分类', width: 120, render: (r) => r.category || '—' },
      {
        key: 'default_menu',
        title: '默认菜单',
        width: 110,
        render: (r) => <span className="dt-mono">{countNodes(r.default_menu || [])} 节点</span>,
      },
      {
        key: 'permission_codes',
        title: '权限点',
        width: 200,
        render: (r) => {
          const codes = r.permission_codes || []
          if (!codes.length) return '—'
          return (
            <>
              {codes.slice(0, 3).map((code) => (
                <TagBox key={code}>{code}</TagBox>
              ))}
              {codes.length > 3 && <span className="dt-ops-muted">+{codes.length - 3}</span>}
            </>
          )
        },
      },
      {
        key: 'status',
        title: '状态',
        width: 100,
        render: (r) => <TagBox color={statusColor(r.status)}>{STATUS_LABEL[r.status] || r.status}</TagBox>,
      },
    ]
    if (canRowAction) {
      list.push({
        key: 'actions',
        title: '操作',
        width: 220,
        render: (r) => (
          <>
            {canUpdate && (
              <Button variant="link" size="sm" onClick={() => openEdit(r)}>
                编辑
              </Button>
            )}
            {canPublish && r.status !== 'active' && (
              <Button variant="link" size="sm" onClick={() => void publish(r, 'active')}>
                发布
              </Button>
            )}
            {canPublish && r.status === 'active' && (
              <Button variant="link" size="sm" onClick={() => void publish(r, 'disabled')}>
                下架
              </Button>
            )}
          </>
        ),
      })
    }
    return list
  }, [canRowAction, canUpdate, canPublish])

  const derivedPermissions = useMemo(() => collectPermissions(form.default_menu || []), [form.default_menu])

  return (
    <PagePanel
      search={
        <>
          <TextInput
            value={keyword}
            onChange={setKeyword}
            placeholder="搜索功能名称 / 编码"
            width={240}
            onEnter={search}
          />
          <SelectInput
            value={statusFilter}
            onChange={(v) => setStatusFilter(String(v ?? ''))}
            placeholder="状态"
            width={140}
            options={STATUS_FILTER_OPTIONS}
          />
          <Button variant="primary" onClick={search}>
            查询
          </Button>
          <Button onClick={resetFilters}>重置</Button>
          <ToolbarSpacer />
          <span
            className="dt-total-hint dt-ops-total"
            title={`门户权限目录版本 ${portalCatalog?.version || '—'}`}
          >
            <span>TOTAL {rows.length}</span>
            {selectedRows.length ? <span> · 已选 {selectedRows.length}</span> : null}
            <span>
              {' '}
              · 门户权限目录 {portalCatalog?.version || '—'}
              {portalCatalog?.stale ? '（降级）' : ''}
            </span>
          </span>
        </>
      }
      toolbar={
        <>
          {canCreate && (
            <Button variant="primary" onClick={openCreate}>
              新增功能
            </Button>
          )}
          {canUpdate && <Button onClick={() => void syncCatalog()}>同步权限目录</Button>}
          {canPublish && (
            <Button
              disabled={!selectedRows.length}
              loading={batching}
              onClick={() => void batchAction('active')}
            >
              批量发布
            </Button>
          )}
          {canPublish && (
            <Button
              disabled={!selectedRows.length}
              loading={batching}
              onClick={() => void batchAction('disabled')}
            >
              批量下架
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
        emptyText="暂无功能"
      />

      <ModalDialog
        open={dialogOpen}
        title={editingId ? '编辑功能' : '新增功能'}
        width={960}
        loading={saving}
        onClose={() => setDialogOpen(false)}
        onOk={() => void save()}
      >
        <div className="dt-ops-form-grid">
          <FormField label="功能名称">
            <TextInput
              value={form.name}
              onChange={(v) => setForm((f) => ({ ...f, name: v }))}
              width="100%"
              allowClear={false}
            />
          </FormField>
          <FormField label="功能编码">
            <TextInput
              value={form.code}
              onChange={(v) => setForm((f) => ({ ...f, code: v }))}
              width="100%"
              disabled={Boolean(editingId)}
              placeholder="小写字母、数字、下划线、短横线"
              allowClear={false}
            />
          </FormField>
          <FormField label="分类">
            <TextInput
              value={form.category}
              onChange={(v) => setForm((f) => ({ ...f, category: v }))}
              width="100%"
            />
          </FormField>
          <FormField label="说明">
            <TextInput
              value={form.description}
              onChange={(v) => setForm((f) => ({ ...f, description: v }))}
              width="100%"
            />
          </FormField>
        </div>

        <FormField
          label="权限点（由下方菜单模板自动汇总）"
          hint="权限点只能从门户端运行时目录中选择，配置在下方菜单节点的「权限点」下拉里；保存时自动汇总。"
        >
          <div className="dt-ops-derived">
            {derivedPermissions.length ? (
              derivedPermissions.map((code) => <TagBox key={code}>{code}</TagBox>)
            ) : (
              <span className="dt-ops-muted">暂未选择</span>
            )}
          </div>
        </FormField>

        <FormField
          label="默认菜单模板（可视化配置，发布后按模板为租户生成菜单）"
          hint="节点标识 key 是对账稳定标识，保存后不要随意修改。路由只填相对当前父级的路由段（如 system、user），完整路由按「父级 + 子级」自动拼接；以 / 开头表示绝对路径、忽略父级。页面还需选择门户权限点，组件由开发期登记表按权限点解析。"
        >
          <FeatureMenuEditor
            nodes={form.default_menu || []}
            permissions={permissionOptions}
            onChange={(nodes) => setForm((f) => ({ ...f, default_menu: nodes }))}
          />
        </FormField>
      </ModalDialog>
    </PagePanel>
  )
}

export default FeaturesPage
