export interface PageData<T> {
  items: T[]
  total: number
  page?: number
  size?: number
}

/* ------------------------------ 任务 ------------------------------ */

export type TaskStatus = 'unassigned' | 'pending' | 'in_progress' | 'completed' | 'rejected'
export type TaskPriority = 'high' | 'medium' | 'low'

export interface TaskAssignee {
  id: string
  name?: string | null
}

export interface TaskItem {
  id: string
  tenant_id: string
  dept_id: string
  dept_name?: string | null
  team_id?: string | null
  team_name?: string | null
  assigner_id: string
  assignee_id: string
  assignee_ids: string[]
  assignees: TaskAssignee[]
  parent_task_id: string | null
  parent_title: string | null
  subtask_done: number
  subtask_total: number
  title: string
  description: string
  status: TaskStatus
  progress: number
  priority: TaskPriority
  tags: string[]
  due_at: string | null
  accepted_at: string | null
  completed_at: string | null
  rejected_at: string | null
  reject_reason: string | null
  report_cycle_days: number | null
  last_progress_at: string | null
  archived_at: string | null
  deleted_at: string | null
  created_at: string
  assigner_name?: string
  assignee_name?: string
  overdue: boolean
}

export interface TaskLog {
  id: string
  kind: 'comment' | 'report' | 'progress' | 'status' | 'subtask' | 'due_date' | 'edit'
  content: string | null
  progress: number | null
  extra: Record<string, unknown> | null
  author_id: string
  author_name?: string
  created_at: string
}

export interface TaskAttachment {
  id: string
  task_id: string
  progress_log_id: string | null
  file_name: string
  size: number
  mime: string
  file_id: string | null
  created_at: string
}

export type TaskTypeFilter = 'all' | 'standalone' | 'parent' | 'subtask'

export interface TaskDetail extends TaskItem {
  logs: TaskLog[]
  attachments: TaskAttachment[]
  task_files: TaskAttachment[]
  subtasks: TaskItem[]
}

export interface TaskQuery {
  page: number
  size: number
  view?: 'mine' | 'assigned' | 'created' | 'team'
  task_type?: TaskTypeFilter | ''
  status?: TaskStatus | ''
  priority?: TaskPriority | ''
  tag?: string
  keyword?: string
  overdue?: boolean
  assignee_id?: string
  due_from?: string
  due_to?: string
  archived?: boolean
  team_id?: string
}

export interface TaskCreatePayload {
  title: string
  description?: string
  assignee_ids?: string[]
  parent_task_id?: string
  priority?: TaskPriority
  tags?: string[]
  due_at?: string
  report_cycle_days?: number
  team_id?: string
}

export interface TaskUpdatePayload {
  title?: string
  description?: string
  assignee_ids?: string[]
  priority?: TaskPriority
  tags?: string[]
  team_id?: string
}

export interface ProgressPayload {
  type?: 'comment' | 'report' | 'progress'
  content?: string
  progress?: number
  report_cycle_days?: number
  attachments?: Array<{ file_id: string }>
}

export interface MemberOption {
  id: string
  name: string
  username: string
  dept_id: string | null
  source?: 'dept' | 'team'
  dept_name?: string | null
}

export interface MineMetrics {
  pending: number
  in_progress: number
  created_in_progress: number
  overdue: number
}

export interface TeamLoadRow {
  user_id: string
  user_name: string
  total: number
  completed: number
  overdue: number
}

export interface TrendRow {
  bucket: string
  created: number
  completed: number
  overdue: number
}

export interface RiskItem {
  id: string
  title: string
  status: TaskStatus
  category: 'unassigned' | 'overdue' | 'rejected' | 'stale'
  due_at: string | null
  assigner_id: string
  assigner_name: string | null
  parent_task_id: string | null
}

export interface DashboardData {
  mine: MineMetrics
  team_load: TeamLoadRow[]
  trend: TrendRow[]
  risks: { items: RiskItem[]; tasks: TaskItem[] }
  trend_unit: 'week' | 'month'
}

/* ------------------------------ 消息 ------------------------------ */

export type NotificationKind =
  | 'assigned'
  | 'accepted'
  | 'rejected'
  | 'commented'
  | 'report'
  | 'completed'
  | 'due_soon'
  | 'overdue'
  | 'due_date_changed'
  | 'task_updated'
  | 'task_deleted'
  | 'archived'
  | 'report_generated'
  | 'report_failed'

export interface NotificationItem {
  id: string
  kind: NotificationKind
  title: string
  payload: { task_id?: string; report_id?: string } | null
  read: boolean
  created_at: string
}

export interface NotificationQuery {
  page: number
  size: number
  kind?: NotificationKind | ''
  unread?: boolean
}

/* ------------------------------ 报告 ------------------------------ */

export interface ModelConfigItem {
  id: string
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
  backup_model_id: string | null
  sort: number
  created_at: string
}

export interface TemplateItem {
  id: string
  scope: 'preset' | 'tenant' | 'personal'
  owner_id: string | null
  name: string
  format: 'md' | 'docx' | 'html'
  file_id: string | null
  file_name: string | null
  content: string
  variables: string[]
  preset: boolean
  created_at: string | null
}

export interface TemplatePreview {
  id: string
  name: string
  format: string
  html: string
  variables: string[]
}

export interface TemplatePayload {
  name?: string
  scope?: 'tenant' | 'personal'
  format?: 'md' | 'docx' | 'html'
  file_id?: string
  file_name?: string
  content?: string
}

export type ReportScope = 'self' | 'dept' | 'tenant'
export type ReportStatus = 'queued' | 'running' | 'success' | 'failed'
export type InputMode = 'summary' | 'detail' | 'masked'

export interface ReportItem {
  id: string
  title: string
  scope: ReportScope
  scope_name: string
  period: string
  date_from: string
  date_to: string
  template_name: string
  template_scope: string
  format: 'md' | 'docx' | 'html'
  model_name: string
  input_mode: InputMode
  status: ReportStatus
  error_message: string | null
  task_count: number
  tokens_used: number
  creator_id: string
  created_at: string
  updated_at: string
}

export interface ReportDetail extends ReportItem {
  values: Record<string, string>
  preview_html: string
  deps: {
    templates: TemplateItem[]
    models: ModelConfigItem[]
  }
}

export interface GenerateReportPayload {
  title?: string
  scope: ReportScope
  period: string
  date_from: string
  date_to: string
  template_id?: string
  template_key?: string
  model_config_id: string
  input_mode: InputMode
}

export interface ReportQuery {
  page: number
  size: number
  scope?: ReportScope | ''
  status?: ReportStatus | ''
  period?: string
  keyword?: string
}

/* ------------------------------ 文件 / 团队 ------------------------------ */

export interface FileUploadResult {
  id: string
  url: string
  name: string
  size: number
}

export interface TeamBrief {
  id: string
  name: string
}
