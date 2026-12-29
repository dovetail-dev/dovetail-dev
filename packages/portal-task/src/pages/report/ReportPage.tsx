import { useSearchParams, useDovetail } from '@dovetail-dev/core'
import {
  Button,
  DataTable,
  FormField,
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
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DateInput } from '../../components/DateInput'
import { Pager } from '../../components/Pager'
import { TotalHint } from '../../components/TotalHint'
import { downloadBlob } from '../../utils/download'
import { errorMessage } from '../../utils/format'
import type {
  GenerateReportPayload,
  InputMode,
  ModelConfigItem,
  PageData,
  ReportDetail,
  ReportItem,
  ReportQuery,
  ReportScope,
  TemplateItem,
  TemplatePreview,
} from '../../types'

const STATUS_LABEL: Record<string, string> = {
  queued: '排队中',
  running: '生成中',
  success: '已完成',
  failed: '生成失败',
}

const PERIOD_LABEL: Record<string, string> = {
  weekly: '周报',
  monthly: '月报',
  quarterly: '季报',
  yearly: '年报',
  custom: '自定义',
}

const SCOPE_LABEL: Record<string, string> = { self: '个人', dept: '部门', tenant: '全租户' }

const STATUS_OPTIONS = Object.entries(STATUS_LABEL).map(([value, label]) => ({ label, value }))
const SCOPE_OPTIONS = Object.entries(SCOPE_LABEL).map(([value, label]) => ({ label, value }))
const PERIOD_OPTIONS = Object.entries(PERIOD_LABEL).map(([value, label]) => ({ label, value }))

const SCOPE_RADIO = [
  { label: '个人', value: 'self' },
  { label: '部门', value: 'dept' },
  { label: '全租户', value: 'tenant' },
]

const INPUT_MODE_RADIO = [
  { label: '汇总摘要', value: 'summary' },
  { label: '完整明细', value: 'detail' },
  { label: '脱敏明细', value: 'masked' },
]

const PERIOD_SEG = [
  { label: '周', value: 'weekly' },
  { label: '月', value: 'monthly' },
  { label: '季', value: 'quarterly' },
  { label: '年', value: 'yearly' },
  { label: '自定义', value: 'custom' },
]

const INITIAL_QUERY: ReportQuery = { page: 1, size: 20, scope: '', status: '', period: '', keyword: '' }

function dateOnly(value: string): string {
  return value ? value.slice(0, 10) : ''
}

function fmtDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function defaultRange(): [string, string] {
  const end = new Date()
  const start = new Date(end.getTime() - 29 * 86400000)
  return [fmtDate(start), fmtDate(end)]
}

function periodText(value: string): string {
  return PERIOD_LABEL[value] || value
}

interface GenForm {
  title: string
  scope: ReportScope
  period: string
  range: [string, string]
  template: string
  model_config_id: string
  input_mode: InputMode
}

/** 报告生成（对齐旧版 report）：左侧生成配置 + 预览面板（模板结构/生成正文）+ 历史报告列表与轮询。 */
export function ReportPage() {
  const { api, auth, notify, confirm } = useDovetail()
  const [searchParams] = useSearchParams()
  const reportIdParam = searchParams.get('reportId') || ''

  const canGenerate = auth.hasPermission('report:generate')
  const canDelete = auth.hasPermission('report:delete')
  const canRegenerate = auth.hasPermission('report:regenerate')
  const canDownload = auth.hasPermission('report:download')
  const admin = auth.hasPermission('system:model-config:view')
  const canRowAction = canDelete || canRegenerate || canDownload

  /* ------------------------------ 列表与查询 ------------------------------ */

  const [query, setQuery] = useState<ReportQuery>(INITIAL_QUERY)
  const [loading, setLoading] = useState(false)
  const [rows, setRows] = useState<ReportItem[]>([])
  const [total, setTotal] = useState(0)
  const [templates, setTemplates] = useState<TemplateItem[]>([])
  const [models, setModels] = useState<ModelConfigItem[]>([])

  const fetchReports = useCallback(
    async (q: ReportQuery, background = false) => {
      if (!background) setLoading(true)
      try {
        const data = await api.get<PageData<ReportItem>>('api/v1/reports', {
          page: q.page,
          size: q.size,
          scope: q.scope || undefined,
          status: q.status || undefined,
          period: q.period || undefined,
          keyword: q.keyword || undefined,
        })
        setRows(data.items)
        setTotal(data.total)
      } catch (err) {
        if (!background) notify(errorMessage(err), 'error')
      } finally {
        if (!background) setLoading(false)
      }
    },
    [api, notify],
  )

  const search = () => {
    const next = { ...query, page: 1 }
    setQuery(next)
    void fetchReports(next)
  }

  const reset = () => {
    const next: ReportQuery = { ...query, scope: '', status: '', period: '', keyword: '', page: 1 }
    setQuery(next)
    void fetchReports(next)
  }

  const onPageChange = (page: number, size: number) => {
    const next = { ...query, page, size }
    setQuery(next)
    void fetchReports(next)
  }

  /* ------------------------------ 预览 ------------------------------ */

  const [previewMode, setPreviewMode] = useState<'template' | 'report'>('template')
  const [selectedId, setSelectedId] = useState('')
  const [currentReport, setCurrentReport] = useState<ReportDetail | null>(null)
  const [templatePreview, setTemplatePreview] = useState<TemplatePreview | null>(null)
  const [reportLoading, setReportLoading] = useState(false)
  const [templateLoading, setTemplateLoading] = useState(false)
  const [pendingId, setPendingId] = useState('')
  const frameRef = useRef<HTMLIFrameElement>(null)

  const loadReport = useCallback(
    async (id: string, background = false) => {
      if (!background) setReportLoading(true)
      try {
        const data = await api.get<ReportDetail>(`api/v1/reports/${id}`)
        setCurrentReport(data)
      } catch (err) {
        if (!background) notify(errorMessage(err), 'error')
      } finally {
        if (!background) setReportLoading(false)
      }
    },
    [api, notify],
  )

  const selectReportRow = async (row: ReportItem) => {
    setSelectedId(row.id)
    setPreviewMode('report')
    await loadReport(row.id)
  }

  const openReport = async (id: string) => {
    setSelectedId(id)
    setPreviewMode('report')
    await loadReport(id)
  }

  const loadTemplatePreview = async (templateId: string) => {
    if (!templateId) {
      setTemplatePreview(null)
      return
    }
    setTemplateLoading(true)
    try {
      const data = await api.get<TemplatePreview>(`api/v1/report-templates/${templateId}/preview`)
      setTemplatePreview(data)
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setTemplateLoading(false)
    }
  }

  const switchMode = (mode: 'template' | 'report') => {
    setPreviewMode(mode)
    if (mode === 'template') void loadTemplatePreview(form.template)
    else if (selectedId) void loadReport(selectedId)
  }

  /* ------------------------------ 轮询 ------------------------------ */

  const queryRef = useRef(query)
  queryRef.current = query
  const selectedIdRef = useRef(selectedId)
  selectedIdRef.current = selectedId
  const pendingIdRef = useRef(pendingId)
  pendingIdRef.current = pendingId

  const poll = useCallback(async () => {
    try {
      const data = await api.get<PageData<ReportItem>>('api/v1/reports', {
        ...queryRef.current,
        scope: queryRef.current.scope || undefined,
        status: queryRef.current.status || undefined,
        period: queryRef.current.period || undefined,
        keyword: queryRef.current.keyword || undefined,
      })
      setRows(data.items)
      setTotal(data.total)
      const selected = selectedIdRef.current
      if (selected) {
        try {
          const detail = await api.get<ReportDetail>(`api/v1/reports/${selected}`)
          setCurrentReport(detail)
        } catch {
          // 选中报告可能已被删除，静默忽略
        }
      }
      const pending = pendingIdRef.current
      if (pending) {
        const row = data.items.find((item) => item.id === pending)
        if (row && row.status === 'success') {
          setPendingId('')
          setSelectedId(row.id)
          setPreviewMode('report')
          try {
            const detail = await api.get<ReportDetail>(`api/v1/reports/${row.id}`)
            setCurrentReport(detail)
          } catch {
            // 列表轮询已到成功态，详情稍后重试
          }
        } else if (row && row.status === 'failed') {
          setPendingId('')
        }
      }
    } catch {
      // 后台轮询失败静默，下一轮再试
    }
  }, [api])

  const busyReport = Boolean(
    previewMode === 'report' &&
    currentReport &&
    (currentReport.status === 'queued' || currentReport.status === 'running'),
  )
  const pollBusy =
    rows.some((row) => row.status === 'queued' || row.status === 'running') ||
    (currentReport ? ['queued', 'running'].includes(currentReport.status) : false) ||
    Boolean(pendingId)

  useEffect(() => {
    if (!pollBusy) return
    const timer = window.setTimeout(() => {
      void poll()
    }, 4000)
    return () => window.clearTimeout(timer)
  }, [pollBusy, rows, currentReport, pendingId, poll])

  /* ------------------------------ 生成表单 ------------------------------ */

  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState<GenForm>({
    title: '',
    scope: 'self',
    period: 'weekly',
    range: defaultRange(),
    template: '',
    model_config_id: '',
    input_mode: 'summary',
  })

  const patchForm = (patch: Partial<GenForm>) => setForm((prev) => ({ ...prev, ...patch }))

  const currentTemplate = useMemo(
    () => templates.find((item) => item.id === form.template),
    [templates, form.template],
  )

  const templateOptions = useMemo(() => {
    const ordered = [
      ...templates.filter((item) => item.preset),
      ...templates.filter((item) => !item.preset && item.scope === 'tenant'),
      ...templates.filter((item) => !item.preset && item.scope === 'personal'),
    ]
    return ordered.map((item) => ({
      value: item.id,
      label: item.preset
        ? item.name
        : item.scope === 'tenant'
          ? `${item.name}（租户）`
          : `${item.name}（个人）`,
    }))
  }, [templates])

  const previewHtml =
    previewMode === 'template' ? templatePreview?.html || '' : currentReport?.preview_html || ''
  const previewTitle =
    previewMode === 'template' ? currentTemplate?.name || '模板结构' : currentReport?.title || '报告预览'
  const previewStatus = previewMode === 'report' ? currentReport?.status || '' : ''

  const choosePeriod = (period: string) => {
    const end = new Date()
    const start = new Date(end)
    if (period === 'weekly') {
      const weekday = (end.getDay() + 6) % 7
      start.setDate(end.getDate() - weekday)
    } else if (period === 'monthly') {
      start.setDate(1)
    } else if (period === 'quarterly') {
      start.setMonth(Math.floor(end.getMonth() / 3) * 3, 1)
    } else if (period === 'yearly') {
      start.setMonth(0, 1)
    } else {
      start.setDate(end.getDate() - 29)
    }
    setForm((prev) => ({ ...prev, period, range: [fmtDate(start), fmtDate(end)] }))
  }

  const submit = async () => {
    if (!form.range || !form.range[0] || !form.range[1]) {
      notify('请选择统计区间', 'warning')
      return
    }
    if (!form.template) {
      notify('请选择报告模板', 'warning')
      return
    }
    if (!form.model_config_id) {
      notify('请先在系统设置中配置模型', 'warning')
      return
    }
    setSaving(true)
    try {
      const template = templates.find((item) => item.id === form.template)
      const payload: GenerateReportPayload = {
        title: form.title.trim() || undefined,
        scope: form.scope,
        period: form.period,
        date_from: form.range[0],
        date_to: form.range[1],
        model_config_id: form.model_config_id,
        input_mode: form.input_mode,
      }
      if (template?.preset) payload.template_key = template.id
      else payload.template_id = form.template
      const created = await api.post<{ id: string; status: string }>('api/v1/reports', payload)
      setPendingId(created.id)
      const next = { ...query, page: 1 }
      setQuery(next)
      notify('已提交生成任务，完成后自动载入预览', 'success')
      await fetchReports(next)
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  /* ------------------------------ 下载 / 删除 / 重新生成 ------------------------------ */

  const download = async (format?: string, id?: string, title?: string) => {
    const targetId = id || selectedId
    if (!targetId) return
    const fmt = format || currentReport?.format || 'md'
    const name = title || currentReport?.title || 'report'
    try {
      const blob = await api.getBlob(`api/v1/reports/${targetId}/download`, { format: fmt })
      downloadBlob(blob, `${name}.${fmt}`)
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  const remove = async (row: ReportItem) => {
    const ok = await confirm({ title: '删除确认', message: `确认删除「${row.title}」？`, danger: true })
    if (!ok) return
    try {
      await api.delete(`api/v1/reports/${row.id}`)
      notify('已删除', 'success')
      if (selectedId === row.id) {
        setSelectedId('')
        setCurrentReport(null)
      }
      await fetchReports(query)
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  const regenerate = async (row: ReportItem) => {
    try {
      await api.post(`api/v1/reports/${row.id}/regenerate`)
      notify('已加入生成队列', 'success')
      if (selectedId === row.id) await loadReport(row.id)
      await fetchReports(query)
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  const printPreview = () => {
    frameRef.current?.contentWindow?.focus()
    frameRef.current?.contentWindow?.print()
  }

  /* ------------------------------ 初始化与路由联动 ------------------------------ */

  useEffect(() => {
    let alive = true
    void (async () => {
      const [templateRows, modelRows] = await Promise.all([
        api.get<TemplateItem[]>('api/v1/report-templates').catch(() => [] as TemplateItem[]),
        api.get<ModelConfigItem[]>('api/v1/model-configs/available').catch(() => [] as ModelConfigItem[]),
      ])
      if (!alive) return
      const tList = Array.isArray(templateRows) ? templateRows : []
      const mList = Array.isArray(modelRows) ? modelRows : []
      setTemplates(tList)
      setModels(mList)
      setForm((prev) => ({
        ...prev,
        template: tList.find((item) => item.preset)?.id || tList[0]?.id || '',
        model_config_id: mList.find((item) => item.is_default)?.id || mList[0]?.id || '',
      }))
    })()
    void fetchReports(INITIAL_QUERY)
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (previewMode === 'template') void loadTemplatePreview(form.template)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.template])

  useEffect(() => {
    if (reportIdParam) void openReport(reportIdParam)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportIdParam])

  /* ------------------------------ 历史表格列 ------------------------------ */

  const historyColumns: Array<Column<ReportItem>> = [
    {
      key: 'title',
      title: '报告标题',
      width: 240,
      ellipsis: true,
      render: (row) => (
        <Button
          variant="link"
          size="sm"
          className="dt-task-title-link"
          onClick={(e) => {
            e.stopPropagation()
            void selectReportRow(row)
          }}
        >
          {row.title}
        </Button>
      ),
    },
    {
      key: 'scope',
      title: '范围',
      width: 84,
      render: (row) => <TagBox color="blue">{row.scope_name}</TagBox>,
    },
    {
      key: 'range',
      title: '统计区间',
      width: 184,
      ellipsis: true,
      render: (row) => (
        <span className="dt-mono">
          {dateOnly(row.date_from)} ~ {dateOnly(row.date_to)}
        </span>
      ),
    },
    {
      key: 'template',
      title: '模板 / 模型',
      width: 180,
      ellipsis: true,
      render: (row) => `${row.template_name} · ${row.model_name}`,
    },
    {
      key: 'task_count',
      title: '任务数',
      width: 78,
      align: 'right',
      render: (row) => <span className="dt-mono">{row.task_count}</span>,
    },
    {
      key: 'status',
      title: '状态',
      width: 94,
      render: (row) => (
        <span className={`dt-task-rp-status dt-task-rp-${row.status}`}>
          {STATUS_LABEL[row.status] || row.status}
        </span>
      ),
    },
    {
      key: 'created',
      title: '生成时间',
      width: 180,
      render: (row) => <span className="dt-mono">{formatDateTime(row.created_at)}</span>,
    },
  ]

  if (canRowAction) {
    historyColumns.push({
      key: 'actions',
      title: '操作',
      width: 200,
      render: (row) => (
        <div className="dt-task-row-actions">
          {canDownload && row.status === 'success' && (
            <Button
              variant="link"
              size="sm"
              onClick={(e) => {
                e.stopPropagation()
                void download(row.format, row.id, row.title)
              }}
            >
              下载
            </Button>
          )}
          {canRegenerate && (
            <Button
              variant="link"
              size="sm"
              onClick={(e) => {
                e.stopPropagation()
                void regenerate(row)
              }}
            >
              重新生成
            </Button>
          )}
          {canDelete && (row.creator_id === auth.userInfo?.sub || admin) && (
            <Button
              variant="link"
              size="sm"
              className="dt-task-link-danger"
              onClick={(e) => {
                e.stopPropagation()
                void remove(row)
              }}
            >
              删除
            </Button>
          )}
        </div>
      ),
    })
  }

  const pvLoading = previewMode === 'template' ? templateLoading : reportLoading

  return (
    <PagePanel
      asideWidth={300}
      aside={
        <div className="dt-task-gen-panel">
          <div className="dt-task-gen-head">生成配置</div>
          <FormField label="报告标题">
            <TextInput
              width="100%"
              value={form.title}
              placeholder="留空自动生成"
              onChange={(title) => patchForm({ title })}
            />
          </FormField>
          <FormField label="统计范围">
            <RadioInput
              value={form.scope}
              options={SCOPE_RADIO}
              onChange={(value) => patchForm({ scope: value as ReportScope })}
            />
          </FormField>
          <FormField label="周期">
            <div className="dt-task-seg dt-task-period-seg">
              {PERIOD_SEG.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  className={form.period === item.value ? 'on' : ''}
                  onClick={() => choosePeriod(item.value)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </FormField>
          <FormField label="统计区间">
            <div className="dt-task-range-grid">
              <DateInput
                width="100%"
                value={form.range[0]}
                onChange={(value) => patchForm({ range: [value, form.range[1]] })}
              />
              <span className="dt-task-muted">~</span>
              <DateInput
                width="100%"
                value={form.range[1]}
                onChange={(value) => patchForm({ range: [form.range[0], value] })}
              />
            </div>
          </FormField>
          <FormField label="报告模板">
            <SelectInput
              width="100%"
              value={form.template}
              placeholder="选择模板"
              options={templateOptions}
              allowClear={false}
              onChange={(value) => patchForm({ template: (value as string) || '' })}
            />
          </FormField>
          <FormField label="模型">
            <SelectInput
              width="100%"
              value={form.model_config_id}
              placeholder="选择可用模型"
              options={models.map((item) => ({ label: `${item.name} · ${item.model_name}`, value: item.id }))}
              allowClear={false}
              onChange={(value) => patchForm({ model_config_id: (value as string) || '' })}
            />
          </FormField>
          <FormField label="输入粒度">
            <RadioInput
              value={form.input_mode}
              options={INPUT_MODE_RADIO}
              onChange={(value) => patchForm({ input_mode: value as InputMode })}
            />
          </FormField>
          {canGenerate && (
            <Button variant="primary" block loading={saving} onClick={() => void submit()}>
              生成报告
            </Button>
          )}
          <p className="dt-task-gen-hint">提交后异步生成，完成后自动载入预览</p>
        </div>
      }
    >
      <div className="dt-task-work-main">
        <section className="dt-task-preview-pane">
          <div className="dt-task-pv-toolbar">
            <div className="dt-task-pv-filters">
              <div className="dt-task-seg">
                <button
                  type="button"
                  className={previewMode === 'template' ? 'on' : ''}
                  onClick={() => switchMode('template')}
                >
                  模板结构
                </button>
                <button
                  type="button"
                  className={previewMode === 'report' ? 'on' : ''}
                  onClick={() => switchMode('report')}
                >
                  生成正文
                </button>
              </div>
              <span className="dt-task-pv-title">{previewTitle}</span>
              {previewStatus && (
                <span className={`dt-task-rp-status dt-task-rp-${previewStatus}`}>
                  {STATUS_LABEL[previewStatus] || previewStatus}
                </span>
              )}
            </div>
            <div className="dt-task-pv-actions">
              {previewMode === 'report' && currentReport && currentReport.status === 'success' && (
                <>
                  {canDownload && <Button onClick={() => void download('md')}>下载 Markdown</Button>}
                  {canDownload && currentReport.template_scope !== 'preset' && (
                    <Button onClick={() => void download(currentReport.format)}>
                      下载
                      {currentReport.format === 'docx'
                        ? ' Word'
                        : currentReport.format === 'html'
                          ? ' HTML'
                          : '原文'}
                    </Button>
                  )}
                </>
              )}
              {previewHtml && <Button onClick={printPreview}>打印 / 另存 PDF</Button>}
            </div>
          </div>

          <div className="dt-task-pv-body">
            {pvLoading && (
              <div className="dt-task-pv-loading">
                <Spinner />
              </div>
            )}
            {previewMode === 'template' && templatePreview && (
              <div className="dt-task-pv-meta">
                <span>
                  格式：<b className="dt-task-upper">{templatePreview.format}</b>
                </span>
                <span>
                  变量：
                  <b>{templatePreview.variables.length ? templatePreview.variables.join('、') : '无'}</b>
                </span>
              </div>
            )}
            {previewMode === 'report' && currentReport && (
              <div className="dt-task-pv-meta">
                <span>
                  范围：<b>{currentReport.scope_name}</b>
                </span>
                <span>
                  周期：<b>{periodText(currentReport.period)}</b>
                </span>
                <span className="dt-mono">
                  区间：
                  <b>
                    {dateOnly(currentReport.date_from)} ~ {dateOnly(currentReport.date_to)}
                  </b>
                </span>
                <span>
                  模板：<b>{currentReport.template_name}</b>
                </span>
                <span>
                  模型：<b>{currentReport.model_name}</b>
                </span>
                <span className="dt-mono">
                  任务数：<b>{currentReport.task_count}</b>
                </span>
              </div>
            )}
            {previewMode === 'report' && currentReport?.status === 'failed' ? (
              <div className="dt-task-error-line">{currentReport.error_message}</div>
            ) : busyReport ? (
              <div className="dt-task-pv-busy">报告正在生成，页面会自动刷新…</div>
            ) : null}
            {previewHtml ? (
              <iframe
                ref={frameRef}
                srcDoc={previewHtml}
                sandbox="allow-same-origin"
                title="报告预览"
                className="dt-task-pv-frame"
              />
            ) : !busyReport && currentReport?.status !== 'failed' ? (
              <div className="dt-task-empty">
                {previewMode === 'template' ? '请先在左侧选择报告模板' : '点击历史报告或生成新报告以查看预览'}
              </div>
            ) : null}
          </div>
        </section>

        <section className="dt-task-history-pane">
          <div className="dt-task-history-inner">
            <div className="dt-task-history-search">
              <SelectInput
                width={112}
                value={query.scope || ''}
                placeholder="统计范围"
                options={SCOPE_OPTIONS}
                onChange={(v) =>
                  setQuery((prev) => ({ ...prev, scope: ((v as string) || '') as ReportQuery['scope'] }))
                }
              />
              <SelectInput
                width={112}
                value={query.status || ''}
                placeholder="状态"
                options={STATUS_OPTIONS}
                onChange={(v) =>
                  setQuery((prev) => ({ ...prev, status: ((v as string) || '') as ReportQuery['status'] }))
                }
              />
              <SelectInput
                width={112}
                value={query.period || ''}
                placeholder="周期"
                options={PERIOD_OPTIONS}
                onChange={(v) => setQuery((prev) => ({ ...prev, period: (v as string) || '' }))}
              />
              <TextInput
                width={180}
                value={query.keyword || ''}
                placeholder="搜索标题"
                onEnter={search}
                onChange={(keyword) => setQuery((prev) => ({ ...prev, keyword }))}
              />
              <Button onClick={search}>查询</Button>
              <Button onClick={reset}>重置</Button>
              <ToolbarSpacer />
              <TotalHint>{`TOTAL ${total}`}</TotalHint>
            </div>
            <DataTable<ReportItem>
              columns={historyColumns}
              data={rows}
              rowKey={(row) => row.id}
              loading={loading}
              onRowClick={(row) => void selectReportRow(row)}
              rowClassName={(row) => (row.id === selectedId ? 'dt-task-report-selected' : undefined)}
            />
            <div className="dt-task-history-footer">
              <Pager page={query.page} size={query.size} total={total} onChange={onPageChange} />
            </div>
          </div>
        </section>
      </div>
    </PagePanel>
  )
}
