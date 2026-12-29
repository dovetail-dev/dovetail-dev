import { useDovetail } from '@dovetail-dev/core'
import { ModalDialog, SelectInput, formatDateTime } from '@dovetail-dev/ui'
import { useEffect, useMemo, useState } from 'react'
import { PRIORITY_TEXT } from '../utils/constants'
import { errorMessage } from '../utils/format'
import { fetchMemberOptions, fetchMyTeams } from '../api/tasks'
import type { MemberOption, TaskItem, TeamBrief } from '../types'

function originalAssigneeIds(task: TaskItem): string[] {
  return task.assignee_ids?.length ? task.assignee_ids : task.assignee_id ? [task.assignee_id] : []
}

/** 指派 / 重新指派弹窗（对齐旧版 TaskReassignDialog） */
export function TaskReassignDialog({
  open,
  mode = 'reassign',
  task,
  onClose,
  onDone,
}: {
  open: boolean
  mode?: 'assign' | 'reassign'
  task: TaskItem | null
  onClose: () => void
  onDone?: (id: string) => void
}) {
  const { api, notify } = useDovetail()
  const [members, setMembers] = useState<MemberOption[]>([])
  const [myTeams, setMyTeams] = useState<TeamBrief[]>([])
  const [assigneeIds, setAssigneeIds] = useState<string[]>([])
  const [teamId, setTeamId] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const isAssign = mode === 'assign'
  const dialogTitle = isAssign ? '指派执行人' : '重新指派任务'
  const submitText = isAssign ? '确认指派' : '重新打开任务'
  const tipText = isAssign
    ? '任务内容保持原样，指派后回到「待接纳」并通知执行人；创建记录与全部历史保留。'
    : '任务内容保持原样，重新打开后回到「待接纳」；拒绝理由与全部进展记录会保留在时间线中。'

  /**
   * /tasks/options 返回同部门全部成员（含自己）；
   * 补入原执行人是为了兼容已被移出候选的历史执行人。
   */
  const assigneeOptions = useMemo(() => {
    const list = [...members]
    if (!isAssign && task) {
      for (const id of originalAssigneeIds(task)) {
        if (list.some((m) => m.id === id)) continue
        const name =
          task.assignees?.find((a) => a.id === id)?.name ||
          (id === task.assignee_id ? task.assignee_name : '')
        list.unshift({ id, name: name || '原执行人', username: '', dept_id: task.dept_id })
      }
    }
    return list.map((m) => ({
      label: m.source === 'team' ? `${m.name} · ${m.dept_name || '跨部门'}` : m.name,
      value: m.id,
    }))
  }, [members, isAssign, task])

  const plainDescription = useMemo(() => (task?.description ?? '').replace(/<[^>]+>/g, '').trim(), [task])

  useEffect(() => {
    if (!open || !task) return
    setAssigneeIds(isAssign ? [] : originalAssigneeIds(task))
    setTeamId(isAssign ? '' : (task.team_id ?? ''))
    let alive = true
    if (!members.length) {
      fetchMemberOptions(api)
        .then((items) => {
          if (alive) setMembers(items)
        })
        .catch(() => {})
    }
    fetchMyTeams(api)
      .then((items) => {
        if (alive) setMyTeams(items)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const submit = async () => {
    if (!task || !assigneeIds.length) {
      notify('请选择执行人', 'warning')
      return
    }
    setSubmitting(true)
    try {
      if (isAssign) {
        await api.post(`api/v1/tasks/${task.id}/assign`, {
          assignee_ids: assigneeIds,
          ...(teamId ? { team_id: teamId } : {}),
        })
        notify('已指派执行人，任务进入待接纳', 'success')
        onDone?.(task.id)
      } else {
        await api.post(`api/v1/tasks/${task.id}/reassign`, {
          assignee_ids: assigneeIds,
          ...(teamId ? { team_id: teamId } : {}),
        })
        notify('已重新指派，原任务已重新打开', 'success')
        onDone?.(task.id)
      }
      onClose()
    } catch (err) {
      notify(errorMessage(err), 'error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <ModalDialog
      open={open}
      title={dialogTitle}
      width={560}
      onClose={onClose}
      onOk={submit}
      okText={submitText}
      loading={submitting}
    >
      {task && (
        <div className="dt-task-reassign">
          <div className="dt-task-fld">
            <div className="k">标题</div>
            <div className="v">{task.title}</div>
          </div>
          <div className="dt-task-fld">
            <div className="k">描述</div>
            <div className="v dt-task-muted">{plainDescription || '无'}</div>
          </div>
          <div className="dt-task-form-grid">
            <div className="dt-task-fld">
              <div className="k">优先级</div>
              <div className="v">{PRIORITY_TEXT[task.priority]}</div>
            </div>
            <div className="dt-task-fld">
              <div className="k">截止日期</div>
              <div className="v">{formatDateTime(task.due_at)}</div>
            </div>
          </div>
          <div className="dt-task-fld">
            <div className="k">标签</div>
            <div className="v">{task.tags?.length ? task.tags.join('、') : '无'}</div>
          </div>
          <div className="dt-task-fld">
            <div className="k">
              {isAssign
                ? '执行人（必选，可多选同部门或同团队成员）'
                : '执行人（可多选同部门或同团队成员，整体替换）'}
            </div>
            <SelectInput
              mode="multiple"
              showSearch
              width="100%"
              value={assigneeIds}
              options={assigneeOptions}
              placeholder="可多选同部门或同团队成员"
              onChange={(value) => setAssigneeIds((value as string[]) || [])}
            />
          </div>
          <div className="dt-task-fld">
            <div className="k">所属团队（选填）</div>
            <SelectInput
              width="100%"
              showSearch
              value={teamId}
              options={myTeams.map((t) => ({ label: t.name, value: t.id }))}
              placeholder="不归属虚拟团队"
              onChange={(value) => setTeamId((value as string) || '')}
            />
          </div>
          <div className="dt-task-form-tip">{tipText}</div>
        </div>
      )}
    </ModalDialog>
  )
}
