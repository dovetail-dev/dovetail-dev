import type { ApiClient } from '@dovetail-dev/core'
import type { Column } from '@dovetail-dev/ui'

export type LogRow = Record<string, string | number | boolean | null>

export interface PagedLogs {
  items: LogRow[]
  total: number
  page: number
  size: number
}

/** 一类日志页的完整装配配置：数据源 + 列定义，由各端 manifest 按权限码挂载。 */
export interface LogViewConfig {
  id: string
  title: string
  fetchPage: (api: ApiClient, page: number, pageSize: number) => Promise<PagedLogs>
  columns: Array<Column<LogRow>>
}

export const PAGE_SIZE = 20

function fmtTime(v: unknown): string {
  if (typeof v !== 'string' || !v) return '—'
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? v : d.toLocaleString('zh-CN', { hour12: false })
}

function statusCell(code: unknown, ok: boolean) {
  return (
    <span className={ok ? 'dt-log-ok' : 'dt-log-err'}>
      {String(code ?? '—')}
    </span>
  )
}

// ---------- 操作日志（两端字段有差异，各自配列） ----------

const portalOperationColumns: Array<Column<LogRow>> = [
  { key: 'created_at', title: '时间', width: 160, render: (r) => fmtTime(r.created_at) },
  { key: 'module', title: '模块', width: 110 },
  { key: 'action', title: '操作', width: 140 },
  { key: 'actor_name', title: '操作人', width: 110 },
  {
    key: 'path',
    title: '请求',
    render: (r) => (
      <span className="dt-log-mono">{String(r.method ?? '')} {String(r.path ?? '')}</span>
    ),
  },
  {
    key: 'status',
    title: '状态',
    width: 90,
    render: (r) => statusCell(r.status_code, r.status === 'success'),
  },
  { key: 'ip', title: 'IP', width: 120 },
  { key: 'duration_ms', title: '耗时', width: 80, render: (r) => `${r.duration_ms ?? '—'} ms` },
]

const opsOperationColumns: Array<Column<LogRow>> = [
  { key: 'created_at', title: '时间', width: 160, render: (r) => fmtTime(r.created_at) },
  { key: 'module', title: '模块', width: 110 },
  { key: 'action', title: '操作', width: 140 },
  { key: 'user_name', title: '操作人', width: 120 },
  { key: 'target', title: '对象', width: 140 },
  { key: 'detail', title: '详情' },
  { key: 'ip', title: 'IP', width: 120 },
]

// ---------- 访问日志（两端结构一致，共用列） ----------

const accessColumns: Array<Column<LogRow>> = [
  { key: 'created_at', title: '时间', width: 160, render: (r) => fmtTime(r.created_at) },
  { key: 'username', title: '用户', width: 120 },
  {
    key: 'path',
    title: '请求',
    render: (r) => (
      <span className="dt-log-mono">{String(r.method ?? '')} {String(r.path ?? '')}</span>
    ),
  },
  { key: 'summary', title: '说明' },
  {
    key: 'status_code',
    title: '状态码',
    width: 90,
    render: (r) => statusCell(r.status_code, Number(r.status_code ?? 0) < 400),
  },
  { key: 'ip', title: 'IP', width: 120 },
  { key: 'duration_ms', title: '耗时', width: 80, render: (r) => `${r.duration_ms ?? '—'} ms` },
]

// ---------- 错误日志（仅 ops 暴露） ----------

const opsErrorColumns: Array<Column<LogRow>> = [
  { key: 'created_at', title: '时间', width: 160, render: (r) => fmtTime(r.created_at) },
  { key: 'level', title: '级别', width: 80 },
  { key: 'error_type', title: '类型', width: 160 },
  { key: 'message', title: '消息' },
  {
    key: 'path',
    title: '请求',
    width: 220,
    render: (r) => (
      <span className="dt-log-mono">{String(r.method ?? '')} {String(r.path ?? '')}</span>
    ),
  },
  {
    key: 'status_code',
    title: '状态码',
    width: 90,
    render: (r) => statusCell(r.status_code, Number(r.status_code ?? 0) < 400),
  },
  { key: 'username', title: '用户', width: 120 },
]

export const portalOperationLogs: LogViewConfig = {
  id: 'portal-operation-logs',
  title: '操作日志',
  fetchPage: (api, page, pageSize) =>
    api.get<PagedLogs>('api/v1/logs/operations', { page, page_size: pageSize }),
  columns: portalOperationColumns,
}

export const portalAccessLogs: LogViewConfig = {
  id: 'portal-access-logs',
  title: '访问日志',
  fetchPage: (api, page, pageSize) =>
    api.get<PagedLogs>('api/v1/logs/access', { page, page_size: pageSize }),
  columns: accessColumns,
}

export const opsOperationLogs: LogViewConfig = {
  id: 'ops-operation-logs',
  title: '操作日志',
  fetchPage: (api, page, pageSize) =>
    api.get<PagedLogs>('api/v1/logs', { page, page_size: pageSize }),
  columns: opsOperationColumns,
}

export const opsAccessLogs: LogViewConfig = {
  id: 'ops-access-logs',
  title: '访问日志',
  fetchPage: (api, page, pageSize) =>
    api.get<PagedLogs>('api/v1/access-logs', { page, page_size: pageSize }),
  columns: accessColumns,
}

export const opsErrorLogs: LogViewConfig = {
  id: 'ops-error-logs',
  title: '错误日志',
  fetchPage: (api, page, pageSize) =>
    api.get<PagedLogs>('api/v1/error-logs', { page, page_size: pageSize }),
  columns: opsErrorColumns,
}
