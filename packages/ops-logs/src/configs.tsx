import { TagBox } from '@dovetail-dev/ui'

export interface PageData<T> {
  items: T[]
  total: number
  page: number
  size: number
}

export interface OpsLog {
  id: string
  user_id: string | null
  user_name: string | null
  action: string
  module: string | null
  target: string | null
  detail: string | null
  ip: string | null
  created_at: string
}

export interface OpsLogChange {
  target: string
  before: unknown
  after: unknown
}

export interface OpsLogDetailInfo {
  method?: string
  path?: string
  status?: string
  status_code?: number
  duration_ms?: number
  changes?: OpsLogChange[]
  raw?: string
}

export interface OpsLogDetail extends Omit<OpsLog, 'detail'> {
  detail: OpsLogDetailInfo | null
}

export interface OpsAccessLog {
  id: string
  user_id: string | null
  username: string | null
  method: string | null
  path: string | null
  summary: string | null
  status_code: number | null
  duration_ms: number | null
  ip: string | null
  user_agent: string | null
  created_at: string
}

export interface OpsErrorLog {
  id: string
  user_id: string | null
  username: string | null
  level: string
  error_type: string | null
  message: string | null
  method: string | null
  path: string | null
  status_code: number | null
  ip: string | null
  user_agent: string | null
  created_at: string
}

export interface OpsErrorLogDetail extends OpsErrorLog {
  stack_trace: string | null
}

export type TagTone = 'success' | 'info' | 'warning' | 'danger' | 'primary'

const TONE_COLOR: Record<TagTone, string | undefined> = {
  success: 'green',
  info: 'blue',
  warning: 'orange',
  danger: 'red',
  primary: 'blue',
}

export function ToneTag({ tone, children }: { tone: TagTone; children: string | number }) {
  return <TagBox color={TONE_COLOR[tone]}>{children}</TagBox>
}

export function statusTone(code: number | null | undefined): TagTone {
  if (code === null || code === undefined) return 'info'
  if (code < 300) return 'success'
  if (code < 400) return 'info'
  if (code < 500) return 'warning'
  return 'danger'
}

export function methodTone(method: string | null | undefined): TagTone {
  switch (method) {
    case 'GET':
      return 'primary'
    case 'POST':
      return 'success'
    case 'PUT':
    case 'PATCH':
      return 'warning'
    case 'DELETE':
      return 'danger'
    default:
      return 'info'
  }
}

export function levelTone(level: string | null | undefined): TagTone {
  if (level === 'ERROR') return 'danger'
  if (level === 'WARN') return 'warning'
  return 'info'
}

export const STATUS_OPTIONS = [
  { label: '2xx 成功', value: '2xx' },
  { label: '4xx 客户端错误', value: '4xx' },
  { label: '5xx 服务端错误', value: '5xx' },
]

export const METHOD_OPTIONS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => ({ label: m, value: m }))
