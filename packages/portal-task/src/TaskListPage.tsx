import { useNavigate, useSearchParams, useTessera } from '@dovetail-dev/core'
import {
  Button,
  DataTable,
  FormField,
  ModalDialog,
  PagePanel,
  SelectInput,
  TextArea,
  TextInput,
  ToolbarSpacer,
  type Column,
} from '@dovetail-dev/ui'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { TaskFormDialog } from './TaskFormDialog'
import { TaskReassignDialog } from './TaskReassignDialog'
import {
  DateRangeFields,
  Pager,
  PRIORITY_OPTIONS,
  PRIORITY_TEXT,
  STATUS_OPTIONS,
  STATUS_TEXT,
  TotalHint,
  assigneeLabel,
  dueLabel,
  errorMessage,
  fetchMemberOptions,
  fetchMyTeams,
  isAssigneeOf,
  priorityClass,
  taskDetailPath,
  useRowSelection,
} from './common'
import type {
  MemberOption,
  PageData,
  TaskItem,
  TaskPriority,
  TaskQuery,
  TaskStatus,
  TeamBrief,
} from './types'

interface TaskTreeNode extends TaskItem {
  children?: TaskTreeNode[]
  lines?: string
  branch?: string
}

interface TaskFlatRow extends TaskTreeNode {
  hasChildren: boolean
  expanded: boolean
}

const INITIAL_QUERY: TaskQuery = {
  page: 1,
  size: 20,
  view: 'mine',
  task_type: '',
  status: '',
  priority: '',
  tag: '',
  keyword: '',
  assignee_id: '',
  due_from: '',
  due_to: '',
  archived: false,
  team_id: '',
}

const TASK_TYPE_OPTIONS = [
  { label: '全部', value: 'all' },
  { label: '独立任务', value: 'standalone' },
  { label: '父任务', value: 'parent' },
  { label: '子任务', value: 'subtask' },
]

const VIEW_OPTIONS = [
  { label: '我的任务', value: 'mine' as const },
  { label: '我被指派', value: 'assigned' as const },
  { label: '我指派的', value: 'created' as const },
  { label: '本部门', value: 'team' as const },
]

/** 任务列表（对齐旧版 task/list）：目录树形任务表 + 多条件筛选 + 行内/批量操作。 */
export function TaskListPage() {
  const { api, auth, notify, confirm } = useTessera()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const routeKey = searchParams.toString()

  const canCreate = auth.hasPermission('task:create')
  const canAccept = auth.hasPermission('task:accept')
  const canProgress = auth.hasPermission('task:progress')
  const canComplete = auth.hasPermission('task:complete')
  const canArchive = auth.hasPermission('task:archive')
  const canRowAction = canCreate || canAccept || canProgress || canComplete || canArchive
  const me = auth.userInfo?.sub ?? ''

  const [query, setQuery] = useState<TaskQuery>(INITIAL_QUERY)
  const [rows, setRows] = useState<TaskItem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [members, setMembers] = useState<MemberOption[]>([])
  const [teams, setTeams] = useState<TeamBrief[]>([])
  const { selectedKeys, setSelectedKeys, selectedRows, setSelectedRows, clear } = useRowSelection<TaskItem>()

  const [createOpen, setCreateOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<TaskItem | null>(null)
  const [assignTarget, setAssignTarget] = useState<TaskItem | null>(null)
  const [reassignTarget, setReassignTarget] = useState<TaskItem | null>(null)
  const [rejectOpen, setRejectOpen] = useState(false)
  const [rejectTaskId, setRejectTaskId] = useState('')
  const [rejectReason, setRejectReason] = useState('')
  const [rejecting, setRejecting] = useState(false)

  const [manualCollapsedIds, setManualCollapsedIds] = useState<Set<string>>(new Set())
  const [manualExpandedIds, setManualExpandedIds] = useState<Set<string>>(new Set())

  const fetchList = useCallback(
    async (q: TaskQuery) => {
      setLoading(true)
      try {
        const data = await api.get<PageData<TaskItem>>('api/v1/tasks', {
          page: q.page,
          size: q.size,
          view: q.view,
          task_type: q.task_type || undefined,
          status: q.status || undefined,
          priority: q.priority || undefined,
          tag: q.tag || undefined,
          keyword: q.keyword || undefined,
          assignee_id: q.assignee_id || undefined,
          due_from: q.due_from || undefined,
          due_to: q.due_to || undefined,
          archived: q.archived,
          team_id: q.team_id || undefined,
          overdue: q.overdue,
        })
        setRows(data.items)
        setTotal(data.total)
      } catch (err) {
        notify(errorMessage(err), 'error')
      } finally {
        setLoading(false)
      }
    },
    [api, notify],
  )

  const reload = useCallback(() => {
    void fetchList(query)
  }, [fetchList, query])

  // 路由查询参数（仪表盘钻取携带 view/status/overdue）同步为筛选条件
  useEffect(() => {
    const view = (searchParams.get('view') as TaskQuery['view'] | null) || 'mine'
    const status = (searchParams.get('status') as TaskStatus | null) || ''
    const overdue = searchParams.get('overdue') === 'true' ? true : undefined
    const next: TaskQuery = { ...query, view, status, overdue, page: 1 }
    setQuery(next)
    clear()
    void fetchList(next)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey])

  useEffect(() => {
    let alive = true
    fetchMemberOptions(api)
      .then((items) => {
        if (alive) setMembers(items)
      })
      .catch(() => {})
    fetchMyTeams(api)
      .then((items) => {
        if (alive) setTeams(items)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [api])

  const applyFilter = (patch?: Partial<TaskQuery>) => {
    const next: TaskQuery = { ...query, ...patch, page: 1 }
    setQuery(next)
    clear()
    void fetchList(next)
  }

  const resetFilters = () => {
    const next: TaskQuery = {
      ...query,
      view: 'mine',
      task_type: '',
      status: '',
      priority: '',
      tag: '',
      keyword: '',
      assignee_id: '',
      due_from: '',
      due_to: '',
      archived: false,
      team_id: '',
      overdue: undefined,
      page: 1,
    }
    setQuery(next)
    clear()
    setManualCollapsedIds(new Set())
    setManualExpandedIds(new Set())
    void fetchList(next)
  }

  const onPageChange = (page: number, size: number) => {
    const next: TaskQuery = { ...query, page, size }
    setQuery(next)
    clear()
    void fetchList(next)
  }

  /* ------------------------------ 权限判断 ------------------------------ */

  const canEditTask = (row: TaskItem) =>
    canProgress &&
    row.status === 'in_progress' &&
    !row.archived_at &&
    (isAssigneeOf(row, me) || row.assigner_id === me)

  const canDelete = (row: TaskItem) =>
    canCreate && row.assigner_id === me && !row.archived_at && !row.deleted_at

  const canArchiveRow = (row: TaskItem) =>
    canArchive &&
    row.assigner_id === me &&
    !row.archived_at &&
    (Boolean(row.deleted_at) || row.status === 'completed' || row.status === 'rejected')

  /* ------------------------------ 树形组装 ------------------------------ */

  const treeRows = useMemo<TaskTreeNode[]>(() => {
    const map = new Map<string, TaskTreeNode>()
    rows.forEach((r) => map.set(r.id, { ...r }))
    const roots: TaskTreeNode[] = []
    rows.forEach((r) => {
      const node = map.get(r.id)!
      const parent = r.parent_task_id ? map.get(r.parent_task_id) : undefined
      if (parent) {
        ;(parent.children ??= []).push(node)
      } else {
        roots.push(node)
      }
    })
    const decorate = (nodes: TaskTreeNode[], prefix: string) => {
      nodes.forEach((node, i) => {
        const isLast = i === nodes.length - 1
        node.lines = prefix
        node.branch = isLast ? '└──' : '├──'
        if (node.children?.length) decorate(node.children, prefix + (isLast ? '    ' : '│   '))
      })
    }
    decorate(roots, '')
    return roots
  }, [rows])

  /** 已完成父任务默认收起，其余父任务默认展开；用户手动操作优先。 */
  const isCollapsed = (node: TaskTreeNode) => {
    if (manualExpandedIds.has(node.id)) return false
    if (manualCollapsedIds.has(node.id)) return true
    return node.status === 'completed'
  }

  const flatRows = useMemo<TaskFlatRow[]>(() => {
    const out: TaskFlatRow[] = []
    const walk = (nodes: TaskTreeNode[]) => {
      nodes.forEach((node) => {
        const hasChildren = Boolean(node.children?.length)
        const expanded = hasChildren && !isCollapsed(node)
        out.push({ ...node, hasChildren, expanded })
        if (expanded) walk(node.children!)
      })
    }
    walk(treeRows)
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [treeRows, manualCollapsedIds, manualExpandedIds])

  const toggleExpand = (row: TaskFlatRow) => {
    if (!row.hasChildren) return
    const collapsed = new Set(manualCollapsedIds)
    const expanded = new Set(manualExpandedIds)
    if (row.expanded) {
      collapsed.add(row.id)
      expanded.delete(row.id)
    } else {
      collapsed.delete(row.id)
      expanded.add(row.id)
    }
    setManualCollapsedIds(collapsed)
    setManualExpandedIds(expanded)
  }

  const statusCounts = useMemo(() => {
    const counts: Record<TaskStatus, number> = {
      unassigned: 0,
      pending: 0,
      in_progress: 0,
      completed: 0,
      rejected: 0,
    }
    rows.forEach((r) => {
      counts[r.status] += 1
    })
    return counts
  }, [rows])

  /* ------------------------------ 行操作 ------------------------------ */

  const openDetail = (row: TaskItem) => navigate(taskDetailPath(auth.menus, row.id))

  const accept = async (row: TaskItem) => {
    try {
      await api.post(`api/v1/tasks/${row.id}/accept`)
      notify('已接纳任务', 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  const openReject = (row: TaskItem) => {
    setRejectTaskId(row.id)
    setRejectReason('')
    setRejectOpen(true)
  }

  const submitReject = async () => {
    if (!rejectReason.trim()) {
      notify('拒绝必须填写理由', 'warning')
      return
    }
    setRejecting(true)
    try {
      await api.post(`api/v1/tasks/${rejectTaskId}/reject`, { reason: rejectReason.trim() })
      setRejectOpen(false)
      notify('任务已拒绝并退回指派人', 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setRejecting(false)
    }
  }

  const complete = async (row: TaskItem) => {
    if (row.progress !== 100) {
      const ok = await confirm({
        title: '确认完成任务？',
        message: `当前任务进度为 ${row.progress}%，完成后进度将自动调整为 100%。`,
      })
      if (!ok) return
    }
    try {
      await api.post(`api/v1/tasks/${row.id}/complete`, {})
      notify(row.progress === 100 ? '任务已完成' : '任务已完成，进度已调整为 100%', 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  const remove = async (row: TaskItem) => {
    const ok = await confirm({
      title: '删除任务',
      message: `删除后「${row.title}」仍会保留在列表并显示删除线，可再次归档。确认删除？`,
      danger: true,
    })
    if (!ok) return
    try {
      await api.delete(`api/v1/tasks/${row.id}`)
      notify('任务已删除，记录仍保留在列表', 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  const archive = async (row: TaskItem) => {
    try {
      await api.post(`api/v1/tasks/${row.id}/archive`)
      notify('任务已归档', 'success')
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  const batchArchive = async () => {
    const targets = selectedRows.filter(canArchiveRow)
    if (!targets.length) {
      notify('仅指派人可归档已删除或已完成/已拒绝的任务', 'warning')
      return
    }
    try {
      for (const row of targets) {
        await api.post(`api/v1/tasks/${row.id}/archive`)
      }
      notify(`已归档 ${targets.length} 个任务`, 'success')
      clear()
      reload()
    } catch (err) {
      notify(errorMessage(err), 'error')
      reload()
    }
  }

  /* ------------------------------ 表格列 ------------------------------ */

  const columns: Array<Column<TaskFlatRow>> = [
    {
      key: 'title',
      title: '任务',
      width: 320,
      render: (row) => (
        <div
          className={`dt-task-tree-cell${row.hasChildren ? ' is-expandable' : ''}`}
          onClick={(e) => {
            if (!row.hasChildren) return
            if ((e.target as HTMLElement).closest('button')) return
            toggleExpand(row)
          }}
        >
          <span className="dt-task-tree-node">
            <span className="dt-task-tree-lines">
              {row.lines}
              <span className="dt-task-tree-branch">{row.branch}</span>
            </span>
            {row.hasChildren ? (
              <button
                type="button"
                className="dt-task-tree-toggle"
                title={row.expanded ? '收起子任务' : '展开子任务'}
                onClick={(e) => {
                  e.stopPropagation()
                  toggleExpand(row)
                }}
              >
                {row.expanded ? '−' : '+'}
              </button>
            ) : (
              <span className="dt-task-tree-toggle-space" />
            )}
            <Button
              variant="link"
              size="sm"
              className={`dt-task-tree-title${row.deleted_at ? ' dt-task-is-deleted' : ''}`}
              onClick={(e) => {
                e.stopPropagation()
                openDetail(row)
              }}
            >
              {row.title}
            </Button>
          </span>
          <span className="dt-task-hierarchy">
            {row.deleted_at && <span className="dt-task-tag">已删除</span>}
            {row.parent_task_id && <span className="dt-task-tag">子任务</span>}
            {row.team_name && <span className="dt-task-tag dt-task-team-tag">{row.team_name}</span>}
            {row.subtask_total ? (
              <span className="dt-task-tag">
                {row.subtask_done} / {row.subtask_total}
              </span>
            ) : null}
          </span>
          {row.tags?.length ? (
            <span className="dt-task-tags">
              {row.tags.map((tag) => (
                <span key={tag} className="dt-task-tag">
                  {tag}
                </span>
              ))}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: 'status',
      title: '状态',
      width: 100,
      render: (row) => <span className={`dt-task-st-badge ${row.status}`}>{STATUS_TEXT[row.status]}</span>,
    },
    {
      key: 'progress',
      title: '进度',
      width: 130,
      render: (row) => (
        <div className="dt-task-progress">
          <span className={`bar${row.progress === 100 ? ' is-ok' : ''}`}>
            <i style={{ width: `${row.progress}%` }} />
          </span>
          <span className="pv">{row.progress}%</span>
        </div>
      ),
    },
    {
      key: 'priority',
      title: '优先级',
      width: 88,
      render: (row) => (
        <span className={`dt-task-prio ${priorityClass(row.priority)}`}>{PRIORITY_TEXT[row.priority]}</span>
      ),
    },
    {
      key: 'assignee',
      title: '执行人',
      width: 150,
      render: (row) => {
        const label = assigneeLabel(row)
        return label ? (
          <span className="dt-task-assignee-text" title={label}>
            {label}
          </span>
        ) : (
          <span className="dt-task-muted">未指派</span>
        )
      },
    },
    {
      key: 'assigner',
      title: '指派人',
      width: 110,
      render: (row) => row.assigner_name || row.assigner_id,
    },
    {
      key: 'due',
      title: '截止日期',
      width: 170,
      render: (row) => (
        <span className={`dt-task-due-text${row.overdue ? ' dt-task-overdue' : ''}`} title={dueLabel(row)}>
          {dueLabel(row)}
        </span>
      ),
    },
  ]

  if (canRowAction) {
    columns.push({
      key: 'actions',
      title: '操作',
      width: 270,
      render: (row) => (
        <div className="dt-task-row-actions">
          {row.status === 'pending' && isAssigneeOf(row, me) && canAccept && (
            <>
              <Button variant="link" size="sm" onClick={() => accept(row)}>
                接纳
              </Button>
              <Button
                variant="link"
                size="sm"
                className="dt-task-link-danger"
                onClick={() => openReject(row)}
              >
                拒绝
              </Button>
            </>
          )}
          {canCreate && row.status === 'unassigned' && row.assigner_id === me && !row.archived_at && (
            <Button variant="link" size="sm" onClick={() => setAssignTarget(row)}>
              指派执行人
            </Button>
          )}
          {canEditTask(row) && (
            <Button variant="link" size="sm" onClick={() => setEditTarget(row)}>
              编辑
            </Button>
          )}
          {canComplete && row.status === 'in_progress' && isAssigneeOf(row, me) && (
            <Button variant="link" size="sm" className="dt-task-link-success" onClick={() => complete(row)}>
              完成
            </Button>
          )}
          {canCreate && row.status === 'rejected' && row.assigner_id === me && !row.archived_at && (
            <Button variant="link" size="sm" onClick={() => setReassignTarget(row)}>
              重新指派
            </Button>
          )}
          {canArchiveRow(row) && (
            <Button variant="link" size="sm" onClick={() => archive(row)}>
              归档
            </Button>
          )}
          {canDelete(row) && (
            <Button variant="link" size="sm" className="dt-task-link-danger" onClick={() => remove(row)}>
              删除
            </Button>
          )}
        </div>
      ),
    })
  }

  const dueRange: [string, string] | null =
    query.due_from || query.due_to ? [query.due_from || '', query.due_to || ''] : null

  const pendingCountText =
    statusCounts.unassigned || statusCounts.pending || statusCounts.in_progress
      ? ` · 待指派 ${statusCounts.unassigned} / 待接纳 ${statusCounts.pending} / 进行中 ${statusCounts.in_progress}`
      : ''

  return (
    <>
      <PagePanel
        search={
          <>
            <div className="dt-task-seg">
              {VIEW_OPTIONS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  className={query.view === item.value ? 'on' : ''}
                  onClick={() => applyFilter({ view: item.value })}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <SelectInput
              width={112}
              value={query.task_type || ''}
              placeholder="任务类型"
              options={TASK_TYPE_OPTIONS}
              onChange={(v) => applyFilter({ task_type: ((v as string) || '') as TaskQuery['task_type'] })}
            />
            <SelectInput
              width={108}
              value={query.status || ''}
              placeholder="状态"
              options={STATUS_OPTIONS}
              onChange={(v) => applyFilter({ status: ((v as string) || '') as TaskQuery['status'] })}
            />
            <SelectInput
              width={104}
              value={query.priority || ''}
              placeholder="优先级"
              options={PRIORITY_OPTIONS}
              onChange={(v) => applyFilter({ priority: ((v as string) || '') as TaskPriority | '' })}
            />
            <SelectInput
              width={120}
              showSearch
              value={query.assignee_id || ''}
              placeholder="执行人"
              options={members.map((m) => ({ label: m.name, value: m.id }))}
              onChange={(v) => applyFilter({ assignee_id: (v as string) || '' })}
            />
            <SelectInput
              width={128}
              value={query.team_id || ''}
              placeholder="所属团队"
              options={teams.map((t) => ({ label: t.name, value: t.id }))}
              onChange={(v) => applyFilter({ team_id: (v as string) || '' })}
            />
            <DateRangeFields
              value={dueRange}
              width={124}
              onChange={(range) => applyFilter({ due_from: range?.[0] || '', due_to: range?.[1] || '' })}
            />
            <TextInput
              width={110}
              value={query.tag}
              placeholder="标签"
              onEnter={() => applyFilter()}
              onChange={(tag) => setQuery((prev) => ({ ...prev, tag }))}
            />
            <TextInput
              width={180}
              value={query.keyword}
              placeholder="搜索任务"
              onEnter={() => applyFilter()}
              onChange={(keyword) => setQuery((prev) => ({ ...prev, keyword }))}
            />
            <label className="dt-task-check">
              <input
                type="checkbox"
                checked={Boolean(query.archived)}
                onChange={(e) => applyFilter({ archived: e.target.checked })}
              />
              已归档
            </label>
            <Button onClick={() => applyFilter()}>查询</Button>
            <Button onClick={resetFilters}>重置</Button>
            <ToolbarSpacer />
            <TotalHint>
              {`TOTAL ${total} 个根任务${selectedRows.length ? ` · 已选 ${selectedRows.length}` : ''}${pendingCountText}`}
            </TotalHint>
          </>
        }
        toolbar={
          <>
            {canCreate && (
              <Button variant="primary" onClick={() => setCreateOpen(true)}>
                新建任务
              </Button>
            )}
            {canArchive && (
              <Button disabled={!selectedRows.length} onClick={() => void batchArchive()}>
                {`批量归档（已选 ${selectedRows.length}）`}
              </Button>
            )}
            <Button onClick={reload}>刷新</Button>
          </>
        }
        footer={
          <div className="dt-task-pagination">
            <Pager page={query.page} size={query.size} total={total} onChange={onPageChange} />
          </div>
        }
      >
        <DataTable<TaskFlatRow>
          columns={columns}
          data={flatRows}
          rowKey={(row) => row.id}
          loading={loading}
          selectedKeys={canArchive ? selectedKeys : undefined}
          onSelectedKeysChange={canArchive ? setSelectedKeys : undefined}
          onSelectionChange={canArchive ? (_keys, selected) => setSelectedRows(selected) : undefined}
        />
      </PagePanel>

      <ModalDialog
        open={rejectOpen}
        title="拒绝任务"
        width={460}
        onClose={() => setRejectOpen(false)}
        onOk={() => void submitReject()}
        okText="确认拒绝"
        loading={rejecting}
      >
        <FormField label="拒绝理由（必填）">
          <TextArea
            rows={4}
            value={rejectReason}
            placeholder="请说明拒绝原因，任务将退回指派人"
            onChange={setRejectReason}
          />
        </FormField>
      </ModalDialog>

      <TaskFormDialog
        open={createOpen}
        mode="create"
        members={members}
        onClose={() => setCreateOpen(false)}
        onSaved={() => reload()}
      />
      <TaskFormDialog
        open={Boolean(editTarget)}
        mode="edit"
        task={editTarget}
        members={members}
        onClose={() => setEditTarget(null)}
        onSaved={() => reload()}
      />
      <TaskReassignDialog
        open={Boolean(assignTarget)}
        mode="assign"
        task={assignTarget}
        onClose={() => setAssignTarget(null)}
        onDone={() => reload()}
      />
      <TaskReassignDialog
        open={Boolean(reassignTarget)}
        task={reassignTarget}
        onClose={() => setReassignTarget(null)}
        onDone={() => reload()}
      />
    </>
  )
}
