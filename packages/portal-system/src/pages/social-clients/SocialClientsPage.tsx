import { useDovetail } from '@dovetail-dev/core'
import {
  AlertBox,
  Button,
  DataTable,
  FormField,
  ModalDialog,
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
import type { SocialClientItem, SocialClientPayload } from '../../types'

const PROVIDERS = [
  { value: 'github', label: 'GitHub' },
  { value: 'gitee', label: 'Gitee' },
  { value: 'wechat', label: '微信' },
  { value: 'dingtalk', label: '钉钉' },
  { value: 'oidc', label: '企业 OIDC' },
]

interface SocialForm {
  provider: string
  client_id: string
  client_secret: string
  auto_register: boolean
  enabled: boolean
}

const EMPTY_FORM: SocialForm = {
  provider: 'github',
  client_id: '',
  client_secret: '',
  auto_register: false,
  enabled: true,
}

export function SocialClientsPage() {
  const { api, auth, notify, confirm } = useDovetail()
  const canCreate = auth.hasPermission('system:social-client:create')
  const canUpdate = auth.hasPermission('system:social-client:update')
  const canDelete = auth.hasPermission('system:social-client:delete')
  const canRowAction = canUpdate || canDelete

  const [allRows, setAllRows] = useState<SocialClientItem[]>([])
  const [loading, setLoading] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [enabledFilter, setEnabledFilter] = useState('')
  const [tick, setTick] = useState(0)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<SocialClientItem | null>(null)
  const [form, setForm] = useState<SocialForm>(EMPTY_FORM)
  const [extraText, setExtraText] = useState('{}')
  const [saving, setSaving] = useState(false)

  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    setLoading(true)
    api
      .get<{ items: SocialClientItem[] }>('api/v1/social/clients')
      .then((data) => setAllRows(data.items || []))
      .catch((err) => notify(errorMessage(err), 'error'))
      .finally(() => setLoading(false))
  }, [api, tick, notify])

  const filteredRows = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return allRows.filter((row) => {
      if (enabledFilter && String(row.enabled) !== enabledFilter) return false
      if (!kw) return true
      return (
        row.provider.toLowerCase().includes(kw) ||
        row.provider_name.toLowerCase().includes(kw) ||
        row.client_id.toLowerCase().includes(kw)
      )
    })
  }, [allRows, keyword, enabledFilter])

  function openCreate() {
    setEditing(null)
    setForm(EMPTY_FORM)
    setExtraText('{}')
    setDialogOpen(true)
  }

  function openEdit(row: SocialClientItem) {
    setEditing(row)
    setForm({
      provider: row.provider,
      client_id: row.client_id,
      client_secret: '',
      auto_register: row.auto_register,
      enabled: row.enabled,
    })
    setExtraText(JSON.stringify(row.extra_config || {}, null, 2))
    setDialogOpen(true)
  }

  async function save() {
    if (!form.provider) {
      notify('请选择三方平台', 'warning')
      return
    }
    if (!form.client_id.trim()) {
      notify('请输入 Client ID', 'warning')
      return
    }
    let extra: Record<string, unknown>
    try {
      extra = JSON.parse(extraText || '{}')
    } catch {
      notify('扩展配置不是合法的 JSON', 'warning')
      return
    }
    setSaving(true)
    try {
      if (editing) {
        const payload: Partial<SocialClientPayload> = {
          client_id: form.client_id.trim(),
          extra_config: extra,
          auto_register: form.auto_register,
          enabled: form.enabled,
        }
        if (form.client_secret) payload.client_secret = form.client_secret
        await api.put(`api/v1/social/clients/${editing.id}`, payload)
        notify('已保存', 'success')
      } else {
        await api.post('api/v1/social/clients', {
          provider: form.provider,
          client_id: form.client_id.trim(),
          client_secret: form.client_secret,
          extra_config: extra,
          auto_register: form.auto_register,
          enabled: form.enabled,
        })
        notify('已新增三方应用', 'success')
      }
      setDialogOpen(false)
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  async function remove(row: SocialClientItem) {
    const ok = await confirm({
      title: '删除确认',
      message: `确认删除「${row.provider_name}」配置？已登录用户的绑定关系不受影响。`,
      danger: true,
    })
    if (!ok) return
    try {
      await api.delete(`api/v1/social/clients/${row.id}`)
      notify('已删除', 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  async function toggle(row: SocialClientItem) {
    try {
      await api.put(`api/v1/social/clients/${row.id}`, { enabled: !row.enabled })
      notify(row.enabled ? '已停用' : '已启用', 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  const columns = useMemo<Array<Column<SocialClientItem>>>(() => {
    const list: Array<Column<SocialClientItem>> = [
      { key: 'provider_name', title: '平台', width: 140, render: (r) => r.provider_name },
      {
        key: 'client_id',
        title: 'Client ID',
        width: 220,
        ellipsis: true,
        render: (r) => <span className="dt-mono">{r.client_id}</span>,
      },
      {
        key: 'auto_register',
        title: '自助注册',
        width: 110,
        render: (r) => (
          <TagBox color={r.auto_register ? 'green' : 'default'}>{r.auto_register ? '开放' : '关闭'}</TagBox>
        ),
      },
      {
        key: 'enabled',
        title: '状态',
        width: 100,
        render: (r) => <TagBox color={r.enabled ? 'green' : 'red'}>{r.enabled ? '启用' : '停用'}</TagBox>,
      },
      {
        key: 'has_secret',
        title: '密钥',
        width: 90,
        render: (r) => <span className="dt-mono dt-sys-muted">{r.has_secret ? '已配置' : '未配置'}</span>,
      },
      {
        key: 'created_at',
        title: '创建时间',
        width: 170,
        render: (r) => (
          <span className="dt-mono dt-sys-muted">{r.created_at ? formatDateTime(r.created_at) : '—'}</span>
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
            {canUpdate && (
              <Button variant="link" size="sm" onClick={() => void toggle(r)}>
                {r.enabled ? '停用' : '启用'}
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

  return (
    <PagePanel
      search={
        <>
          <TextInput value={keyword} onChange={setKeyword} placeholder="搜索平台 / Client ID" width={260} />
          <SelectInput
            value={enabledFilter}
            onChange={(v) => setEnabledFilter(String(v ?? ''))}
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
              setEnabledFilter('')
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
              新增应用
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
        emptyText="暂无三方应用"
      />

      <ModalDialog
        open={dialogOpen}
        title={editing ? '编辑三方应用' : '新增三方应用'}
        width={520}
        loading={saving}
        okText="确定"
        onClose={() => setDialogOpen(false)}
        onOk={() => void save()}
      >
        <FormField label="三方平台" required>
          <SelectInput
            value={form.provider}
            onChange={(v) => setForm((f) => ({ ...f, provider: String(v ?? 'github') }))}
            width="100%"
            allowClear={false}
            disabled={Boolean(editing)}
            options={PROVIDERS}
          />
        </FormField>
        <FormField label="Client ID" required>
          <TextInput
            value={form.client_id}
            onChange={(v) => setForm((f) => ({ ...f, client_id: v }))}
            placeholder="三方应用 Client ID"
            width="100%"
            allowClear={false}
          />
        </FormField>
        <FormField label="Client Secret">
          <TextInput
            value={form.client_secret}
            onChange={(v) => setForm((f) => ({ ...f, client_secret: v }))}
            type="password"
            placeholder={editing ? '留空表示不修改' : '三方应用密钥，加密存储'}
            width="100%"
            allowClear={false}
          />
        </FormField>
        <FormField label="扩展配置">
          <TextArea value={extraText} onChange={setExtraText} rows={4} placeholder="JSON，如钉钉 corpId" />
        </FormField>
        {form.provider === 'oidc' && (
          <div className="dt-sys-gap">
            <AlertBox
              type="info"
              message='企业 OIDC 需在扩展配置中填写 issuer，例如：{"issuer":"https://idp.example.com"}'
              description="可选 scope 字段，默认 openid profile email；端点通过 Issuer Discovery 自动获取。"
            />
          </div>
        )}
        <FormField label="自助注册" hint="未绑定用户是否允许三方登录后自动加入本租户">
          <SwitchInput
            checked={form.auto_register}
            onChange={(v) => setForm((f) => ({ ...f, auto_register: v }))}
          />
        </FormField>
        <FormField label="启用">
          <SwitchInput checked={form.enabled} onChange={(v) => setForm((f) => ({ ...f, enabled: v }))} />
        </FormField>
      </ModalDialog>
    </PagePanel>
  )
}

export default SocialClientsPage
