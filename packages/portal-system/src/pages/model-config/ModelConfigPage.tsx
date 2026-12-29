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
  TextInput,
  ToolbarSpacer,
  formatDateTime,
  type Column,
} from '@dovetail-dev/ui'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { TotalHint } from '../../components/TotalHint'
import { errorMessage } from '../../utils/format'
import type { ModelConfigItem, ModelConfigPayload, TestModelResult } from '../../types'

interface ModelForm {
  name: string
  provider: string
  base_url: string
  api_key: string
  model_name: string
  enabled: boolean
  is_default: boolean
  temperature: number
  max_tokens: number
  timeout_seconds: number
  backup_model_id: string
  sort: number
}

const EMPTY_FORM: ModelForm = {
  name: '',
  provider: 'openai_compatible',
  base_url: '',
  api_key: '',
  model_name: '',
  enabled: true,
  is_default: false,
  temperature: 0.7,
  max_tokens: 4000,
  timeout_seconds: 120,
  backup_model_id: '',
  sort: 0,
}

export function ModelConfigPage() {
  const { api, auth, notify, confirm } = useDovetail()
  const canCreate = auth.hasPermission('system:model-config:create')
  const canUpdate = auth.hasPermission('system:model-config:update')
  const canDelete = auth.hasPermission('system:model-config:delete')
  const canTest = auth.hasPermission('system:model-config:test')
  const canRowAction = canUpdate || canDelete || canTest

  const [rows, setRows] = useState<ModelConfigItem[]>([])
  const [loading, setLoading] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [tick, setTick] = useState(0)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<ModelForm>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    setLoading(true)
    api
      .get<ModelConfigItem[]>('api/v1/model-configs')
      .then((data) => setRows(data || []))
      .catch((err) => notify(errorMessage(err), 'error'))
      .finally(() => setLoading(false))
  }, [api, tick, notify])

  const filtered = useMemo(() => {
    const value = keyword.trim().toLowerCase()
    if (!value) return rows
    return rows.filter(
      (row) => row.name.toLowerCase().includes(value) || row.model_name.toLowerCase().includes(value),
    )
  }, [rows, keyword])

  function openCreate() {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setDialogOpen(true)
  }

  function openEdit(row: ModelConfigItem) {
    setEditingId(row.id)
    setForm({
      name: row.name,
      provider: row.provider,
      base_url: row.base_url,
      api_key: row.api_key,
      model_name: row.model_name,
      enabled: row.enabled,
      is_default: row.is_default,
      temperature: row.temperature,
      max_tokens: row.max_tokens,
      timeout_seconds: row.timeout_seconds,
      backup_model_id: row.backup_model_id || '',
      sort: row.sort,
    })
    setDialogOpen(true)
  }

  async function submit() {
    if (!form.name.trim()) {
      notify('请填写配置名称', 'warning')
      return
    }
    if (!form.base_url.trim()) {
      notify('请填写接口地址', 'warning')
      return
    }
    if (!form.model_name.trim()) {
      notify('请填写模型名称', 'warning')
      return
    }
    if (!editingId && !form.api_key.trim()) {
      notify('请填写 API Key', 'warning')
      return
    }
    setSaving(true)
    try {
      const payload: ModelConfigPayload = {
        name: form.name.trim(),
        provider: form.provider,
        base_url: form.base_url.trim(),
        api_key: form.api_key.trim(),
        model_name: form.model_name.trim(),
        enabled: form.enabled,
        is_default: form.is_default,
        temperature: form.temperature,
        max_tokens: form.max_tokens,
        timeout_seconds: form.timeout_seconds,
        backup_model_id: form.backup_model_id || null,
        sort: form.sort,
      }
      if (editingId) await api.put(`api/v1/model-configs/${editingId}`, payload)
      else await api.post('api/v1/model-configs', payload)
      notify(editingId ? '已保存' : '已新增模型配置', 'success')
      setDialogOpen(false)
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  async function remove(row: ModelConfigItem) {
    const ok = await confirm({ title: '删除确认', message: `确认删除「${row.name}」？`, danger: true })
    if (!ok) return
    try {
      await api.delete(`api/v1/model-configs/${row.id}`)
      notify('已删除', 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  async function test(row: ModelConfigItem) {
    try {
      const result = await api.post<TestModelResult>(`api/v1/model-configs/${row.id}/test`)
      notify(`${result.message}（${result.latency_ms} ms）`, result.ok ? 'success' : 'warning')
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  const backupOptions = useMemo(
    () => rows.filter((row) => row.id !== editingId).map((row) => ({ label: row.name, value: row.id })),
    [rows, editingId],
  )

  const columns = useMemo<Array<Column<ModelConfigItem>>>(() => {
    const list: Array<Column<ModelConfigItem>> = [
      { key: 'name', title: '配置名称', width: 170, ellipsis: true, render: (r) => r.name },
      { key: 'model_name', title: '模型', width: 190, ellipsis: true, render: (r) => r.model_name },
      { key: 'base_url', title: '接口地址', width: 250, ellipsis: true, render: (r) => r.base_url },
      {
        key: 'is_default',
        title: '默认',
        width: 80,
        render: (r) =>
          r.is_default ? <TagBox color="green">默认</TagBox> : <span className="dt-sys-muted">—</span>,
      },
      {
        key: 'enabled',
        title: '状态',
        width: 84,
        render: (r) => (
          <span className={r.enabled ? 'dt-sys-ok' : 'dt-sys-muted'}>{r.enabled ? '启用' : '停用'}</span>
        ),
      },
      {
        key: 'created_at',
        title: '创建时间',
        width: 170,
        render: (r) => <span className="dt-mono">{formatDateTime(r.created_at)}</span>,
      },
    ]
    if (canRowAction) {
      list.push({
        key: 'actions',
        title: '操作',
        width: 200,
        render: (r) => (
          <>
            {canTest && (
              <Button variant="link" size="sm" onClick={() => void test(r)}>
                测试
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
  }, [canRowAction, canTest, canUpdate, canDelete])

  return (
    <PagePanel
      search={
        <>
          <TextInput value={keyword} onChange={setKeyword} placeholder="搜索名称 / 模型" width={260} />
          <Button onClick={() => setKeyword('')}>重置</Button>
          <ToolbarSpacer />
          <TotalHint total={filtered.length} />
        </>
      }
      toolbar={
        <>
          {canCreate && (
            <Button variant="primary" onClick={openCreate}>
              新增配置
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
        data={filtered}
        rowKey={(r) => r.id}
        loading={loading}
        emptyText="暂无模型配置"
      />

      <ModalDialog
        open={dialogOpen}
        title={editingId ? '编辑模型配置' : '新增模型配置'}
        width={620}
        loading={saving}
        onClose={() => setDialogOpen(false)}
        onOk={() => void submit()}
      >
        <FormField label="配置名称" required>
          <TextInput
            value={form.name}
            onChange={(v) => setForm((f) => ({ ...f, name: v }))}
            placeholder="例如：DeepSeek 生产"
            width="100%"
            allowClear={false}
          />
        </FormField>
        <FormField label="接口地址" required>
          <TextInput
            value={form.base_url}
            onChange={(v) => setForm((f) => ({ ...f, base_url: v }))}
            placeholder="https://api.example.com/v1"
            width="100%"
            allowClear={false}
          />
        </FormField>
        <FormField label="模型名称" required>
          <TextInput
            value={form.model_name}
            onChange={(v) => setForm((f) => ({ ...f, model_name: v }))}
            placeholder="deepseek-chat"
            width="100%"
            allowClear={false}
          />
        </FormField>
        <FormField label="API Key" required={!editingId}>
          <TextInput
            value={form.api_key}
            onChange={(v) => setForm((f) => ({ ...f, api_key: v }))}
            type="password"
            placeholder="留空沿用原密钥"
            width="100%"
          />
        </FormField>
        <FormField label="默认模型">
          <SwitchInput
            checked={form.is_default}
            onChange={(v) => setForm((f) => ({ ...f, is_default: v }))}
          />
        </FormField>
        <FormField label="启用">
          <SwitchInput checked={form.enabled} onChange={(v) => setForm((f) => ({ ...f, enabled: v }))} />
        </FormField>
        <FormField label="备用模型">
          <SelectInput
            value={form.backup_model_id}
            onChange={(v) => setForm((f) => ({ ...f, backup_model_id: String(v ?? '') }))}
            placeholder="主模型失败时切换"
            width="100%"
            options={backupOptions}
          />
        </FormField>
        <FormField label="随机度">
          <NumberInput
            value={form.temperature}
            onChange={(v) => setForm((f) => ({ ...f, temperature: v ?? 0.7 }))}
            min={0}
            max={2}
          />
        </FormField>
        <FormField label="最大输出">
          <NumberInput
            value={form.max_tokens}
            onChange={(v) => setForm((f) => ({ ...f, max_tokens: v ?? 4000 }))}
            min={1}
            max={128000}
          />
        </FormField>
        <FormField label="超时（秒）">
          <NumberInput
            value={form.timeout_seconds}
            onChange={(v) => setForm((f) => ({ ...f, timeout_seconds: v ?? 120 }))}
            min={10}
            max={600}
          />
        </FormField>
        <FormField label="排序">
          <NumberInput value={form.sort} onChange={(v) => setForm((f) => ({ ...f, sort: v ?? 0 }))} min={0} />
        </FormField>
      </ModalDialog>
    </PagePanel>
  )
}

export default ModelConfigPage
