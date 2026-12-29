import { formatDateTime } from '@dovetail-dev/ui'
import type { TaskItem, TaskPriority } from '../types'

export function errorMessage(err: unknown): string {
  return err instanceof Error && err.message ? err.message : '请求失败，请稍后重试'
}

export function priorityClass(priority: TaskPriority): string {
  return priority === 'high' ? 'high' : priority === 'low' ? 'low' : 'mid'
}

/** 多执行人展示：姓名优先，缺失时回退 ID。 */
export function assigneeLabel(row: TaskItem): string {
  if (row.assignees?.length) {
    return row.assignees.map((a) => a.name || a.id).join('、')
  }
  return row.assignee_ids?.join('、') || row.assignee_id || ''
}

/** 截止日期展示文案：逾期加前缀。 */
export function dueLabel(row: TaskItem): string {
  const date = formatDateTime(row.due_at)
  return row.overdue ? `逾期 · ${date}` : date
}

/** 当前用户是否在任务执行人列表中。 */
export function isAssigneeOf(row: TaskItem, me: string): boolean {
  if (row.assignee_ids?.length) return row.assignee_ids.includes(me)
  return row.assignee_id === me
}

export function shortDate(value: string | null | undefined): string {
  return value ? value.slice(5, 10) : '—'
}

export function formatSizeShort(bytes: number): string {
  return bytes >= 1048576
    ? `${(bytes / 1048576).toFixed(1)} MB`
    : `${Math.max(1, Math.ceil(bytes / 1024))} KB`
}
