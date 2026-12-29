import { useNavigate, useDovetail } from '@dovetail-dev/core'
import { Button, PagePanel, Spinner, ToolbarSpacer, formatDateTime } from '@dovetail-dev/ui'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Pager } from '../../components/Pager'
import { Seg } from '../../components/Seg'
import { TotalHint } from '../../components/TotalHint'
import { errorMessage } from '../../utils/format'
import { reportPagePath, taskDetailPath } from '../../utils/menu-path'
import type { NotificationItem, NotificationKind, PageData } from '../../types'

const KINDS: Array<{ value: NotificationKind | ''; label: string }> = [
  { value: '', label: '全部' },
  { value: 'assigned', label: '被指派' },
  { value: 'accepted', label: '已接纳' },
  { value: 'rejected', label: '被拒绝' },
  { value: 'commented', label: '新评论' },
  { value: 'report', label: '阶段汇报' },
  { value: 'completed', label: '已完成' },
  { value: 'due_soon', label: '临期' },
  { value: 'overdue', label: '逾期' },
  { value: 'due_date_changed', label: '截止调整' },
  { value: 'task_updated', label: '任务变更' },
  { value: 'task_deleted', label: '任务删除' },
  { value: 'archived', label: '归档' },
  { value: 'report_generated', label: '报告完成' },
  { value: 'report_failed', label: '报告失败' },
]

const KIND_LABEL: Record<string, string> = Object.fromEntries(KINDS.map((k) => [k.value, k.label]))

/** 消息中心（对齐旧版 notification）：已读/未读与类型筛选 + 批量已读 + 点击跳转任务或报告。 */
export function NotificationPage() {
  const { api, auth, notify } = useDovetail()
  const navigate = useNavigate()
  const canRead = auth.hasPermission('notification:read')

  const [loading, setLoading] = useState(false)
  const [rows, setRows] = useState<NotificationItem[]>([])
  const [total, setTotal] = useState(0)
  const [unread, setUnread] = useState(0)
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(20)
  const [kind, setKind] = useState<NotificationKind | ''>('')
  const [readFilter, setReadFilter] = useState<'all' | 'unread' | 'read'>('all')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [tick, setTick] = useState(0)

  const load = useCallback(async () => {
    if (!auth.token) return
    setLoading(true)
    try {
      const [data, count] = await Promise.all([
        api.get<PageData<NotificationItem>>('api/v1/notifications', {
          page,
          size,
          kind: kind || undefined,
          unread: readFilter === 'all' ? undefined : readFilter === 'unread',
        }),
        api.get<{ unread: number }>('api/v1/notifications/unread-count'),
      ])
      setRows(data.items)
      setSelectedIds((prev) => prev.filter((id) => data.items.some((item) => item.id === id)))
      setTotal(data.total)
      setUnread(count.unread)
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setLoading(false)
    }
  }, [api, auth.token, kind, notify, page, readFilter, size])

  useEffect(() => {
    void load()
  }, [load, tick])

  const allSelected = useMemo(
    () => rows.length > 0 && rows.every((item) => selectedIds.includes(item.id)),
    [rows, selectedIds],
  )

  const selectKind = (value: NotificationKind | '') => {
    setKind(value)
    setPage(1)
    setSelectedIds([])
  }

  const selectRead = (value: 'all' | 'unread' | 'read') => {
    setReadFilter(value)
    setPage(1)
    setSelectedIds([])
  }

  const resetFilters = () => {
    setReadFilter('all')
    setKind('')
    setPage(1)
    setSelectedIds([])
  }

  const toggleAll = (checked: boolean) => {
    setSelectedIds(checked ? rows.map((item) => item.id) : [])
  }

  const toggleRow = (id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      if (checked) return prev.includes(id) ? prev : [...prev, id]
      return prev.filter((item) => item !== id)
    })
  }

  const onPageChange = (nextPage: number, nextSize: number) => {
    setPage(nextPage)
    setSize(nextSize)
    setSelectedIds([])
  }

  const readSelected = async () => {
    if (!selectedIds.length) return
    try {
      const result = await api.post<{ updated: number }>('api/v1/notifications/read', {
        ids: [...selectedIds],
      })
      notify(`已将 ${result.updated} 条消息标记为已读`, 'success')
      setSelectedIds([])
      await load()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  const readAll = async () => {
    try {
      const result = await api.post<{ updated: number }>('api/v1/notifications/read', {})
      notify(`已标记 ${result.updated} 条消息为已读`, 'success')
      setSelectedIds([])
      await load()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  const open = async (item: NotificationItem) => {
    const taskId = item.payload?.task_id
    const reportId = item.payload?.report_id
    if (!taskId && !reportId) return
    if (!item.read && canRead) {
      try {
        await api.post('api/v1/notifications/read', { ids: [item.id] })
        setRows((prev) => prev.map((row) => (row.id === item.id ? { ...row, read: true } : row)))
        setUnread((value) => Math.max(0, value - 1))
      } catch (err) {
        notify(errorMessage(err), 'error')
      }
    }
    if (reportId) {
      navigate(`${reportPagePath(auth.menus)}?reportId=${encodeURIComponent(reportId)}`)
    } else if (taskId) {
      navigate(taskDetailPath(auth.menus, taskId))
    }
  }

  return (
    <PagePanel
      search={
        <>
          <Seg
            value={readFilter}
            options={[
              { label: '全部', value: 'all' },
              { label: '未读', value: 'unread' },
              { label: '已读', value: 'read' },
            ]}
            onChange={selectRead}
          />
          <div className="dt-task-seg">
            {KINDS.map((item) => (
              <button
                key={item.value || 'all'}
                type="button"
                className={kind === item.value ? 'on' : ''}
                onClick={() => selectKind(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <Button variant="link" size="sm" onClick={resetFilters}>
            重置
          </Button>
          <ToolbarSpacer />
          <TotalHint>{`TOTAL ${total} · 未读 ${unread}`}</TotalHint>
          {canRead && (
            <>
              <Button variant="primary" disabled={!selectedIds.length} onClick={() => void readSelected()}>
                {`批量已读（已选 ${selectedIds.length}）`}
              </Button>
              <Button disabled={!unread} onClick={() => void readAll()}>
                全部已读
              </Button>
            </>
          )}
          <Button onClick={() => setTick((t) => t + 1)}>刷新</Button>
        </>
      }
      footer={
        <div className="dt-task-pagination">
          <Pager page={page} size={size} total={total} onChange={onPageChange} />
        </div>
      }
    >
      <div className="dt-task-notif-list">
        <div className="dt-task-notif-head">
          <label className="dt-task-check">
            <input type="checkbox" checked={allSelected} onChange={(e) => toggleAll(e.target.checked)} />
            全选本页
          </label>
          <span className="dt-task-filter-label">{`已选 ${selectedIds.length} 条`}</span>
        </div>
        {rows.map((item) => (
          <div
            key={item.id}
            className={`dt-task-notif${item.read ? '' : ' is-unread'}`}
            onClick={() => void open(item)}
          >
            <span className="dt-task-notif-check" onClick={(e) => e.stopPropagation()}>
              <input
                type="checkbox"
                checked={selectedIds.includes(item.id)}
                onChange={(e) => toggleRow(item.id, e.target.checked)}
              />
            </span>
            <span className="dt-task-ni">
              <svg
                viewBox="0 0 24 24"
                width="14"
                height="14"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
            </span>
            <div className="dt-task-nc">
              <div className="dt-task-nt">
                <span>{KIND_LABEL[item.kind] || item.kind}</span>
                {!item.read && <span className="dt-task-nu" />}
              </div>
              <div className="dt-task-nb">{item.title}</div>
            </div>
            <span className="dt-task-nd">{formatDateTime(item.created_at)}</span>
          </div>
        ))}
        {!rows.length && <div className="dt-task-empty">{loading ? <Spinner /> : '暂无消息'}</div>}
      </div>
    </PagePanel>
  )
}
