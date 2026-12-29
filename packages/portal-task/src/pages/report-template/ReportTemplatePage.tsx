import { useDovetail } from '@dovetail-dev/core'
import {
  Button,
  DataTable,
  FormField,
  ModalDialog,
  PagePanel,
  RadioInput,
  SelectInput,
  Spinner,
  TagBox,
  TextInput,
  ToolbarSpacer,
  formatDateTime,
  type Column,
} from '@dovetail-dev/ui'
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { TotalHint } from '../../components/TotalHint'
import { errorMessage } from '../../utils/format'
import { uploadFile } from '../../api/files'
import type { TemplateItem, TemplatePayload, TemplatePreview } from '../../types'

const SCOPE_OPTIONS = [
  { label: '预置', value: 'preset' },
  { label: '租户', value: 'tenant' },
  { label: '个人', value: 'personal' },
]

const FORMAT_OPTIONS = [
  { label: 'Markdown', value: 'md' },
  { label: 'Word', value: 'docx' },
  { label: 'HTML', value: 'html' },
]

const SCOPE_RADIO = [
  { label: '租户', value: 'tenant' },
  { label: '个人', value: 'personal' },
]

/** 报告模板（对齐旧版 report/template）：模板上传/编辑/删除、预览与打印。 */
export function ReportTemplatePage() {
  const { api, auth, notify, confirm } = useDovetail()
  const isAdmin = auth.hasPermission('system:model-config:view')
  const canCreate = auth.hasPermission('report-template:create')
  const canUpdate = auth.hasPermission('report-template:update')
  const canDelete = auth.hasPermission('report-template:delete')

  const [rows, setRows] = useState<TemplateItem[]>([])
  const [loading, setLoading] = useState(false)
  const [scopeFilter, setScopeFilter] = useState('')
  const [formatFilter, setFormatFilter] = useState('')
  const [keyword, setKeyword] = useState('')

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<{
    name: string
    scope: 'tenant' | 'personal'
    format: 'md' | 'docx' | 'html'
  }>({
    name: '',
    scope: 'tenant',
    format: 'md',
  })
  const [uploadFileState, setUploadFileState] = useState<File | null>(null)
  const [dragging, setDragging] = useState(false)
  const [saving, setSaving] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [preview, setPreview] = useState<TemplatePreview | null>(null)
  const frameRef = useRef<HTMLIFrameElement>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await api.get<TemplateItem[]>('api/v1/report-templates')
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

  const filtered = useMemo(
    () =>
      rows.filter((row) => {
        if (scopeFilter && row.scope !== scopeFilter) return false
        if (formatFilter && row.format !== formatFilter) return false
        const value = keyword.trim().toLowerCase()
        return !value || row.name.toLowerCase().includes(value)
      }),
    [rows, scopeFilter, formatFilter, keyword],
  )

  const canEdit = (row: TemplateItem) => {
    if (!canUpdate || row.preset) return false
    return row.scope === 'tenant' ? isAdmin : row.owner_id === auth.userInfo?.sub
  }
  const canRemove = (row: TemplateItem) => {
    if (!canDelete || row.preset) return false
    return row.scope === 'tenant' ? isAdmin : row.owner_id === auth.userInfo?.sub
  }

  const reset = () => {
    setScopeFilter('')
    setFormatFilter('')
    setKeyword('')
  }

  const openCreate = () => {
    setEditingId(null)
    setForm({ name: '', scope: isAdmin ? 'tenant' : 'personal', format: 'md' })
    setUploadFileState(null)
    setDialogOpen(true)
  }

  const openEdit = (row: TemplateItem) => {
    setEditingId(row.id)
    setForm({ name: row.name, scope: row.scope === 'personal' ? 'personal' : 'tenant', format: row.format })
    setUploadFileState(null)
    setDialogOpen(true)
  }

  const editingRow = useMemo(() => rows.find((row) => row.id === editingId) ?? null, [rows, editingId])

  const submit = async () => {
    const file = uploadFileState
    if (!editingId && !file) {
      notify('请选择模板文件', 'warning')
      return
    }
    if (file) {
      const ext = file.name.split('.').pop()?.toLowerCase() || ''
      if (ext === 'doc') {
        notify('不支持旧版 .doc 格式，请将文档另存为 .docx 后上传', 'warning')
        return
      }
      if (form.format === 'docx' && ext !== 'docx') {
        notify('已选择 Word 格式，请上传 .docx 文件', 'warning')
        return
      }
      if (form.format !== 'docx' && ext === 'docx') {
        notify('上传的是 Word 文档，请将「格式」切换为 Word', 'warning')
        return
      }
    }
    if (!form.name.trim()) {
      notify('请填写模板名称', 'warning')
      return
    }
    setSaving(true)
    try {
      let fileId: string | undefined
      if (file) {
        const uploaded = await uploadFile(api, file, 'report-templates')
        fileId = uploaded.id
      }
      const payload: TemplatePayload = {
        name: form.name.trim(),
        format: form.format,
      }
      if (editingId) {
        if (fileId) payload.file_id = fileId
        await api.put(`api/v1/report-templates/${editingId}`, payload)
        notify('已保存', 'success')
      } else {
        payload.scope = form.scope
        payload.file_id = fileId
        await api.post('api/v1/report-templates', payload)
        notify('已上传模板', 'success')
      }
      setDialogOpen(false)
      await load()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  const remove = async (row: TemplateItem) => {
    const ok = await confirm({ title: '删除确认', message: `确认删除「${row.name}」？`, danger: true })
    if (!ok) return
    try {
      await api.delete(`api/v1/report-templates/${row.id}`)
      notify('已删除', 'success')
      await load()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  const openPreview = async (row: TemplateItem) => {
    setPreviewOpen(true)
    setPreviewLoading(true)
    setPreview(null)
    try {
      const data = await api.get<TemplatePreview>(`api/v1/report-templates/${row.id}/preview`)
      setPreview(data)
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setPreviewLoading(false)
    }
  }

  const printPreview = () => {
    frameRef.current?.contentWindow?.focus()
    frameRef.current?.contentWindow?.print()
  }

  const pickFile = (file: File | undefined) => {
    if (file) setUploadFileState(file)
  }

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    pickFile(event.dataTransfer.files?.[0])
  }

  const columns: Array<Column<TemplateItem>> = [
    {
      key: 'name',
      title: '模板名称',
      width: 220,
      ellipsis: true,
      render: (row) => row.name,
    },
    {
      key: 'scope',
      title: '来源',
      width: 100,
      render: (row) => (
        <TagBox color={row.preset ? 'blue' : row.scope === 'tenant' ? 'green' : 'orange'}>
          {row.preset ? '预置' : row.scope === 'tenant' ? '租户' : '个人'}
        </TagBox>
      ),
    },
    {
      key: 'format',
      title: '格式',
      width: 96,
      render: (row) => <span className="dt-task-upper">{row.format}</span>,
    },
    {
      key: 'file',
      title: '文件',
      width: 180,
      ellipsis: true,
      render: (row) => <span className="dt-task-muted">{row.file_name || '内置模板'}</span>,
    },
    {
      key: 'variables',
      title: '变量',
      width: 220,
      ellipsis: true,
      render: (row) => row.variables.join('、'),
    },
    {
      key: 'created',
      title: '创建时间',
      width: 170,
      render: (row) => (
        <span className="dt-mono">{row.created_at ? formatDateTime(row.created_at) : '—'}</span>
      ),
    },
    {
      key: 'actions',
      title: '操作',
      width: 176,
      render: (row) => (
        <div className="dt-task-row-actions">
          <Button variant="link" size="sm" onClick={() => void openPreview(row)}>
            预览
          </Button>
          {canEdit(row) && (
            <Button variant="link" size="sm" onClick={() => openEdit(row)}>
              编辑
            </Button>
          )}
          {canRemove(row) && (
            <Button variant="link" size="sm" className="dt-task-link-danger" onClick={() => void remove(row)}>
              删除
            </Button>
          )}
          {row.preset && !canEdit(row) && !canRemove(row) && <span className="dt-task-muted">只读</span>}
        </div>
      ),
    },
  ]

  return (
    <>
      <PagePanel
        search={
          <>
            <SelectInput
              width={120}
              value={scopeFilter}
              placeholder="来源"
              options={SCOPE_OPTIONS}
              onChange={(v) => setScopeFilter((v as string) || '')}
            />
            <SelectInput
              width={120}
              value={formatFilter}
              placeholder="格式"
              options={FORMAT_OPTIONS}
              onChange={(v) => setFormatFilter((v as string) || '')}
            />
            <TextInput
              width={220}
              value={keyword}
              placeholder="搜索模板名称"
              onEnter={() => void load()}
              onChange={setKeyword}
            />
            <Button onClick={() => void load()}>查询</Button>
            <Button onClick={reset}>重置</Button>
            <ToolbarSpacer />
            <TotalHint>{`TOTAL ${filtered.length}`}</TotalHint>
          </>
        }
        toolbar={
          <>
            {canCreate && (
              <Button variant="primary" onClick={openCreate}>
                上传模板
              </Button>
            )}
            <Button loading={loading} onClick={() => void load()}>
              刷新
            </Button>
          </>
        }
      >
        <DataTable<TemplateItem>
          columns={columns}
          data={filtered}
          rowKey={(row) => row.id}
          loading={loading}
        />
      </PagePanel>

      <ModalDialog
        open={dialogOpen}
        title={editingId ? '编辑模板' : '上传模板'}
        width={560}
        onClose={() => setDialogOpen(false)}
        onOk={() => void submit()}
        okText="保存"
        loading={saving}
      >
        <FormField label="模板名称" required>
          <TextInput
            width="100%"
            value={form.name}
            placeholder="例如：项目周报模板"
            onChange={(name) => setForm((prev) => ({ ...prev, name }))}
          />
        </FormField>
        {!editingId && (
          <FormField label="作用范围">
            <RadioInput
              value={form.scope}
              options={SCOPE_RADIO}
              onChange={(value) => setForm((prev) => ({ ...prev, scope: value as 'tenant' | 'personal' }))}
            />
          </FormField>
        )}
        <FormField label="格式">
          <SelectInput
            width="100%"
            allowClear={false}
            value={form.format}
            options={FORMAT_OPTIONS}
            onChange={(value) =>
              setForm((prev) => ({ ...prev, format: ((value as string) || 'md') as 'md' | 'docx' | 'html' }))
            }
          />
        </FormField>
        <FormField label={editingId ? '替换文件' : '模板文件'} required={!editingId}>
          <input
            ref={fileInputRef}
            type="file"
            accept=".md,.txt,.docx,.html,.htm"
            style={{ display: 'none' }}
            onChange={(e) => {
              pickFile(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          <div
            className={`dt-task-upload${dragging ? ' is-dragging' : ''}`}
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
          >
            {uploadFileState ? (
              <span className="dt-task-upload-file">{uploadFileState.name}</span>
            ) : (
              <span>选择 .md / .txt / .docx / .html 文件（不支持旧版 .doc）</span>
            )}
          </div>
          {editingId && !uploadFileState && (
            <div className="dt-form-hint">
              当前文件：{editingRow?.file_name || '内置模板'}（不选择则保持不变）
            </div>
          )}
        </FormField>
      </ModalDialog>

      <ModalDialog
        open={previewOpen}
        title={preview ? `预览 · ${preview.name}` : '预览模板'}
        width={900}
        onClose={() => setPreviewOpen(false)}
        footer={
          <div className="dt-modal-footer">
            {preview && <Button onClick={printPreview}>打印 / 另存 PDF</Button>}
            <Button variant="primary" onClick={() => setPreviewOpen(false)}>
              关闭
            </Button>
          </div>
        }
      >
        <div className="dt-task-tpl-preview-wrap">
          {previewLoading && !preview && (
            <div className="dt-task-loading">
              <Spinner />
            </div>
          )}
          {preview && (
            <>
              <div className="dt-task-tpl-preview-meta">
                <span>
                  格式：<b className="dt-task-upper">{preview.format}</b>
                </span>
                <span>
                  变量：<b>{preview.variables.length ? preview.variables.join('、') : '无'}</b>
                </span>
                <span className="dt-task-muted">高亮标记为模板变量，生成时自动填充</span>
              </div>
              <iframe
                ref={frameRef}
                srcDoc={preview.html}
                sandbox="allow-same-origin"
                title="模板预览"
                className="dt-task-tpl-preview-frame"
              />
            </>
          )}
        </div>
      </ModalDialog>
    </>
  )
}
