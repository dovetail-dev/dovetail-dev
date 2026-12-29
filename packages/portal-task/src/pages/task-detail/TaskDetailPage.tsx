import { useNavigate, useParams, useDovetail } from '@dovetail-dev/core'
import {
  Button,
  DataTable,
  FormField,
  ModalDialog,
  NumberInput,
  PagePanel,
  Spinner,
  TextArea,
  formatDateTime,
  type Column,
} from '@dovetail-dev/ui'
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { RichTextEditor } from '../../components/RichTextEditor'
import { TaskFormDialog } from '../../components/TaskFormDialog'
import { TaskReassignDialog } from '../../components/TaskReassignDialog'
import { PRIORITY_TEXT, STATUS_TEXT } from '../../utils/constants'
import {
  assigneeLabel,
  errorMessage,
  formatSizeShort,
  isAssigneeOf,
  priorityClass,
  shortDate,
} from '../../utils/format'
import { taskDetailPath } from '../../utils/menu-path'
import { downloadBlob } from '../../utils/download'
import { uploadFile } from '../../api/files'
import { fetchMemberOptions } from '../../api/tasks'
import type {
  MemberOption,
  ProgressPayload,
  TaskAttachment,
  TaskDetail,
  TaskItem,
  TaskLog,
} from '../../types'

const KIND_TEXT: Record<string, string> = {
  status: '状态变更',
  comment: '进展评论',
  report: '阶段汇报',
  progress: '进度更新',
  subtask: '子任务更新',
  due_date: '截止日期调整',
  edit: '任务信息变更',
}

/** Tiptap 空文档输出为 `<p></p>`；仅图片内容也算有效，供后端白名单处理。 */
function hasEditorContent(html: string): boolean {
  return Boolean(html.replace(/<[^>]*>/g, '').trim()) || html.includes('<img')
}

function tlClass(log: TaskLog): string {
  if (log.kind === 'status') {
    const to = log.extra ? String(log.extra.to) : ''
    return to === 'rejected' || to === 'deleted' ? 'warn' : 'done'
  }
  return ''
}

/** 任务详情（对齐旧版 task/detail）：子任务清单、任务附件、时间线、进展编辑与侧栏信息。 */
export function TaskDetailPage() {
  const { api, auth, notify, confirm } = useDovetail()
  const { taskId = '' } = useParams()
  const navigate = useNavigate()
  const me = auth.userInfo?.sub ?? ''

  const canCreate = auth.hasPermission('task:create')
  const canAccept = auth.hasPermission('task:accept')
  const canProgress = auth.hasPermission('task:progress')
  const canComplete = auth.hasPermission('task:complete')
  const canArchive = auth.hasPermission('task:archive')

  const [detail, setDetail] = useState<TaskDetail | null>(null)
  const [parentDetail, setParentDetail] = useState<TaskDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)

  const [editorHtml, setEditorHtml] = useState('')
  const [progressInput, setProgressInput] = useState(0)
  const [reportCycle, setReportCycle] = useState<number | null>(null)
  const [pendingFiles, setPendingFiles] = useState<File[]>([])
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [members, setMembers] = useState<MemberOption[]>([])
  const membersLoaded = useRef(false)

  const [assignVisible, setAssignVisible] = useState(false)
  const [reassignVisible, setReassignVisible] = useState(false)
  const [subtaskAssignTarget, setSubtaskAssignTarget] = useState<TaskItem | null>(null)
  const [subtaskReassignTarget, setSubtaskReassignTarget] = useState<TaskItem | null>(null)
  const [editVisible, setEditVisible] = useState(false)
  const [subtaskVisible, setSubtaskVisible] = useState(false)
  const [subtaskEditTarget, setSubtaskEditTarget] = useState<TaskItem | null>(null)

  const [fileVisible, setFileVisible] = useState(false)
  const [pendingTaskFiles, setPendingTaskFiles] = useState<File[]>([])
  const taskFileInputRef = useRef<HTMLInputElement>(null)

  const [editingLogId, setEditingLogId] = useState<string | null>(null)
  const [editLogHtml, setEditLogHtml] = useState('')

  const [rejectTarget, setRejectTarget] = useState<{ id: string; title: string; isSubtask: boolean } | null>(
    null,
  )
  const [rejectReason, setRejectReason] = useState('')
  const [rejecting, setRejecting] = useState(false)

  const load = useCallback(async () => {
    if (!taskId) return
    setLoading(true)
    try {
      const data = await api.get<TaskDetail>(`api/v1/tasks/${taskId}`)
      setDetail(data)
      setProgressInput(data.progress)
      setReportCycle(data.report_cycle_days)
      const parentId = data.parent_task_id
      if (parentId) {
        const parent = await api.get<TaskDetail>(`api/v1/tasks/${parentId}`).catch(() => null)
        setParentDetail(parent)
      } else {
        setParentDetail(null)
      }
      if (!membersLoaded.current) {
        try {
          const items = await fetchMemberOptions(api)
          membersLoaded.current = true
          setMembers(items)
        } catch {
          // 错误提示已由请求处理统一给出
        }
      }
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setLoading(false)
    }
  }, [api, taskId, notify])

  useEffect(() => {
    setDetail(null)
    setParentDetail(null)
    setEditorHtml('')
    setPendingFiles([])
    setEditingLogId(null)
    setEditLogHtml('')
    void load()
  }, [load])

  const runBusy = async (fn: () => Promise<void>) => {
    setBusy(true)
    try {
      await fn()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  /* ------------------------------ 权限判断 ------------------------------ */

  const isAssignee = detail ? isAssigneeOf(detail, me) : false
  const isAssigner = detail?.assigner_id === me
  const canEditProgress = detail?.status === 'in_progress' && isAssignee && canProgress && !detail?.deleted_at
  const canEditTask = Boolean(
    detail &&
    detail.status === 'in_progress' &&
    !detail.archived_at &&
    !detail.deleted_at &&
    canProgress &&
    (isAssignee || isAssigner),
  )
  const canEditSubtask = (row: TaskItem) =>
    canProgress &&
    row.status === 'in_progress' &&
    !row.archived_at &&
    !row.deleted_at &&
    (isAssigneeOf(row, me) || row.assigner_id === me)
  const canDeleteSubtask = (row: TaskItem) =>
    canCreate && row.assigner_id === me && !row.archived_at && !row.deleted_at
  const canArchiveSubtask = (row: TaskItem) =>
    canArchive &&
    row.assigner_id === me &&
    !row.archived_at &&
    (Boolean(row.deleted_at) || row.status === 'completed' || row.status === 'rejected')

  const hasSubtasks = (detail?.subtask_total ?? 0) > 0
  const doneCount = detail?.subtask_done ?? 0
  const isSubtask = Boolean(detail?.parent_task_id)
  const canManageSubtasks = Boolean(
    detail &&
    canCreate &&
    (isAssigner || isAssignee) &&
    !isSubtask &&
    !detail.archived_at &&
    !detail.deleted_at,
  )

  /* ------------------------------ 进度提交 ------------------------------ */

  const onFiles = (event: ChangeEvent<HTMLInputElement>) => {
    setPendingFiles(Array.from(event.target.files ?? []))
  }

  const submitProgress = async (kind: 'comment' | 'report' | 'progress') => {
    if (!detail) return
    const html = editorHtml.trim()
    const filled = hasEditorContent(html)
    if (kind !== 'progress' && !filled && !pendingFiles.length) {
      notify('请填写进展内容', 'warning')
      return
    }
    if (!Number.isInteger(progressInput) || progressInput < 0 || progressInput > 100) {
      notify('进度必须为 0-100 的整数', 'warning')
      return
    }
    setBusy(true)
    try {
      // 附件统一走文件模块上传，任务接口只存 file_id 引用。
      const attachments: Array<{ file_id: string }> = []
      for (const file of pendingFiles) {
        const uploaded = await uploadFile(api, file, 'task-attachment')
        attachments.push({ file_id: uploaded.id })
      }
      const payload: ProgressPayload = {
        type: kind,
        content: filled ? html : undefined,
        progress: hasSubtasks ? undefined : progressInput,
        report_cycle_days: reportCycle ?? undefined,
        attachments: attachments.length ? attachments : undefined,
      }
      await api.post(`api/v1/tasks/${taskId}/progress`, payload)
      setEditorHtml('')
      setPendingFiles([])
      if (fileInputRef.current) fileInputRef.current.value = ''
      notify('进展已提交', 'success')
      await load()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  const confirmComplete = async (progress: number): Promise<boolean> => {
    if (progress === 100) return true
    return confirm({
      title: '确认完成任务？',
      message: `当前任务进度为 ${progress}%，完成后进度将自动调整为 100%。`,
    })
  }

  /* ------------------------------ 任务操作 ------------------------------ */

  const act = async (action: 'accept' | 'complete' | 'archive') => {
    if (!detail) return
    const progress = detail.progress ?? 0
    if (action === 'complete' && !(await confirmComplete(progress))) return
    await runBusy(async () => {
      if (action === 'accept') await api.post(`api/v1/tasks/${taskId}/accept`)
      if (action === 'complete') await api.post(`api/v1/tasks/${taskId}/complete`, {})
      if (action === 'archive') await api.post(`api/v1/tasks/${taskId}/archive`)
      const messages = {
        accept: '已接纳任务',
        complete: progress === 100 ? '任务已完成' : '任务已完成，进度已调整为 100%',
        archive: '任务已归档',
      }
      notify(messages[action], 'success')
      await load()
    })
  }

  const openReject = (target: { id: string; title: string; isSubtask: boolean }) => {
    setRejectTarget(target)
    setRejectReason('')
  }

  const submitReject = async () => {
    if (!rejectTarget) return
    if (!rejectReason.trim()) {
      notify('拒绝必须填写理由', 'warning')
      return
    }
    setRejecting(true)
    try {
      await api.post(`api/v1/tasks/${rejectTarget.id}/reject`, { reason: rejectReason.trim() })
      notify(rejectTarget.isSubtask ? '子任务已拒绝' : '任务已拒绝', 'success')
      setRejectTarget(null)
      await load()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setRejecting(false)
    }
  }

  const acceptSubtask = async (row: TaskItem) => {
    await runBusy(async () => {
      await api.post(`api/v1/tasks/${row.id}/accept`)
      notify('已接纳子任务', 'success')
      await load()
    })
  }

  const completeSubtask = async (row: TaskItem) => {
    if (!(await confirmComplete(row.progress))) return
    await runBusy(async () => {
      await api.post(`api/v1/tasks/${row.id}/complete`, {})
      notify(row.progress === 100 ? '子任务已完成' : '子任务已完成，进度已调整为 100%', 'success')
      await load()
    })
  }

  const removeSubtask = async (row: TaskItem) => {
    const ok = await confirm({
      title: '删除子任务',
      message: `删除后子任务「${row.title}」仍会保留在列表并显示删除线。确认删除？`,
      danger: true,
    })
    if (!ok) return
    await runBusy(async () => {
      await api.delete(`api/v1/tasks/${row.id}`)
      notify('子任务已删除，记录仍保留在列表', 'success')
      await load()
    })
  }

  const archiveSubtask = async (row: TaskItem) => {
    await runBusy(async () => {
      await api.post(`api/v1/tasks/${row.id}/archive`)
      notify('子任务已归档', 'success')
      await load()
    })
  }

  /* ------------------------------ 附件下载 ------------------------------ */

  const download = async (attachmentId: string, fileName: string) => {
    try {
      const blob = await api.getBlob(`api/v1/tasks/attachments/${attachmentId}/download`)
      downloadBlob(blob, fileName)
    } catch (err) {
      notify(errorMessage(err), 'error')
    }
  }

  /* ------------------------------ 时间线编辑 ------------------------------ */

  const openLogEdit = (log: TaskLog) => {
    setEditingLogId(log.id)
    setEditLogHtml(log.content || '')
  }

  const cancelLogEdit = () => {
    setEditingLogId(null)
    setEditLogHtml('')
  }

  const saveLogEdit = async () => {
    const targetId = editingLogId
    if (!targetId) return
    const html = editLogHtml.trim()
    if (!hasEditorContent(html)) {
      notify('内容不能为空', 'warning')
      return
    }
    await runBusy(async () => {
      await api.post(`api/v1/tasks/${taskId}/logs/${targetId}/update`, { content: html })
      cancelLogEdit()
      notify('已保存修改', 'success')
      await load()
    })
  }

  /* ------------------------------ 任务附件上传 ------------------------------ */

  const openFileDialog = () => {
    setPendingTaskFiles([])
    if (taskFileInputRef.current) taskFileInputRef.current.value = ''
    setFileVisible(true)
  }

  const onTaskFiles = (event: ChangeEvent<HTMLInputElement>) => {
    setPendingTaskFiles(Array.from(event.target.files ?? []))
  }

  const uploadTaskFiles = async () => {
    if (!pendingTaskFiles.length) {
      notify('请选择文件', 'warning')
      return
    }
    await runBusy(async () => {
      for (const file of pendingTaskFiles) {
        // 统一文件模块上传，任务接口只存引用。
        const uploaded = await uploadFile(api, file, 'task-attachment')
        await api.post(`api/v1/tasks/${taskId}/files`, { file_id: uploaded.id })
      }
      setFileVisible(false)
      notify('附件已上传', 'success')
      await load()
    })
  }

  const removeTaskFile = async (file: TaskAttachment) => {
    const ok = await confirm({
      title: '删除附件',
      message: `删除附件「${file.file_name}」？`,
      danger: true,
    })
    if (!ok) return
    await runBusy(async () => {
      await api.delete(`api/v1/tasks/${taskId}/files/${file.id}`)
      notify('附件已删除', 'success')
      await load()
    })
  }

  const openSubtask = (row: TaskItem) => navigate(taskDetailPath(auth.menus, row.id))
  const openParent = () => {
    if (detail?.parent_task_id) navigate(taskDetailPath(auth.menus, detail.parent_task_id))
  }

  /* ------------------------------ 子任务表格列 ------------------------------ */

  const subtaskColumns: Array<Column<TaskItem>> = [
    {
      key: 'title',
      title: '任务名称',
      width: 220,
      render: (row) => (
        <span className="dt-task-subtask-name" title={row.title}>
          <Button
            variant="link"
            size="sm"
            className={row.deleted_at ? 'dt-task-is-deleted' : ''}
            onClick={() => openSubtask(row)}
          >
            {row.title}
          </Button>
          {row.deleted_at || row.tags?.length ? (
            <span className="dt-task-hierarchy">
              {row.deleted_at && <span className="dt-task-tag">已删除</span>}
              {row.tags?.map((tag) => (
                <span key={tag} className="dt-task-tag">
                  {tag}
                </span>
              ))}
            </span>
          ) : null}
        </span>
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
      width: 140,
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
        <span className={row.overdue ? 'dt-task-overdue' : undefined}>
          {row.overdue ? '逾期 · ' : ''}
          {formatDateTime(row.due_at)}
        </span>
      ),
    },
    {
      key: 'actions',
      title: '操作',
      width: 430,
      render: (row) => (
        <div className="dt-task-row-actions">
          <Button variant="link" size="sm" onClick={() => openSubtask(row)}>
            详情
          </Button>
          {row.status === 'pending' && isAssigneeOf(row, me) && canAccept && (
            <>
              <Button variant="link" size="sm" loading={busy} onClick={() => void acceptSubtask(row)}>
                接纳
              </Button>
              <Button
                variant="link"
                size="sm"
                className="dt-task-link-danger"
                loading={busy}
                onClick={() => openReject({ id: row.id, title: row.title, isSubtask: true })}
              >
                拒绝
              </Button>
            </>
          )}
          {canCreate &&
            row.status === 'unassigned' &&
            row.assigner_id === me &&
            !row.archived_at &&
            !row.deleted_at && (
              <Button variant="link" size="sm" onClick={() => setSubtaskAssignTarget(row)}>
                指派执行人
              </Button>
            )}
          {canEditSubtask(row) && (
            <Button variant="link" size="sm" onClick={() => setSubtaskEditTarget(row)}>
              编辑
            </Button>
          )}
          {canComplete && row.status === 'in_progress' && isAssigneeOf(row, me) && (
            <Button
              variant="link"
              size="sm"
              className="dt-task-link-success"
              loading={busy}
              onClick={() => void completeSubtask(row)}
            >
              完成
            </Button>
          )}
          {canCreate &&
            row.status === 'rejected' &&
            row.assigner_id === me &&
            !row.archived_at &&
            !row.deleted_at && (
              <Button variant="link" size="sm" onClick={() => setSubtaskReassignTarget(row)}>
                重新指派
              </Button>
            )}
          {canArchiveSubtask(row) && (
            <Button variant="link" size="sm" onClick={() => void archiveSubtask(row)}>
              归档
            </Button>
          )}
          {canDeleteSubtask(row) && (
            <Button
              variant="link"
              size="sm"
              className="dt-task-link-danger"
              onClick={() => void removeSubtask(row)}
            >
              删除
            </Button>
          )}
        </div>
      ),
    },
  ]

  /* ------------------------------ 渲染 ------------------------------ */

  const logs = detail?.logs ?? []
  const attachments = detail?.attachments ?? []
  const taskFiles = detail?.task_files ?? []
  const subtasks = detail?.subtasks ?? []

  return (
    <>
      <PagePanel toolbar={<Button onClick={() => navigate(-1)}>返回列表</Button>}>
        {!detail ? (
          <div className="dt-task-loading">
            {loading ? <Spinner /> : <div className="dt-task-empty">任务不存在</div>}
          </div>
        ) : (
          <div className="dt-task-detail-wrap">
            <div className="dt-task-detail-head">
              <div className="dt-task-detail-head-main">
                {isSubtask && (
                  <button type="button" className="dt-task-ln" onClick={openParent}>
                    ‹ 返回父任务 · {detail.parent_title || parentDetail?.title || '父任务'}
                  </button>
                )}
                <h2 className={detail.deleted_at ? 'dt-task-is-deleted' : undefined}>{detail.title}</h2>
                <div className="dt-task-detail-meta">
                  {detail.deleted_at && <span className="dt-task-tag">已删除</span>}
                  {isSubtask && (
                    <span>
                      类型 <b>子任务</b>
                    </span>
                  )}
                  <span>
                    状态{' '}
                    <b>
                      <span className={`dt-task-st-badge ${detail.status}`}>
                        {STATUS_TEXT[detail.status]}
                      </span>
                    </b>
                  </span>
                  <span>
                    优先级 <b>{PRIORITY_TEXT[detail.priority]}</b>
                  </span>
                  <span>
                    执行人 <b>{assigneeLabel(detail) || '未指派'}</b>
                  </span>
                  <span>
                    指派人 <b>{detail.assigner_name || detail.assigner_id}</b>
                  </span>
                  <span>
                    创建于 <b>{formatDateTime(detail.created_at)}</b>
                  </span>
                </div>
              </div>
              <div className="dt-task-detail-actions">
                {!detail.deleted_at && (
                  <>
                    {canAccept && detail.status === 'pending' && isAssignee && (
                      <>
                        <Button variant="primary" loading={busy} onClick={() => void act('accept')}>
                          接纳任务
                        </Button>
                        <Button
                          variant="danger"
                          loading={busy}
                          onClick={() => openReject({ id: detail.id, title: detail.title, isSubtask: false })}
                        >
                          拒绝任务
                        </Button>
                      </>
                    )}
                    {canCreate && detail.status === 'unassigned' && isAssigner && !detail.archived_at && (
                      <Button variant="primary" onClick={() => setAssignVisible(true)}>
                        指派执行人
                      </Button>
                    )}
                    {canEditTask && <Button onClick={() => setEditVisible(true)}>编辑任务</Button>}
                    {canComplete && detail.status === 'in_progress' && isAssignee && (
                      <Button
                        className="dt-task-btn-success"
                        loading={busy}
                        onClick={() => void act('complete')}
                      >
                        标记完成
                      </Button>
                    )}
                    {canCreate && detail.status === 'rejected' && isAssigner && !detail.archived_at && (
                      <Button variant="primary" onClick={() => setReassignVisible(true)}>
                        重新指派
                      </Button>
                    )}
                    {canArchive &&
                      isAssigner &&
                      !detail.archived_at &&
                      (detail.status === 'completed' || detail.status === 'rejected') && (
                        <Button loading={busy} onClick={() => void act('archive')}>
                          归档
                        </Button>
                      )}
                  </>
                )}
                {detail.deleted_at && canArchive && isAssigner && !detail.archived_at && (
                  <Button loading={busy} onClick={() => void act('archive')}>
                    归档
                  </Button>
                )}
              </div>
            </div>

            {/* 子任务不允许嵌套：子任务自身详情不展示子任务列表组件。 */}
            {!isSubtask && (hasSubtasks || canManageSubtasks || canEditProgress) && (
              <div className="dt-task-subtask-card">
                <div className="dt-task-subtask-head">
                  <h3>子任务</h3>
                  <span className="count dt-mono">
                    {doneCount}/{detail.subtask_total}
                  </span>
                  <span className="dt-task-grow" />
                  <div className="dt-task-progress dt-task-subtask-progress">
                    <span className={`bar${detail.progress === 100 ? ' is-ok' : ''}`}>
                      <i style={{ width: `${detail.progress}%` }} />
                    </span>
                    <span className="pv dt-mono">{detail.progress}%</span>
                  </div>
                  {canManageSubtasks && (
                    <Button size="sm" onClick={() => setSubtaskVisible(true)}>
                      新增子任务
                    </Button>
                  )}
                </div>
                <div className="dt-task-subtask-table">
                  <DataTable<TaskItem>
                    columns={subtaskColumns}
                    data={subtasks}
                    rowKey={(row) => row.id}
                    emptyText="暂无子任务"
                  />
                </div>
              </div>
            )}

            <div className="dt-task-detail-grid">
              <div className="dt-task-detail-main">
                {detail.description && (
                  <div className="dt-task-desc" dangerouslySetInnerHTML={{ __html: detail.description }} />
                )}

                {(taskFiles.length > 0 || canEditProgress) && (
                  <div className="dt-task-file-card">
                    <div className="dt-task-file-head">
                      <h3>任务附件</h3>
                      <span className="count dt-mono">{taskFiles.length}</span>
                      <span className="dt-task-grow" />
                      {canEditProgress && (
                        <Button size="sm" onClick={openFileDialog}>
                          上传附件
                        </Button>
                      )}
                    </div>
                    {taskFiles.map((file) => (
                      <div key={file.id} className="dt-task-file-row">
                        <span className="fname">{file.file_name}</span>
                        <span className="size dt-mono">{formatSizeShort(file.size)}</span>
                        <span className="uploader dt-mono">{shortDate(file.created_at)}</span>
                        <span className="dt-task-file-actions">
                          <Button
                            variant="link"
                            size="sm"
                            onClick={() => void download(file.id, file.file_name)}
                          >
                            下载
                          </Button>
                          {canEditProgress && (
                            <Button
                              variant="link"
                              size="sm"
                              className="dt-task-link-danger"
                              onClick={() => void removeTaskFile(file)}
                            >
                              删除
                            </Button>
                          )}
                        </span>
                      </div>
                    ))}
                    {!taskFiles.length && <div className="dt-task-empty">暂无附件</div>}
                  </div>
                )}

                <div className="dt-task-timeline">
                  {logs.map((log) => (
                    <div key={log.id} className={`dt-task-tl ${tlClass(log)}`}>
                      <div className="dt-task-tl-th">
                        <span>{KIND_TEXT[log.kind] || log.kind}</span>
                        {log.author_name && <span className="dt-task-tl-author">{log.author_name}</span>}
                        <span className="dt-task-tl-tm">{formatDateTime(log.created_at)}</span>
                        {editingLogId !== log.id &&
                          canProgress &&
                          log.author_id === me &&
                          !detail.archived_at &&
                          !detail.deleted_at &&
                          (log.kind === 'comment' || log.kind === 'report') && (
                            <Button variant="link" size="sm" onClick={() => openLogEdit(log)}>
                              编辑
                            </Button>
                          )}
                      </div>
                      {editingLogId === log.id ? (
                        <div className="dt-task-log-inline-edit">
                          <RichTextEditor value={editLogHtml} onChange={setEditLogHtml} />
                          <div className="dt-task-log-inline-actions">
                            <span className="dt-task-grow" />
                            <Button size="sm" onClick={cancelLogEdit}>
                              取消
                            </Button>
                            <Button
                              size="sm"
                              variant="primary"
                              loading={busy}
                              onClick={() => void saveLogEdit()}
                            >
                              保存
                            </Button>
                          </div>
                        </div>
                      ) : log.content ? (
                        <div className="dt-task-tl-tb" dangerouslySetInnerHTML={{ __html: log.content }} />
                      ) : null}
                      {log.progress !== null && (
                        <div className="dt-task-tl-tb dt-mono">进度更新至 {log.progress}%</div>
                      )}
                      {log.extra && log.extra.reason ? (
                        <div className="dt-task-tl-tb">拒绝理由：{String(log.extra.reason)}</div>
                      ) : null}
                      {attachments
                        .filter((f) => f.progress_log_id === log.id)
                        .map((file) => (
                          <div key={file.id}>
                            <button
                              type="button"
                              className="dt-task-att"
                              onClick={() => void download(file.id, file.file_name)}
                            >
                              评论附件 · {file.file_name}
                            </button>
                          </div>
                        ))}
                    </div>
                  ))}
                  {!logs.length && <div className="dt-task-empty">暂无进展记录</div>}
                </div>

                {canEditProgress && (
                  <div className="dt-task-editor">
                    <RichTextEditor value={editorHtml} onChange={setEditorHtml} />
                    <div className="dt-task-efoot">
                      {!hasSubtasks && (
                        <>
                          <span className="dt-task-efoot-label">进度</span>
                          <NumberInput
                            value={progressInput}
                            min={0}
                            max={100}
                            width={110}
                            onChange={(value) => setProgressInput(value ?? 0)}
                          />
                        </>
                      )}
                      <span className="dt-task-efoot-label">汇报周期（天）</span>
                      <NumberInput
                        value={reportCycle ?? undefined}
                        min={1}
                        max={365}
                        width={110}
                        onChange={(value) => setReportCycle(value)}
                      />
                      <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        style={{ display: 'none' }}
                        onChange={onFiles}
                      />
                      <Button onClick={() => fileInputRef.current?.click()}>
                        附件{pendingFiles.length ? `（${pendingFiles.length}）` : ''}
                      </Button>
                      <span className="dt-task-grow" />
                      {!hasSubtasks && (
                        <Button loading={busy} onClick={() => void submitProgress('progress')}>
                          仅更新进度
                        </Button>
                      )}
                      <Button loading={busy} onClick={() => void submitProgress('report')}>
                        阶段汇报
                      </Button>
                      <Button variant="primary" loading={busy} onClick={() => void submitProgress('comment')}>
                        提交评论
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              <aside className="dt-task-detail-side">
                <div className="dt-task-fld">
                  <div className="k">截止日期</div>
                  <div className={`v${detail.overdue ? ' dt-task-overdue' : ''}`}>
                    {formatDateTime(detail.due_at)}
                  </div>
                </div>
                <div className="dt-task-fld">
                  <div className="k">
                    当前进度 {hasSubtasks && <span className="dt-task-lock-tag">自动计算</span>}
                  </div>
                  <div className="v dt-mono">
                    {detail.progress}%{hasSubtasks ? ` · ${doneCount}/${detail.subtask_total}` : ''}
                  </div>
                </div>
                {isSubtask && (
                  <div className="dt-task-fld">
                    <div className="k">父任务</div>
                    <div className="v">
                      <button type="button" className="dt-task-ln" onClick={openParent}>
                        {detail.parent_title || parentDetail?.title || '父任务'}
                      </button>
                    </div>
                  </div>
                )}
                {isSubtask && parentDetail && (
                  <div className="dt-task-fld">
                    <div className="k">父任务进度</div>
                    <div className="v dt-mono">{parentDetail.progress}%</div>
                  </div>
                )}
                <div className="dt-task-fld">
                  <div className="k">所属部门</div>
                  <div className="v">{detail.dept_name || '—'}</div>
                </div>
                {detail.team_name && (
                  <div className="dt-task-fld">
                    <div className="k">所属团队</div>
                    <div className="v">{detail.team_name}</div>
                  </div>
                )}
                <div className="dt-task-fld">
                  <div className="k">汇报周期</div>
                  <div className="v">
                    {detail.report_cycle_days ? `${detail.report_cycle_days} 天` : '未设置'}
                  </div>
                </div>
                <div className="dt-task-fld">
                  <div className="k">接受时间</div>
                  <div className="v">{formatDateTime(detail.accepted_at)}</div>
                </div>
                <div className="dt-task-fld">
                  <div className="k">完成时间</div>
                  <div className="v">{formatDateTime(detail.completed_at)}</div>
                </div>
                {detail.reject_reason && (
                  <div className="dt-task-fld">
                    <div className="k">拒绝理由</div>
                    <div className="v dt-task-overdue">{detail.reject_reason}</div>
                  </div>
                )}
                <div className="dt-task-fld">
                  <div className="k">标签</div>
                  <div className="v">
                    {detail.tags?.length
                      ? detail.tags.map((tag) => (
                          <span key={tag} className="dt-task-tag">
                            {tag}
                          </span>
                        ))
                      : '—'}
                  </div>
                </div>
              </aside>
            </div>
          </div>
        )}
      </PagePanel>

      <ModalDialog
        open={Boolean(rejectTarget)}
        title={rejectTarget?.isSubtask ? '拒绝子任务' : '拒绝任务'}
        width={460}
        onClose={() => setRejectTarget(null)}
        onOk={() => void submitReject()}
        okText="确认拒绝"
        loading={rejecting}
      >
        <FormField label="拒绝理由（必填）">
          <TextArea
            rows={4}
            value={rejectReason}
            placeholder={
              rejectTarget?.isSubtask
                ? `请填写拒绝理由（子任务「${rejectTarget.title}」将退回指派人）`
                : '请填写拒绝原因，任务将退回指派人'
            }
            onChange={setRejectReason}
          />
        </FormField>
      </ModalDialog>

      <TaskReassignDialog
        open={assignVisible}
        mode="assign"
        task={detail}
        onClose={() => setAssignVisible(false)}
        onDone={() => void load()}
      />
      <TaskReassignDialog
        open={reassignVisible}
        task={detail}
        onClose={() => setReassignVisible(false)}
        onDone={() => void load()}
      />
      <TaskReassignDialog
        open={Boolean(subtaskAssignTarget)}
        mode="assign"
        task={subtaskAssignTarget}
        onClose={() => setSubtaskAssignTarget(null)}
        onDone={() => void load()}
      />
      <TaskReassignDialog
        open={Boolean(subtaskReassignTarget)}
        task={subtaskReassignTarget}
        onClose={() => setSubtaskReassignTarget(null)}
        onDone={() => void load()}
      />

      <TaskFormDialog
        open={subtaskVisible}
        mode="subtask"
        parentTaskId={taskId}
        members={members}
        onClose={() => setSubtaskVisible(false)}
        onSaved={() => void load()}
      />
      <TaskFormDialog
        open={editVisible}
        mode="edit"
        task={detail}
        members={members}
        onClose={() => setEditVisible(false)}
        onSaved={() => void load()}
      />
      <TaskFormDialog
        open={Boolean(subtaskEditTarget)}
        mode="edit"
        task={subtaskEditTarget}
        members={members}
        onClose={() => setSubtaskEditTarget(null)}
        onSaved={() => void load()}
      />

      <ModalDialog
        open={fileVisible}
        title="任务附件"
        width={520}
        onClose={() => setFileVisible(false)}
        onOk={() => void uploadTaskFiles()}
        okText="完成"
        loading={busy}
      >
        <input
          ref={taskFileInputRef}
          type="file"
          multiple
          style={{ display: 'none' }}
          onChange={onTaskFiles}
        />
        <Button onClick={() => taskFileInputRef.current?.click()}>选择文件</Button>
        <span className="dt-task-file-hint">图片 / PDF / 常见文档，单个不超过 20MB</span>
        <div className="dt-task-file-pending">
          {pendingTaskFiles.map((file) => (
            <div key={file.name} className="dt-task-file-row">
              <span className="fname">{file.name}</span>
              <span className="size dt-mono">{formatSizeShort(file.size)}</span>
            </div>
          ))}
          {!pendingTaskFiles.length && <div className="dt-task-empty">尚未选择文件</div>}
        </div>
      </ModalDialog>
    </>
  )
}
