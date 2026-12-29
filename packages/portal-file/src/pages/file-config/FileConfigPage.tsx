import { useDovetail } from '@dovetail-dev/core'
import {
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
import type { FileConfigItem, FileConfigPayload } from '../../types'

interface ConfigForm {
  name: string
  code: string
  storage: number
  base_path: string
  endpoint: string
  region: string
  bucket: string
  access_key: string
  secret_key: string
  domain: string
  path_style: boolean
  remark: string
}

const EMPTY_FORM: ConfigForm = {
  name: '',
  code: '',
  storage: 10,
  base_path: '',
  endpoint: '',
  region: 'us-east-1',
  bucket: '',
  access_key: '',
  secret_key: '',
  domain: '',
  path_style: false,
  remark: '',
}

const STORAGE_OPTIONS = [
  { label: '本地磁盘', value: '10' },
  { label: 'S3 对象存储', value: '20' },
]

/** 存储位置摘要：S3 展示 bucket @ endpoint，本地磁盘展示根目录。 */
function configSummary(row: FileConfigItem): string {
  if (row.storage === 20) {
    const bucket = row.config?.bucket ? String(row.config.bucket) : ''
    const endpoint = row.config?.endpoint ? String(row.config.endpoint) : ''
    return bucket && endpoint ? `${bucket} @ ${endpoint}` : bucket || endpoint || '—'
  }
  const base = row.config?.base_path
  return base ? String(base) : '默认 uploads/files'
}

/** 文件配置（对齐旧版 file/config）：存储配置增删改与设为主配置。 */
export function FileConfigPage() {
  const { api, auth, notify, confirm } = useDovetail()
  const canCreate = auth.hasPermission('file:config:create')
  const canUpdate = auth.hasPermission('file:config:update')
  const canDelete = auth.hasPermission('file:config:delete')
  const canMaster = auth.hasPermission('file:config:master')
  const canRowAction = canUpdate || canDelete || canMaster

  const [rows, setRows] = useState<FileConfigItem[]>([])
  const [loading, setLoading] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [storageFilter, setStorageFilter] = useState('')

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<FileConfigItem | null>(null)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState<ConfigForm>(EMPTY_FORM)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await api.get<FileConfigItem[]>('api/v1/file-configs')
      setRows(Array.isArray(data) ? data : [])
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setLoading(false)
    }
  }, [api, notify])

  useEffect(() => {
    void load()
  }, [load])

  const filteredRows = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return rows.filter((row) => {
      if (storageFilter && row.storage !== Number(storageFilter)) return false
      if (!kw) return true
      return (
        row.name.toLowerCase().includes(kw) ||
        row.code.toLowerCase().includes(kw) ||
        (row.remark ?? '').toLowerCase().includes(kw)
      )
    })
  }, [rows, keyword, storageFilter])

  const reset = () => {
    setKeyword('')
    setStorageFilter('')
  }

  const openCreate = () => {
    setEditing(null)
    setForm(EMPTY_FORM)
    setDialogOpen(true)
  }

  const openEdit = (row: FileConfigItem) => {
    setEditing(row)
    setForm({
      name: row.name,
      code: row.code,
      storage: row.storage,
      base_path: row.config?.base_path ?? '',
      endpoint: row.config?.endpoint ?? '',
      region: row.config?.region ?? 'us-east-1',
      bucket: row.config?.bucket ?? '',
      access_key: row.config?.access_key ?? '',
      secret_key: '',
      domain: row.config?.domain ?? '',
      path_style: Boolean(row.config?.path_style),
      remark: row.remark ?? '',
    })
    setDialogOpen(true)
  }

  const patch = (value: Partial<ConfigForm>) => setForm((prev) => ({ ...prev, ...value }))

  const save = async () => {
    if (!form.name.trim()) {
      notify('请输入配置名称', 'warning')
      return
    }
    if (!form.code.trim()) {
      notify('请输入配置编码', 'warning')
      return
    }
    if (form.storage === 20) {
      if (!form.endpoint.trim()) {
        notify('请输入 endpoint', 'warning')
        return
      }
      if (!form.bucket.trim()) {
        notify('请输入 bucket', 'warning')
        return
      }
      if (!form.access_key.trim()) {
        notify('请输入 AccessKey', 'warning')
        return
      }
      if (!editing && !form.secret_key.trim()) {
        notify('请输入 SecretKey', 'warning')
        return
      }
    }
    setSaving(true)
    try {
      let configObject: Record<string, unknown> = {}
      if (form.storage === 10) {
        configObject = { base_path: form.base_path.trim() }
      } else if (form.storage === 20) {
        configObject = {
          endpoint: form.endpoint.trim().replace(/\/+$/, ''),
          region: form.region.trim() || 'us-east-1',
          bucket: form.bucket.trim(),
          access_key: form.access_key.trim(),
          domain: form.domain.trim(),
          path_style: form.path_style,
        }
        // 编辑时留空表示沿用原密钥，后端负责保留密文。
        if (form.secret_key.trim()) configObject.secret_key = form.secret_key.trim()
      }
      const payload: FileConfigPayload = {
        name: form.name.trim(),
        code: form.code.trim().toLowerCase(),
        storage: form.storage,
        config: JSON.stringify(configObject),
        remark: form.remark.trim(),
      }
      if (editing) {
        await api.put(`api/v1/file-configs/${editing.id}`, {
          name: payload.name,
          config: payload.config,
          remark: payload.remark,
        })
        notify('已保存', 'success')
      } else {
        await api.post('api/v1/file-configs', payload)
        notify('已新增文件存储配置', 'success')
      }
      setDialogOpen(false)
      await load()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  const setMaster = async (row: FileConfigItem) => {
    const ok = await confirm({
      title: '主配置确认',
      message: `确认将「${row.name}」设为主配置？后续上传将使用该配置。`,
    })
    if (!ok) return
    try {
      await api.post(`api/v1/file-configs/${row.id}/master`)
      notify('已切换主配置', 'success')
      await load()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  const remove = async (row: FileConfigItem) => {
    const ok = await confirm({ title: '删除确认', message: `确认删除「${row.name}」？`, danger: true })
    if (!ok) return
    try {
      await api.delete(`api/v1/file-configs/${row.id}`)
      notify('已删除', 'success')
      await load()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  const columns: Array<Column<FileConfigItem>> = [
    {
      key: 'name',
      title: '配置名称',
      width: 150,
      render: (row) => row.name,
    },
    {
      key: 'code',
      title: '编码',
      width: 140,
      ellipsis: true,
      render: (row) => <span className="dt-mono dt-file-muted">{row.code}</span>,
    },
    {
      key: 'storage_label',
      title: '存储器',
      width: 120,
      render: (row) => row.storage_label,
    },
    {
      key: 'location',
      title: '存储位置',
      width: 180,
      ellipsis: true,
      render: (row) => <span className="dt-mono dt-file-muted">{configSummary(row)}</span>,
    },
    {
      key: 'master',
      title: '主配置',
      width: 90,
      render: (row) => (
        <TagBox color={row.is_master ? 'green' : undefined}>{row.is_master ? '是' : '否'}</TagBox>
      ),
    },
    {
      key: 'built_in',
      title: '内置',
      width: 80,
      render: (row) => (row.built_in ? '是' : '否'),
    },
    {
      key: 'remark',
      title: '备注',
      width: 150,
      ellipsis: true,
      render: (row) => row.remark || '',
    },
    {
      key: 'created',
      title: '创建时间',
      width: 170,
      render: (row) => <span className="dt-mono dt-file-muted">{formatDateTime(row.created_at)}</span>,
    },
  ]

  if (canRowAction) {
    columns.push({
      key: 'actions',
      title: '操作',
      width: 210,
      render: (row) => (
        <div className="dt-file-row-actions">
          {canUpdate && !row.built_in && (
            <Button variant="link" size="sm" onClick={() => openEdit(row)}>
              编辑
            </Button>
          )}
          {canMaster && !row.is_master && (
            <Button
              variant="link"
              size="sm"
              className="dt-file-link-warning"
              onClick={() => void setMaster(row)}
            >
              设为主配置
            </Button>
          )}
          {canDelete && !row.built_in && !row.is_master && (
            <Button variant="link" size="sm" className="dt-file-link-danger" onClick={() => void remove(row)}>
              删除
            </Button>
          )}
        </div>
      ),
    })
  }

  return (
    <>
      <PagePanel
        search={
          <>
            <TextInput
              width={240}
              value={keyword}
              placeholder="搜索名称 / 编码 / 备注"
              onChange={setKeyword}
            />
            <SelectInput
              width={130}
              value={storageFilter}
              placeholder="存储器"
              options={STORAGE_OPTIONS}
              onChange={(v) => setStorageFilter((v as string) || '')}
            />
            <Button onClick={reset}>重置</Button>
            <ToolbarSpacer />
            <TotalHint>{`TOTAL ${filteredRows.length}`}</TotalHint>
          </>
        }
        toolbar={
          <>
            {canCreate && (
              <Button variant="primary" onClick={openCreate}>
                新增配置
              </Button>
            )}
            <Button loading={loading} onClick={() => void load()}>
              刷新
            </Button>
          </>
        }
      >
        <DataTable<FileConfigItem>
          columns={columns}
          data={filteredRows}
          rowKey={(row) => row.id}
          loading={loading}
        />
      </PagePanel>

      <ModalDialog
        open={dialogOpen}
        title={editing ? '编辑文件存储配置' : '新增文件存储配置'}
        width={780}
        onClose={() => setDialogOpen(false)}
        onOk={() => void save()}
        okText="确定"
        loading={saving}
      >
        <div className="dt-file-form-grid">
          <FormField label="配置名称" required>
            <TextInput
              width="100%"
              value={form.name}
              placeholder="如：本地磁盘（备份）"
              onChange={(name) => patch({ name })}
            />
          </FormField>
          <FormField label="配置编码" required>
            <TextInput
              width="100%"
              value={form.code}
              disabled={Boolean(editing)}
              placeholder="如：local-backup"
              onChange={(code) => patch({ code })}
            />
          </FormField>
          <FormField label="存储器">
            <SelectInput
              width="100%"
              value={String(form.storage)}
              disabled={Boolean(editing)}
              allowClear={false}
              options={STORAGE_OPTIONS}
              onChange={(v) => patch({ storage: Number(v) === 20 ? 20 : 10 })}
            />
          </FormField>
          {form.storage === 10 && (
            <FormField label="存储根目录">
              <TextInput
                width="100%"
                value={form.base_path}
                disabled={Boolean(editing)}
                placeholder="留空则使用 uploads/files/{租户}"
                onChange={(base_path) => patch({ base_path })}
              />
            </FormField>
          )}
          {form.storage === 20 && (
            <>
              <FormField label="Endpoint" required>
                <TextInput
                  width="100%"
                  value={form.endpoint}
                  placeholder="https://s3.example.com"
                  onChange={(endpoint) => patch({ endpoint })}
                />
              </FormField>
              <FormField label="Region">
                <TextInput
                  width="100%"
                  value={form.region}
                  placeholder="us-east-1"
                  onChange={(region) => patch({ region })}
                />
              </FormField>
              <FormField label="Bucket" required>
                <TextInput
                  width="100%"
                  value={form.bucket}
                  placeholder="文件存储桶"
                  onChange={(bucket) => patch({ bucket })}
                />
              </FormField>
              <FormField label="AccessKey" required>
                <TextInput
                  width="100%"
                  value={form.access_key}
                  placeholder="访问密钥 ID"
                  onChange={(access_key) => patch({ access_key })}
                />
              </FormField>
              <FormField label="SecretKey" required={!editing}>
                <TextInput
                  width="100%"
                  type="password"
                  value={form.secret_key}
                  placeholder={editing ? '留空保持不变' : '访问密钥 Secret'}
                  onChange={(secret_key) => patch({ secret_key })}
                />
              </FormField>
              <FormField label="访问域名">
                <TextInput
                  width="100%"
                  value={form.domain}
                  placeholder="选填，仅用于展示"
                  onChange={(domain) => patch({ domain })}
                />
              </FormField>
              <FormField label="Path-Style">
                <SwitchInput checked={form.path_style} onChange={(path_style) => patch({ path_style })} />
              </FormField>
            </>
          )}
        </div>
        <FormField label="备注">
          <TextArea rows={2} value={form.remark} onChange={(remark) => patch({ remark })} />
        </FormField>
      </ModalDialog>
    </>
  )
}
