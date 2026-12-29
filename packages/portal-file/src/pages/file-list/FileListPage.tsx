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
  formatDateTime,
  formatSize,
  type Column,
} from '@dovetail-dev/ui'
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { Pager } from '../../components/Pager'
import { TotalHint } from '../../components/TotalHint'
import { downloadBlob } from '../../utils/download'
import { errorMessage } from '../../utils/format'
import { uploadFile } from '../../api/files'
import type { FileConfigItem, FileItem, FilePage } from '../../types'

interface ListQuery {
  page: number
  size: number
  keyword: string
  config_id: string
  storage: string
  suffix: string
  include_deleted: boolean
}

const INITIAL_QUERY: ListQuery = {
  page: 1,
  size: 20,
  keyword: '',
  config_id: '',
  storage: '',
  suffix: '',
  include_deleted: false,
}

const STORAGE_OPTIONS = [
  { label: '本地磁盘', value: '10' },
  { label: 'S3 对象存储', value: '20' },
]

function storageLabel(value: number | null): string {
  return value === 10 ? '本地磁盘' : value === 20 ? 'S3 对象存储' : '—'
}

/** 文件列表（对齐旧版 file/list）：文件筛选、上传、下载与删除。 */
export function FileListPage() {
  const { api, auth, notify, confirm } = useDovetail()
  const canUpload = auth.hasPermission('file:upload')
  const canDownload = auth.hasPermission('file:download')
  const canDelete = auth.hasPermission('file:delete')
  const canConfigView = auth.hasPermission('file:config:view')
  const canRowAction = canDownload || canDelete
  const isTenantAdmin = auth.userInfo?.data_scope === 'tenant' || auth.userInfo?.dataScope === 'tenant'
  const me = auth.userInfo?.sub

  const canDeleteRow = (row: FileItem) => canDelete && (isTenantAdmin || row.uploader_id === me)

  const [query, setQuery] = useState<ListQuery>(INITIAL_QUERY)
  const [dateRange, setDateRange] = useState<[string, string] | null>(null)
  const [rows, setRows] = useState<FileItem[]>([])
  const [configs, setConfigs] = useState<FileConfigItem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])
  const [selectedRows, setSelectedRows] = useState<FileItem[]>([])

  const [uploadOpen, setUploadOpen] = useState(false)
  const [uploadSaving, setUploadSaving] = useState(false)
  const [uploadFiles, setUploadFiles] = useState<File[]>([])
  const [uploadDirectory, setUploadDirectory] = useState('')
  const [dragging, setDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const fetchList = useCallback(
    async (q: ListQuery, range: [string, string] | null) => {
      setLoading(true)
      try {
        const data = await api.get<FilePage>('api/v1/files', {
          page: q.page,
          size: q.size,
          keyword: q.keyword || undefined,
          config_id: q.config_id || undefined,
          storage: q.storage ? Number(q.storage) : undefined,
          suffix: q.suffix || undefined,
          date_from: range?.[0] || undefined,
          date_to: range?.[1] || undefined,
          include_deleted: q.include_deleted,
        })
        setRows(data.items ?? [])
        setTotal(data.total ?? 0)
      } catch (err) {
        notify(errorMessage(err), 'error')
      } finally {
        setLoading(false)
      }
    },
    [api, notify],
  )

  const clearSelection = () => {
    setSelectedKeys([])
    setSelectedRows([])
  }

  useEffect(() => {
    let alive = true
    if (canConfigView) {
      api
        .get<FileConfigItem[]>('api/v1/file-configs')
        .then((data) => {
          if (alive) setConfigs(Array.isArray(data) ? data : [])
        })
        .catch(() => {
          if (alive) setConfigs([])
        })
    }
    void fetchList(INITIAL_QUERY, null)
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const search = () => {
    const next = { ...query, page: 1 }
    setQuery(next)
    clearSelection()
    void fetchList(next, dateRange)
  }

  const reset = () => {
    const next = { ...INITIAL_QUERY, size: query.size }
    setQuery(next)
    setDateRange(null)
    clearSelection()
    void fetchList(next, null)
  }

  const onPageChange = (page: number, size: number) => {
    const next = { ...query, page, size }
    setQuery(next)
    clearSelection()
    void fetchList(next, dateRange)
  }

  /* ------------------------------ 上传 ------------------------------ */

  const openUpload = () => {
    setUploadFiles([])
    setUploadDirectory('')
    if (fileInputRef.current) fileInputRef.current.value = ''
    setUploadOpen(true)
  }

  const addUploadFiles = (list: FileList | null) => {
    if (!list?.length) return
    setUploadFiles((prev) => [...prev, ...Array.from(list)])
  }

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    addUploadFiles(event.dataTransfer.files)
  }

  const submitUpload = async () => {
    if (!uploadFiles.length) {
      notify('请先选择文件', 'warning')
      return
    }
    setUploadSaving(true)
    try {
      for (const file of uploadFiles) {
        await uploadFile(api, file, uploadDirectory)
      }
      notify(`已上传 ${uploadFiles.length} 个文件`, 'success')
      setUploadOpen(false)
      const next = { ...query, page: 1 }
      setQuery(next)
      clearSelection()
      await fetchList(next, dateRange)
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setUploadSaving(false)
    }
  }

  /* ------------------------------ 下载 / 删除 ------------------------------ */

  const download = async (row: FileItem) => {
    try {
      const blob = await api.getBlob(`api/v1/files/${row.id}/download`)
      downloadBlob(blob, row.name)
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  const remove = async (row: FileItem) => {
    const ok = await confirm({ title: '删除确认', message: `确认删除「${row.name}」？`, danger: true })
    if (!ok) return
    try {
      await api.delete(`api/v1/files/${row.id}`)
      notify('已删除', 'success')
      clearSelection()
      await fetchList(query, dateRange)
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  const batchRemove = async () => {
    if (!selectedRows.length) return
    const ok = await confirm({
      title: '批量删除',
      message: `确认删除已选的 ${selectedRows.length} 个文件？`,
      danger: true,
    })
    if (!ok) return
    try {
      const result = await api.post<{ deleted: number; skipped: number }>('api/v1/files/batch-delete', {
        ids: selectedRows.map((row) => row.id),
      })
      notify(`已删除 ${result.deleted} 个文件`, 'success')
      clearSelection()
      await fetchList(query, dateRange)
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  const columns = useMemo<Array<Column<FileItem>>>(() => {
    const base: Array<Column<FileItem>> = [
      {
        key: 'name',
        title: '文件名',
        width: 260,
        ellipsis: true,
        render: (row) => (
          <>
            <span className={row.deleted_at ? 'dt-file-is-deleted' : undefined}>{row.name}</span>
            {row.deleted_at && (
              <span className="dt-file-deleted-tag">
                <TagBox>已删除</TagBox>
              </span>
            )}
          </>
        ),
      },
      {
        key: 'directory',
        title: '业务目录',
        width: 160,
        ellipsis: true,
        render: (row) => <span className="dt-mono dt-file-muted">{row.directory || '—'}</span>,
      },
      {
        key: 'suffix',
        title: '类型',
        width: 110,
        render: (row) => <span className="dt-mono dt-file-muted">{row.suffix ? `.${row.suffix}` : '—'}</span>,
      },
      {
        key: 'size',
        title: '大小',
        width: 100,
        render: (row) => <span className="dt-mono">{formatSize(row.size)}</span>,
      },
      {
        key: 'config',
        title: '存储配置',
        width: 130,
        ellipsis: true,
        render: (row) => row.config_name || '—',
      },
      {
        key: 'storage',
        title: '存储器',
        width: 110,
        render: (row) => storageLabel(row.storage),
      },
      {
        key: 'uploader',
        title: '上传人',
        width: 110,
        ellipsis: true,
        render: (row) => row.uploader_name,
      },
      {
        key: 'created',
        title: '上传时间',
        width: 170,
        render: (row) => <span className="dt-mono dt-file-muted">{formatDateTime(row.created_at)}</span>,
      },
    ]
    if (canRowAction) {
      base.push({
        key: 'actions',
        title: '操作',
        width: 130,
        render: (row) => (
          <div className="dt-file-row-actions">
            {canDownload && (
              <Button variant="link" size="sm" onClick={() => void download(row)}>
                下载
              </Button>
            )}
            {canDeleteRow(row) && (
              <Button
                variant="link"
                size="sm"
                className="dt-file-link-danger"
                onClick={() => void remove(row)}
              >
                删除
              </Button>
            )}
          </div>
        ),
      })
    }
    return base
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canRowAction, canDownload, canDelete, isTenantAdmin, me])

  const dateRangeValue: [string, string] | null = dateRange

  return (
    <>
      <PagePanel
        search={
          <>
            <TextInput
              width={220}
              value={query.keyword}
              placeholder="搜索文件名 / 路径"
              onEnter={search}
              onChange={(keyword) => setQuery((prev) => ({ ...prev, keyword }))}
            />
            {canConfigView && (
              <SelectInput
                width={130}
                value={query.config_id}
                placeholder="存储配置"
                options={configs.map((item) => ({ label: item.name, value: item.id }))}
                onChange={(v) => setQuery((prev) => ({ ...prev, config_id: (v as string) || '' }))}
              />
            )}
            <SelectInput
              width={130}
              value={query.storage}
              placeholder="存储器"
              options={STORAGE_OPTIONS}
              onChange={(v) => setQuery((prev) => ({ ...prev, storage: (v as string) || '' }))}
            />
            <TextInput
              width={100}
              value={query.suffix}
              placeholder="扩展名"
              onChange={(suffix) => setQuery((prev) => ({ ...prev, suffix }))}
            />
            <span className="dt-file-date-range">
              <input
                type="date"
                className="dt-file-date-input"
                value={dateRangeValue?.[0] ?? ''}
                onChange={(e) => {
                  const start = e.target.value
                  const end = dateRangeValue?.[1] ?? ''
                  setDateRange(start || end ? [start, end] : null)
                }}
              />
              <span className="dt-file-muted">至</span>
              <input
                type="date"
                className="dt-file-date-input"
                value={dateRangeValue?.[1] ?? ''}
                onChange={(e) => {
                  const end = e.target.value
                  const start = dateRangeValue?.[0] ?? ''
                  setDateRange(start || end ? [start, end] : null)
                }}
              />
            </span>
            <label className="dt-file-check">
              <input
                type="checkbox"
                checked={query.include_deleted}
                onChange={(e) => setQuery((prev) => ({ ...prev, include_deleted: e.target.checked }))}
              />
              显示已删除
            </label>
            <Button variant="primary" onClick={search}>
              查询
            </Button>
            <Button onClick={reset}>重置</Button>
            <ToolbarSpacer />
            <TotalHint>{`TOTAL ${total}`}</TotalHint>
          </>
        }
        toolbar={
          <>
            {canUpload && (
              <Button variant="primary" onClick={openUpload}>
                上传文件
              </Button>
            )}
            {canDelete && (
              <Button variant="danger" disabled={!selectedRows.length} onClick={() => void batchRemove()}>
                {`批量删除（已选 ${selectedRows.length}）`}
              </Button>
            )}
            <Button loading={loading} onClick={() => void fetchList(query, dateRange)}>
              刷新
            </Button>
          </>
        }
        footer={
          <div className="dt-file-pagination">
            <Pager page={query.page} size={query.size} total={total} onChange={onPageChange} />
          </div>
        }
      >
        <DataTable<FileItem>
          columns={columns}
          data={rows}
          rowKey={(row) => row.id}
          loading={loading}
          selectedKeys={canDelete ? selectedKeys : undefined}
          onSelectedKeysChange={canDelete ? setSelectedKeys : undefined}
          onSelectionChange={canDelete ? (_keys, selected) => setSelectedRows(selected) : undefined}
        />
      </PagePanel>

      <ModalDialog
        open={uploadOpen}
        title="上传文件"
        width={520}
        onClose={() => setUploadOpen(false)}
        onOk={() => void submitUpload()}
        okText="上传"
        loading={uploadSaving}
      >
        <FormField label="业务目录">
          <TextInput
            width="100%"
            value={uploadDirectory}
            placeholder="选填，如 contract/2026"
            onChange={setUploadDirectory}
          />
        </FormField>
        <FormField label="文件">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            style={{ display: 'none' }}
            onChange={(e) => {
              addUploadFiles(e.target.files)
              e.target.value = ''
            }}
          />
          <div
            className={`dt-file-upload${dragging ? ' is-dragging' : ''}`}
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
          >
            将文件拖到此处，或点击选择文件
          </div>
        </FormField>
        {uploadFiles.length > 0 && (
          <div className="dt-file-pending">
            {uploadFiles.map((file, index) => (
              <div key={`${file.name}-${index}`} className="dt-file-pending-row">
                <span className="dt-file-pending-name">{file.name}</span>
                <span className="dt-mono dt-file-muted">{formatSize(file.size)}</span>
                <button
                  type="button"
                  className="dt-file-pending-remove"
                  title="移除"
                  onClick={() => setUploadFiles((prev) => prev.filter((_, i) => i !== index))}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
      </ModalDialog>
    </>
  )
}
