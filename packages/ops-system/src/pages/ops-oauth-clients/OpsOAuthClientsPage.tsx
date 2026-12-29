import { useDovetail } from '@dovetail-dev/core'
import {
  Button,
  DataTable,
  FormField,
  ModalDialog,
  NumberInput,
  PagePanel,
  SelectInput,
  SwitchInput,
  TagBox,
  TextArea,
  TextInput,
  ToolbarSpacer,
  formatDateTime,
  type Column,
  type Option,
} from '@dovetail-dev/ui'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { TenantSelect } from '../../components/TenantSelect'
import { TotalHint } from '../../components/TotalHint'
import { useTenants } from '../../hooks/useTenants'
import { errorMessage } from '../../utils/format'
import type {
  OAuthClientDefaults,
  OAuthClientItem,
  OAuthClientListData,
  OAuthClientPayload,
} from '../../types'

const FALLBACK_DEFAULTS: OAuthClientDefaults = { accessTokenTtl: 30, refreshTokenTtl: 10080 }

const GRANT_OPTIONS: Option[] = [
  { value: 'password', label: '密码模式' },
  { value: 'authorization_code', label: '授权码' },
  { value: 'refresh_token', label: '刷新令牌' },
  { value: 'client_credentials', label: '客户端凭证' },
]

const ACTIVE_OPTIONS: Option[] = [
  { label: '已启用', value: 'true' },
  { label: '已停用', value: 'false' },
]

const CLIENT_TYPE_OPTIONS: Option[] = [
  { label: '公开客户端（无需密钥）', value: 'public' },
  { label: '机密客户端（需密钥）', value: 'confidential' },
]

interface ClientForm {
  clientId: string
  clientName: string
  description: string
  logoUrl: string
  consentRequired: boolean
  clientType: 'public' | 'confidential'
  clientSecret: string
  redirectUrisText: string
  grantTypes: string[]
  scopes: string
  accessTokenTtl: number
  refreshTokenTtl: number
  enabled: boolean
}

const EMPTY_FORM: ClientForm = {
  clientId: '',
  clientName: '',
  description: '',
  logoUrl: '',
  consentRequired: true,
  clientType: 'public',
  clientSecret: '',
  redirectUrisText: '',
  grantTypes: ['password', 'refresh_token'],
  scopes: 'openid profile api offline_access',
  accessTokenTtl: FALLBACK_DEFAULTS.accessTokenTtl,
  refreshTokenTtl: FALLBACK_DEFAULTS.refreshTokenTtl,
  enabled: true,
}

export function OpsOAuthClientsPage() {
  const { api, auth, notify, confirm } = useDovetail()
  const canCreate = auth.hasPermission('ops:oauth-client:create')
  const canUpdate = auth.hasPermission('ops:oauth-client:update')
  const canDelete = auth.hasPermission('ops:oauth-client:delete')
  const canToggle = auth.hasPermission('ops:oauth-client:toggle')
  const canRowAction = canUpdate || canDelete || canToggle

  const { tenants, tenantId, setTenantId, defaultTenantId } = useTenants()
  const [defaults, setDefaults] = useState<OAuthClientDefaults>(FALLBACK_DEFAULTS)
  const [rows, setRows] = useState<OAuthClientItem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [active, setActive] = useState('')
  const [applied, setApplied] = useState({ keyword: '', active: '' })
  const [tick, setTick] = useState(0)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<OAuthClientItem | null>(null)
  const [form, setForm] = useState<ClientForm>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    api
      .get<OAuthClientDefaults>('api/v1/oauth-clients/defaults')
      .then((data) => {
        if (data) setDefaults(data)
      })
      .catch(() => {
        /* 回退内置默认值 */
      })
  }, [api])

  useEffect(() => {
    if (!tenantId) {
      setRows([])
      setTotal(0)
      return
    }
    setLoading(true)
    api
      .get<OAuthClientListData>('api/v1/oauth-clients', {
        tenant_id: tenantId,
        keyword: applied.keyword || undefined,
        active: applied.active || undefined,
      })
      .then((data) => {
        setRows(data.items || [])
        setTotal(data.total || 0)
      })
      .catch((err) => notify(errorMessage(err), 'error'))
      .finally(() => setLoading(false))
  }, [api, tenantId, applied, tick, notify])

  function applyFilter(overrides: { active?: string } = {}) {
    const nextActive = overrides.active !== undefined ? overrides.active : active
    if (overrides.active !== undefined) setActive(overrides.active)
    setApplied({ keyword: keyword.trim(), active: nextActive })
  }

  function resetFilters() {
    setKeyword('')
    setActive('')
    setApplied({ keyword: '', active: '' })
    if (tenantId !== defaultTenantId) setTenantId(defaultTenantId)
    else reload()
  }

  function openCreate() {
    setEditing(null)
    setForm({
      ...EMPTY_FORM,
      accessTokenTtl: defaults.accessTokenTtl,
      refreshTokenTtl: defaults.refreshTokenTtl,
    })
    setDialogOpen(true)
  }

  function openEdit(row: OAuthClientItem) {
    setEditing(row)
    setForm({
      clientId: row.clientId,
      clientName: row.clientName || '',
      description: row.description || '',
      logoUrl: row.logoUrl || '',
      consentRequired: row.consentRequired,
      clientType: row.clientType,
      clientSecret: '',
      redirectUrisText: (row.redirectUris || []).join('\n'),
      grantTypes: [...(row.grantTypes || [])],
      scopes: row.scopes || '',
      accessTokenTtl: row.accessTokenTtl ?? defaults.accessTokenTtl,
      refreshTokenTtl: row.refreshTokenTtl ?? defaults.refreshTokenTtl,
      enabled: row.isActive,
    })
    setDialogOpen(true)
  }

  function ttlOrGlobal(value: number, global: number): number {
    return value === global ? 0 : value
  }

  async function save() {
    if (!form.clientId.trim()) {
      notify('请输入客户端 ID', 'warning')
      return
    }
    if (!editing && form.clientType === 'confidential' && !form.clientSecret) {
      notify('机密客户端必须提供密钥', 'warning')
      return
    }
    const redirectUris = form.redirectUrisText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
    const accessTokenTtl = ttlOrGlobal(form.accessTokenTtl, defaults.accessTokenTtl)
    const refreshTokenTtl = ttlOrGlobal(form.refreshTokenTtl, defaults.refreshTokenTtl)
    setSaving(true)
    try {
      if (editing) {
        const payload: OAuthClientPayload = {
          clientName: form.clientName,
          description: form.description,
          logoUrl: form.logoUrl,
          consentRequired: form.consentRequired,
          redirectUris,
          grantTypes: form.grantTypes,
          scopes: form.scopes,
          isActive: form.enabled,
          accessTokenTtl,
          refreshTokenTtl,
        }
        if (form.clientType === 'confidential' && form.clientSecret) payload.clientSecret = form.clientSecret
        await api.put(`api/v1/oauth-clients/${editing.id}`, payload, { tenant_id: tenantId })
        notify('已保存', 'success')
      } else {
        const payload: OAuthClientPayload = {
          clientId: form.clientId.trim(),
          clientName: form.clientName,
          description: form.description,
          logoUrl: form.logoUrl,
          consentRequired: form.consentRequired,
          clientType: form.clientType,
          ...(form.clientType === 'confidential' ? { clientSecret: form.clientSecret } : {}),
          redirectUris,
          grantTypes: form.grantTypes,
          scopes: form.scopes,
          enabled: form.enabled,
          accessTokenTtl,
          refreshTokenTtl,
        }
        await api.post('api/v1/oauth-clients', payload, { tenant_id: tenantId })
        notify('已新增客户端', 'success')
      }
      setDialogOpen(false)
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  async function remove(row: OAuthClientItem) {
    const ok = await confirm({
      title: '删除确认',
      message: `确认删除租户「${row.tenantName || ''}」下的客户端「${row.clientId}」？使用该客户端的登录请求将失效。`,
      danger: true,
    })
    if (!ok) return
    try {
      await api.delete(`api/v1/oauth-clients/${row.id}`, { tenant_id: tenantId })
      notify('已删除', 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  async function toggleRow(row: OAuthClientItem) {
    try {
      await api.post(`api/v1/oauth-clients/${row.id}/toggle`, undefined, { tenant_id: tenantId })
      notify(row.isActive ? '已停用' : '已启用', 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  const columns = useMemo<Array<Column<OAuthClientItem>>>(() => {
    const list: Array<Column<OAuthClientItem>> = [
      { key: 'clientId', title: 'Client ID', width: 170, ellipsis: true, render: (r) => r.clientId },
      { key: 'clientName', title: '名称', width: 150, ellipsis: true, render: (r) => r.clientName || '—' },
      {
        key: 'clientType',
        title: '类型',
        width: 100,
        render: (r) => (
          <TagBox color={r.clientType === 'confidential' ? 'orange' : undefined}>
            {r.clientType === 'confidential' ? '机密' : '公开'}
          </TagBox>
        ),
      },
      {
        key: 'consentRequired',
        title: '同意页',
        width: 100,
        render: (r) => <span className="dt-ops-muted">{r.consentRequired ? '需要确认' : '免确认'}</span>,
      },
      {
        key: 'redirectUris',
        title: '回调地址',
        width: 200,
        ellipsis: true,
        render: (r) => (
          <span className="dt-mono dt-ops-muted">{(r.redirectUris || []).join(' , ') || '—'}</span>
        ),
      },
      {
        key: 'accessTokenTtl',
        title: 'Access 有效期',
        width: 130,
        render: (r) => (
          <span className="dt-mono dt-ops-muted">
            {r.accessTokenTtl ? `${r.accessTokenTtl} 分钟` : '全局'}
          </span>
        ),
      },
      {
        key: 'refreshTokenTtl',
        title: 'Refresh 有效期',
        width: 140,
        render: (r) => (
          <span className="dt-mono dt-ops-muted">
            {r.refreshTokenTtl ? `${r.refreshTokenTtl} 分钟` : '全局'}
          </span>
        ),
      },
      {
        key: 'isActive',
        title: '状态',
        width: 100,
        render: (r) => <TagBox color={r.isActive ? 'green' : 'red'}>{r.isActive ? '启用' : '停用'}</TagBox>,
      },
      {
        key: 'source',
        title: '来源',
        width: 90,
        render: (r) =>
          r.builtIn ? <TagBox color="blue">内置</TagBox> : <span className="dt-ops-muted">自定义</span>,
      },
      {
        key: 'createdAt',
        title: '创建时间',
        width: 170,
        render: (r) => <span className="dt-mono dt-ops-muted">{formatDateTime(r.createdAt)}</span>,
      },
    ]
    if (canRowAction) {
      list.push({
        key: 'actions',
        title: '操作',
        width: 200,
        render: (r) => (
          <>
            {canUpdate && (
              <Button variant="link" size="sm" onClick={() => openEdit(r)}>
                编辑
              </Button>
            )}
            {canToggle && (!r.builtIn || !r.isActive) && (
              <Button variant="link" size="sm" onClick={() => void toggleRow(r)}>
                {r.isActive ? '停用' : '启用'}
              </Button>
            )}
            {canDelete && !r.builtIn && (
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

  return (
    <PagePanel
      search={
        <>
          <TenantSelect tenants={tenants} value={tenantId} onChange={(id) => setTenantId(id)} />
          <TextInput
            value={keyword}
            onChange={setKeyword}
            placeholder="搜索客户端 ID / 名称"
            width={260}
            onEnter={() => applyFilter()}
          />
          <SelectInput
            value={active}
            onChange={(v) => applyFilter({ active: String(v ?? '') })}
            placeholder="状态"
            width={130}
            options={ACTIVE_OPTIONS}
          />
          <Button variant="primary" onClick={() => applyFilter()}>
            查询
          </Button>
          <Button onClick={resetFilters}>重置</Button>
          <ToolbarSpacer />
          <TotalHint total={total} />
        </>
      }
      toolbar={
        <>
          {canCreate && (
            <Button variant="primary" disabled={!tenantId} onClick={openCreate}>
              新增客户端
            </Button>
          )}
          <Button loading={loading} onClick={reload}>
            刷新
          </Button>
        </>
      }
    >
      <DataTable
        columns={columns}
        data={rows}
        rowKey={(r) => r.id}
        loading={loading}
        emptyText={tenantId ? '暂无客户端' : '请先选择租户'}
      />

      <ModalDialog
        open={dialogOpen}
        title={editing ? '编辑客户端' : '新增客户端'}
        width={560}
        loading={saving}
        okText="确定"
        onClose={() => setDialogOpen(false)}
        onOk={() => void save()}
      >
        <FormField label="客户端 ID" required>
          <TextInput
            value={form.clientId}
            onChange={(v) => setForm((f) => ({ ...f, clientId: v }))}
            width="100%"
            disabled={Boolean(editing)}
            placeholder="如 web、desktop、mcp-agent"
            allowClear={false}
          />
        </FormField>
        <FormField label="名称">
          <TextInput
            value={form.clientName}
            onChange={(v) => setForm((f) => ({ ...f, clientName: v }))}
            width="100%"
            placeholder="客户端展示名称"
          />
        </FormField>
        <FormField label="应用说明">
          <TextInput
            value={form.description}
            onChange={(v) => setForm((f) => ({ ...f, description: v }))}
            width="100%"
            placeholder="同意页展示的应用说明"
          />
        </FormField>
        <FormField label="图标地址">
          <TextInput
            value={form.logoUrl}
            onChange={(v) => setForm((f) => ({ ...f, logoUrl: v }))}
            width="100%"
            placeholder="同意页展示的 Logo URL"
          />
        </FormField>
        <FormField label="同意页">
          <div className="dt-ops-inline-switch">
            <SwitchInput
              checked={form.consentRequired}
              onChange={(v) => setForm((f) => ({ ...f, consentRequired: v }))}
            />
            <span className="dt-ops-muted">{form.consentRequired ? '需要确认' : '免确认'}</span>
          </div>
        </FormField>
        <FormField label="客户端类型">
          <SelectInput
            value={form.clientType}
            onChange={(v) =>
              setForm((f) => ({ ...f, clientType: String(v ?? 'public') as ClientForm['clientType'] }))
            }
            options={CLIENT_TYPE_OPTIONS}
            width="100%"
            disabled={Boolean(editing)}
            allowClear={false}
          />
        </FormField>
        {form.clientType === 'confidential' && (
          <FormField label="客户端密钥">
            <TextInput
              value={form.clientSecret}
              onChange={(v) => setForm((f) => ({ ...f, clientSecret: v }))}
              type="password"
              width="100%"
              placeholder={editing ? '留空表示不修改' : '机密客户端必填'}
              allowClear={false}
            />
          </FormField>
        )}
        <FormField label="回调地址">
          <TextArea
            value={form.redirectUrisText}
            onChange={(v) => setForm((f) => ({ ...f, redirectUrisText: v }))}
            rows={3}
            placeholder="每行一个，如 http://localhost:5173/callback"
          />
        </FormField>
        <FormField label="授权模式">
          <SelectInput
            value={form.grantTypes}
            onChange={(v) => setForm((f) => ({ ...f, grantTypes: Array.isArray(v) ? v : [] }))}
            options={GRANT_OPTIONS}
            mode="multiple"
            width="100%"
          />
        </FormField>
        <FormField label="授权范围">
          <TextInput
            value={form.scopes}
            onChange={(v) => setForm((f) => ({ ...f, scopes: v }))}
            width="100%"
            placeholder="如 openid profile api offline_access"
          />
        </FormField>
        <FormField label="令牌有效期">
          <div className="dt-ops-ttl-row">
            <div className="dt-ops-ttl-field">
              <span className="dt-ops-ttl-cap">Access（分钟）</span>
              <NumberInput
                value={form.accessTokenTtl}
                onChange={(v) => setForm((f) => ({ ...f, accessTokenTtl: v ?? 0 }))}
                min={1}
                max={525600}
                width="100%"
              />
            </div>
            <div className="dt-ops-ttl-field">
              <span className="dt-ops-ttl-cap">Refresh（分钟）</span>
              <NumberInput
                value={form.refreshTokenTtl}
                onChange={(v) => setForm((f) => ({ ...f, refreshTokenTtl: v ?? 0 }))}
                min={1}
                max={525600}
                width="100%"
              />
            </div>
          </div>
        </FormField>
        <FormField label="启用">
          <SwitchInput
            checked={form.enabled}
            onChange={(v) => setForm((f) => ({ ...f, enabled: v }))}
            disabled={Boolean(editing && editing.builtIn)}
          />
        </FormField>
      </ModalDialog>
    </PagePanel>
  )
}

export default OpsOAuthClientsPage
