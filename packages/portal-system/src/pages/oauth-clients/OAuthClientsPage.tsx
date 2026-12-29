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
} from '@dovetail-dev/ui'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { TotalHint } from '../../components/TotalHint'
import { errorMessage } from '../../utils/format'
import type { OAuthClientDefaults, OAuthClientItem, OAuthClientPayload } from '../../types'

const GRANT_OPTIONS = [
  { value: 'password', label: '密码模式' },
  { value: 'authorization_code', label: '授权码' },
  { value: 'refresh_token', label: '刷新令牌' },
  { value: 'client_credentials', label: '客户端凭证' },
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

const FALLBACK_DEFAULTS: OAuthClientDefaults = { accessTokenTtl: 30, refreshTokenTtl: 10080 }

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

export function OAuthClientsPage() {
  const { api, auth, notify, confirm } = useDovetail()
  const canCreate = auth.hasPermission('system:oauth-client:create')
  const canUpdate = auth.hasPermission('system:oauth-client:update')
  const canDelete = auth.hasPermission('system:oauth-client:delete')
  const canToggle = auth.hasPermission('system:oauth-client:toggle')
  const canRowAction = canUpdate || canDelete || canToggle

  const [allRows, setAllRows] = useState<OAuthClientItem[]>([])
  const [loading, setLoading] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [activeFilter, setActiveFilter] = useState('')
  const [defaults, setDefaults] = useState<OAuthClientDefaults>(FALLBACK_DEFAULTS)
  const [tick, setTick] = useState(0)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<OAuthClientItem | null>(null)
  const [form, setForm] = useState<ClientForm>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    setLoading(true)
    Promise.all([
      api.get<{ items: OAuthClientItem[] }>('api/v1/oauth-clients').then((d) => d.items || []),
      api.get<OAuthClientDefaults>('api/v1/oauth-clients/defaults').catch(() => FALLBACK_DEFAULTS),
    ])
      .then(([rows, globalDefaults]) => {
        setAllRows(rows)
        setDefaults(globalDefaults || FALLBACK_DEFAULTS)
      })
      .catch((err) => notify(errorMessage(err), 'error'))
      .finally(() => setLoading(false))
  }, [api, tick, notify])

  const filteredRows = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return allRows.filter((row) => {
      if (activeFilter && String(row.isActive) !== activeFilter) return false
      if (!kw) return true
      return row.clientId.toLowerCase().includes(kw) || (row.clientName || '').toLowerCase().includes(kw)
    })
  }, [allRows, keyword, activeFilter])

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
      scopes: row.scopes,
      accessTokenTtl: row.accessTokenTtl ?? defaults.accessTokenTtl,
      refreshTokenTtl: row.refreshTokenTtl ?? defaults.refreshTokenTtl,
      enabled: row.isActive,
    })
    setDialogOpen(true)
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
      .map((s) => s.trim())
      .filter(Boolean)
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
          accessTokenTtl: form.accessTokenTtl === defaults.accessTokenTtl ? 0 : (form.accessTokenTtl ?? 0),
          refreshTokenTtl:
            form.refreshTokenTtl === defaults.refreshTokenTtl ? 0 : (form.refreshTokenTtl ?? 0),
        }
        if (form.clientType === 'confidential' && form.clientSecret) payload.clientSecret = form.clientSecret
        await api.put(`api/v1/oauth-clients/${editing.id}`, payload)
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
          accessTokenTtl: form.accessTokenTtl === defaults.accessTokenTtl ? 0 : form.accessTokenTtl,
          refreshTokenTtl: form.refreshTokenTtl === defaults.refreshTokenTtl ? 0 : form.refreshTokenTtl,
        }
        await api.post('api/v1/oauth-clients', payload)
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
      message: `确认删除客户端「${row.clientId}」？使用该客户端的登录请求将失效。`,
      danger: true,
    })
    if (!ok) return
    try {
      await api.delete(`api/v1/oauth-clients/${row.id}`)
      notify('已删除', 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  async function toggle(row: OAuthClientItem) {
    try {
      await api.post(`api/v1/oauth-clients/${row.id}/toggle`)
      notify(row.isActive ? '已停用' : '已启用', 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  const columns = useMemo<Array<Column<OAuthClientItem>>>(() => {
    const list: Array<Column<OAuthClientItem>> = [
      {
        key: 'clientId',
        title: 'Client ID',
        width: 180,
        ellipsis: true,
        render: (r) => <span className="dt-mono">{r.clientId}</span>,
      },
      { key: 'clientName', title: '名称', width: 160, ellipsis: true, render: (r) => r.clientName || '—' },
      {
        key: 'clientType',
        title: '类型',
        width: 100,
        render: (r) => (
          <TagBox color={r.clientType === 'confidential' ? 'orange' : 'blue'}>
            {r.clientType === 'confidential' ? '机密' : '公开'}
          </TagBox>
        ),
      },
      {
        key: 'consentRequired',
        title: '同意页',
        width: 100,
        render: (r) => <span className="dt-sys-muted">{r.consentRequired ? '需要确认' : '免确认'}</span>,
      },
      {
        key: 'redirectUris',
        title: '回调地址',
        width: 210,
        ellipsis: true,
        render: (r) => (
          <span className="dt-mono dt-sys-muted">{(r.redirectUris || []).join(' , ') || '—'}</span>
        ),
      },
      {
        key: 'accessTokenTtl',
        title: 'Access 有效期',
        width: 130,
        render: (r) => (
          <span className="dt-mono dt-sys-muted">
            {r.accessTokenTtl ? `${r.accessTokenTtl} 分钟` : '全局'}
          </span>
        ),
      },
      {
        key: 'refreshTokenTtl',
        title: 'Refresh 有效期',
        width: 140,
        render: (r) => (
          <span className="dt-mono dt-sys-muted">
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
        key: 'builtIn',
        title: '来源',
        width: 90,
        render: (r) =>
          r.builtIn ? <TagBox color="blue">内置</TagBox> : <span className="dt-sys-muted">自定义</span>,
      },
      {
        key: 'createdAt',
        title: '创建时间',
        width: 170,
        render: (r) => (
          <span className="dt-mono dt-sys-muted">{r.createdAt ? formatDateTime(r.createdAt) : '—'}</span>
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
            {canUpdate && (
              <Button variant="link" size="sm" onClick={() => openEdit(r)}>
                编辑
              </Button>
            )}
            {canToggle && (!r.builtIn || !r.isActive) && (
              <Button variant="link" size="sm" onClick={() => void toggle(r)}>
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
  }, [canRowAction, canUpdate, canDelete, canToggle])

  return (
    <PagePanel
      search={
        <>
          <TextInput value={keyword} onChange={setKeyword} placeholder="搜索客户端 ID / 名称" width={260} />
          <SelectInput
            value={activeFilter}
            onChange={(v) => setActiveFilter(String(v ?? ''))}
            placeholder="状态"
            width={130}
            options={[
              { label: '已启用', value: 'true' },
              { label: '已停用', value: 'false' },
            ]}
          />
          <Button
            onClick={() => {
              setKeyword('')
              setActiveFilter('')
            }}
          >
            重置
          </Button>
          <ToolbarSpacer />
          <TotalHint total={filteredRows.length} />
        </>
      }
      toolbar={
        <>
          {canCreate && (
            <Button variant="primary" onClick={openCreate}>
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
        data={filteredRows}
        rowKey={(r) => r.id}
        loading={loading}
        emptyText="暂无客户端"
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
            disabled={Boolean(editing)}
            placeholder="如 web、desktop、mcp-agent"
            width="100%"
            allowClear={false}
          />
        </FormField>
        <FormField label="名称">
          <TextInput
            value={form.clientName}
            onChange={(v) => setForm((f) => ({ ...f, clientName: v }))}
            placeholder="客户端展示名称"
            width="100%"
          />
        </FormField>
        <FormField label="应用说明">
          <TextInput
            value={form.description}
            onChange={(v) => setForm((f) => ({ ...f, description: v }))}
            placeholder="同意页展示的应用说明"
            width="100%"
          />
        </FormField>
        <FormField label="图标地址">
          <TextInput
            value={form.logoUrl}
            onChange={(v) => setForm((f) => ({ ...f, logoUrl: v }))}
            placeholder="同意页展示的 Logo URL"
            width="100%"
          />
        </FormField>
        <FormField label="同意页">
          <SwitchInput
            checked={form.consentRequired}
            onChange={(v) => setForm((f) => ({ ...f, consentRequired: v }))}
          />
        </FormField>
        <FormField label="客户端类型">
          <SelectInput
            value={form.clientType}
            onChange={(v) =>
              setForm((f) => ({ ...f, clientType: v === 'confidential' ? 'confidential' : 'public' }))
            }
            disabled={Boolean(editing)}
            width="100%"
            allowClear={false}
            options={[
              { label: '公开客户端（无需密钥）', value: 'public' },
              { label: '机密客户端（需密钥）', value: 'confidential' },
            ]}
          />
        </FormField>
        {form.clientType === 'confidential' && (
          <FormField label="客户端密钥" required={!editing}>
            <TextInput
              value={form.clientSecret}
              onChange={(v) => setForm((f) => ({ ...f, clientSecret: v }))}
              type="password"
              placeholder={editing ? '留空表示不修改' : '机密客户端必填'}
              width="100%"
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
            mode="multiple"
            width="100%"
            options={GRANT_OPTIONS}
          />
        </FormField>
        <FormField label="授权范围">
          <TextInput
            value={form.scopes}
            onChange={(v) => setForm((f) => ({ ...f, scopes: v }))}
            placeholder="如 openid profile api offline_access"
            width="100%"
          />
        </FormField>
        <FormField label="令牌有效期">
          <div className="dt-sys-ttl-row">
            <div className="dt-sys-ttl-field">
              <span className="dt-sys-meta-label">Access（分钟）</span>
              <NumberInput
                value={form.accessTokenTtl}
                onChange={(v) => setForm((f) => ({ ...f, accessTokenTtl: v ?? defaults.accessTokenTtl }))}
                min={1}
                max={525600}
                width="100%"
              />
            </div>
            <div className="dt-sys-ttl-field">
              <span className="dt-sys-meta-label">Refresh（分钟）</span>
              <NumberInput
                value={form.refreshTokenTtl}
                onChange={(v) => setForm((f) => ({ ...f, refreshTokenTtl: v ?? defaults.refreshTokenTtl }))}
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
            disabled={Boolean(editing?.builtIn)}
            onChange={(v) => setForm((f) => ({ ...f, enabled: v }))}
          />
        </FormField>
      </ModalDialog>
    </PagePanel>
  )
}

export default OAuthClientsPage
