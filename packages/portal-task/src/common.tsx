import type { ApiClient, MenuNode } from '@dovetail-dev/core'
import { Button, Pagination, ToolbarSpacer, formatDateTime } from '@dovetail-dev/ui'
import { useCallback, useState, type ReactNode } from 'react'
import type { FileUploadResult, MemberOption, TaskItem, TaskPriority, TaskStatus, TeamBrief } from './types'

/** 表格分页器（对齐旧版 el-pagination 右下角布局） */
export function Pager({
  page,
  size,
  total,
  sizes = [10, 20, 50],
  onChange,
}: {
  page: number
  size: number
  total: number
  sizes?: number[]
  onChange: (page: number, size: number) => void
}) {
  return (
    <Pagination
      size="small"
      current={page}
      pageSize={size}
      total={total}
      showSizeChanger
      pageSizeOptions={sizes.map(String)}
      onChange={(nextPage, nextSize) => {
        if (nextSize !== size) onChange(1, nextSize)
        else onChange(nextPage, nextSize)
      }}
    />
  )
}

/** 搜索行右侧 TOTAL 提示 */
export function TotalHint({ children }: { children: ReactNode }) {
  return <span className="dt-total-hint dt-task-total">{children}</span>
}

/** 搜索行标准尾部：查询 / 重置 / 弹簧 / TOTAL */
export function SearchTail({
  children,
  onSearch,
  onReset,
}: {
  children?: ReactNode
  onSearch: () => void
  onReset: () => void
}) {
  return (
    <>
      <Button variant="primary" onClick={onSearch}>
        查询
      </Button>
      <Button onClick={onReset}>重置</Button>
      <ToolbarSpacer />
      {children}
    </>
  )
}

export function errorMessage(err: unknown): string {
  return err instanceof Error && err.message ? err.message : '请求失败，请稍后重试'
}

/** 行选择状态（配合 DataTable 受控选择） */
export function useRowSelection<T>() {
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])
  const [selectedRows, setSelectedRows] = useState<T[]>([])
  const clear = useCallback(() => {
    setSelectedKeys([])
    setSelectedRows([])
  }, [])
  return { selectedKeys, setSelectedKeys, selectedRows, setSelectedRows, clear }
}

/* ------------------------------ 任务展示文案 ------------------------------ */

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

/* ------------------------------ 菜单路径解析 ------------------------------ */

/** 在已加载菜单中按权限点查找菜单实际路径（菜单路径由后端配置，包内不写死）。 */
export function findMenuPath(menus: MenuNode[], permission: string): string | null {
  for (const node of menus) {
    if (node.type === 'menu' && node.permission === permission && node.path) return node.path
    if (node.children?.length) {
      const found = findMenuPath(node.children, permission)
      if (found) return found
    }
  }
  return null
}

/** 任务详情地址：跟随任务列表菜单路径（对齐旧版 mount 子路由），菜单缺失时退回兜底路径。 */
export function taskDetailPath(menus: MenuNode[], taskId: string): string {
  const base = findMenuPath(menus, 'task:list:view')
  return base ? `${base.replace(/\/$/, '')}/detail/${taskId}` : `/task/detail/${taskId}`
}

/** 报告页地址（跟随菜单配置路径）。 */
export function reportPagePath(menus: MenuNode[]): string {
  return findMenuPath(menus, 'report:view') || '/report'
}

/* ------------------------------ 数据辅助 ------------------------------ */

export async function fetchMemberOptions(api: ApiClient): Promise<MemberOption[]> {
  const data = await api.get<{ items: MemberOption[] }>('api/v1/tasks/options')
  return data.items ?? []
}

export async function fetchMyTeams(api: ApiClient): Promise<TeamBrief[]> {
  const data = await api.get<{ items: TeamBrief[] }>('api/v1/teams/my')
  return data.items ?? []
}

/** 文件读取为 base64（不带 data: 前缀） */
export function readBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = String(reader.result ?? '')
      resolve(result.includes(',') ? result.slice(result.indexOf(',') + 1) : result)
    }
    reader.onerror = () => reject(new Error('文件读取失败'))
    reader.readAsDataURL(file)
  })
}

/** 统一文件模块上传：图片/附件/模板都走同一入口，业务接口只存 file_id 引用。 */
export async function uploadFile(api: ApiClient, file: File, directory: string): Promise<FileUploadResult> {
  return api.post<FileUploadResult>('api/v1/files/upload', {
    name: file.name,
    mime: file.type || 'application/octet-stream',
    data: await readBase64(file),
    directory,
  })
}

export async function downloadBlobById(
  api: ApiClient,
  path: string,
  fileName: string,
  params?: Record<string, string | number | undefined>,
): Promise<void> {
  const blob = await api.getBlob(path, params)
  downloadBlob(blob, fileName)
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

/* ------------------------------ 轻量控件（原生，避免额外依赖） ------------------------------ */

export function Seg<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T
  options: Array<{ label: string; value: T }>
  onChange: (value: T) => void
}) {
  return (
    <div className="dt-task-seg">
      {options.map((item) => (
        <button
          key={item.value}
          type="button"
          className={item.value === value ? 'on' : ''}
          onClick={() => onChange(item.value)}
        >
          {item.label}
        </button>
      ))}
    </div>
  )
}

export function DateInput({
  value,
  onChange,
  width = 140,
  placeholder,
}: {
  value: string
  onChange: (value: string) => void
  width?: number | string
  placeholder?: string
}) {
  return (
    <input
      type="date"
      className="dt-task-date-input"
      style={{ width: typeof width === 'number' ? `${width}px` : width }}
      value={value || ''}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
    />
  )
}

/** 精确到秒的本地日期时间输入，对外值格式与旧版一致：YYYY-MM-DD HH:mm:ss */
export function DateTimeInput({
  value,
  onChange,
  width = 190,
}: {
  value: string
  onChange: (value: string) => void
  width?: number | string
}) {
  const native = value ? value.slice(0, 19).replace(' ', 'T') : ''
  return (
    <input
      type="datetime-local"
      step={1}
      className="dt-task-date-input"
      style={{ width: typeof width === 'number' ? `${width}px` : width }}
      value={native}
      onChange={(e) => {
        const raw = e.target.value
        if (!raw) {
          onChange('')
          return
        }
        const [datePart, timePart = '00:00'] = raw.split('T')
        const time = timePart.length === 5 ? `${timePart}:00` : timePart.slice(0, 8)
        onChange(`${datePart} ${time}`)
      }}
    />
  )
}

export function DateRangeFields({
  value,
  onChange,
  width = 140,
}: {
  value: [string, string] | null
  onChange: (value: [string, string] | null) => void
  width?: number
}) {
  const start = value?.[0] ?? ''
  const end = value?.[1] ?? ''
  const update = (nextStart: string, nextEnd: string) => {
    onChange(nextStart || nextEnd ? [nextStart, nextEnd] : null)
  }
  return (
    <span className="dt-task-date-range">
      <DateInput value={start} width={width} onChange={(v) => update(v, end)} />
      <span className="dt-task-muted">至</span>
      <DateInput value={end} width={width} onChange={(v) => update(start, v)} />
    </span>
  )
}
