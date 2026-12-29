import type { TaskPriority, TaskStatus } from '../types'

export const STATUS_TEXT: Record<TaskStatus, string> = {
  unassigned: '待指派',
  pending: '待接纳',
  in_progress: '进行中',
  completed: '已完成',
  rejected: '已拒绝',
}

export const STATUS_OPTIONS = [
  { label: '待指派', value: 'unassigned' },
  { label: '待接纳', value: 'pending' },
  { label: '进行中', value: 'in_progress' },
  { label: '已完成', value: 'completed' },
  { label: '已拒绝', value: 'rejected' },
]

export const PRIORITY_TEXT: Record<TaskPriority, string> = { high: '高', medium: '中', low: '低' }

export const PRIORITY_OPTIONS = [
  { label: '高', value: 'high' },
  { label: '中', value: 'medium' },
  { label: '低', value: 'low' },
]
