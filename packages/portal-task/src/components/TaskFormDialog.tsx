import { useDovetail } from '@dovetail-dev/core'
import { Button, FormField, ModalDialog, SelectInput, TextArea, TextInput } from '@dovetail-dev/ui'
import { useEffect, useMemo, useState } from 'react'
import { DateInput } from './DateInput'
import { DateTimeInput } from './DateTimeInput'
import { PRIORITY_OPTIONS } from '../utils/constants'
import { errorMessage } from '../utils/format'
import { fetchMemberOptions, fetchMyTeams } from '../api/tasks'
import type {
  MemberOption,
  TaskCreatePayload,
  TaskItem,
  TaskPriority,
  TaskUpdatePayload,
  TeamBrief,
} from '../types'

type Mode = 'create' | 'edit' | 'subtask'

interface TaskForm {
  title: string
  description: string
  assignee_ids: string[]
  priority: TaskPriority
  tags: string[]
  due_at: string
  team_id: string
}

const EMPTY_FORM: TaskForm = {
  title: '',
  description: '',
  assignee_ids: [],
  priority: 'medium',
  tags: [],
  due_at: '',
  team_id: '',
}

function sameSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false
  const sa = [...a].sort()
  const sb = [...b].sort()
  return sa.every((v, i) => v === sb[i])
}

function originalAssigneeIds(task: TaskItem): string[] {
  return task.assignee_ids?.length ? task.assignee_ids : task.assignee_id ? [task.assignee_id] : []
}

/**
 * 任务新建 / 编辑 / 子任务弹窗（对齐旧版 TaskFormDialog）：
 * 编辑时仅变化字段才提交更新与截止日期调整，无变化不调用后端。
 */
export function TaskFormDialog({
  open,
  mode,
  task,
  members,
  parentTaskId = '',
  onClose,
  onSaved,
}: {
  open: boolean
  mode: Mode
  task?: TaskItem | null
  members?: MemberOption[]
  parentTaskId?: string
  onClose: () => void
  onSaved: (id: string) => void
}) {
  const { api, notify } = useDovetail()
  const [form, setForm] = useState<TaskForm>(EMPTY_FORM)
  const [tagInput, setTagInput] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [fetchedMembers, setFetchedMembers] = useState<MemberOption[]>([])
  const [myTeams, setMyTeams] = useState<TeamBrief[]>([])

  const isEdit = mode === 'edit'
  const isSubtask = mode === 'subtask'
  const dialogTitle = isEdit ? '编辑任务' : isSubtask ? '新增子任务' : '新建任务'
  const requireAssignee = isEdit
  const submitText = isEdit
    ? '保存修改'
    : isSubtask
      ? '创建子任务'
      : form.assignee_ids.length
        ? '创建并指派'
        : '创建任务'
  const tipText = isEdit
    ? '仅有变化的字段会记入任务时间线并通知相关人员；截止日期留空表示取消。'
    : isSubtask
      ? '子任务与普通任务能力一致；仅支持一层，不可再拆分子任务。'
      : ''
  const assigneeLabel = requireAssignee ? '执行人（可多选共同执行）' : '执行人（选填，可多选共同执行）'
  const assigneePlaceholder = requireAssignee ? '请选择执行人' : '可留空，创建后再指派'

  /** 候选项：优先用外部传入，否则组件自取；编辑时补入原执行人兼容已移出候选的历史成员。 */
  const memberOptions = useMemo<MemberOption[]>(() => {
    const list = [...(members?.length ? members : fetchedMembers)]
    if (isEdit && task) {
      for (const id of originalAssigneeIds(task)) {
        if (list.some((m) => m.id === id)) continue
        const name =
          task.assignees?.find((a) => a.id === id)?.name ||
          (id === task.assignee_id ? task.assignee_name : '')
        list.unshift({ id, name: name || '原执行人', username: '', dept_id: task.dept_id })
      }
    }
    return list
  }, [members, fetchedMembers, isEdit, task])

  const assigneeOptions = useMemo(
    () =>
      memberOptions.map((m) => ({
        label: m.source === 'team' ? `${m.name} · ${m.dept_name || '跨部门'}` : m.name,
        value: m.id,
      })),
    [memberOptions],
  )

  const basicChanged = useMemo(() => {
    if (!isEdit || !task) return false
    return (
      form.title.trim() !== task.title ||
      form.description !== (task.description ?? '') ||
      form.priority !== task.priority ||
      !sameSet(form.assignee_ids, task.assignee_ids) ||
      !sameSet(form.tags, task.tags) ||
      form.team_id !== (task.team_id ?? '')
    )
  }, [isEdit, task, form])

  const dueChanged = useMemo(() => {
    if (!isEdit || !task) return false
    return (form.due_at || null) !== (task.due_at || null)
  }, [isEdit, task, form.due_at])

  const hasChange = !isEdit || basicChanged || dueChanged

  useEffect(() => {
    if (!open) return
    if (isEdit && task) {
      setForm({
        title: task.title,
        description: task.description ?? '',
        assignee_ids: originalAssigneeIds(task),
        priority: task.priority,
        tags: [...(task.tags ?? [])],
        due_at: task.due_at ?? '',
        team_id: task.team_id ?? '',
      })
    } else {
      setForm(EMPTY_FORM)
    }
    setTagInput('')

    let alive = true
    if (!members?.length && !fetchedMembers.length) {
      fetchMemberOptions(api)
        .then((items) => {
          if (alive) setFetchedMembers(items)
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

  const addTag = () => {
    const value = tagInput.trim()
    if (!value) return
    if (!form.tags.includes(value)) setForm((prev) => ({ ...prev, tags: [...prev.tags, value] }))
    setTagInput('')
  }

  const removeTag = (tag: string) => {
    setForm((prev) => ({ ...prev, tags: prev.tags.filter((t) => t !== tag) }))
  }

  const submit = async () => {
    const title = form.title.trim()
    if (!title) {
      notify('请填写任务标题', 'warning')
      return
    }
    if (requireAssignee && !form.assignee_ids.length) {
      notify('执行人不能为空，如需调整请至少选择一人', 'warning')
      return
    }
    if (isEdit && !hasChange) {
      notify('没有需要修改的字段', 'warning')
      return
    }
    setSubmitting(true)
    try {
      if (isEdit) {
        const target = task!
        if (basicChanged) {
          const payload: TaskUpdatePayload = {
            title,
            description: form.description || '',
            assignee_ids: [...form.assignee_ids],
            priority: form.priority,
            tags: [...form.tags],
            ...(form.team_id !== (target.team_id ?? '') ? { team_id: form.team_id } : {}),
          }
          await api.post(`api/v1/tasks/${target.id}/update`, payload)
        }
        if (dueChanged) {
          await api.post(`api/v1/tasks/${target.id}/due-date`, { due_at: form.due_at })
        }
        notify('任务已更新，变更已记入时间线', 'success')
        onSaved(target.id)
      } else {
        const payload: TaskCreatePayload = {
          title,
          description: form.description || undefined,
          assignee_ids: [...form.assignee_ids],
          priority: form.priority,
          tags: [...form.tags],
          due_at: form.due_at || undefined,
          team_id: form.team_id || undefined,
        }
        let id: string
        if (isSubtask) {
          const res = await api.post<{ id: string }>(`api/v1/tasks/${parentTaskId}/subtasks`, payload)
          id = res.id
          notify('子任务已创建', 'success')
        } else {
          const res = await api.post<{ id: string }>('api/v1/tasks', payload)
          id = res.id
          notify(form.assignee_ids.length ? '任务已创建并指派' : '任务已创建，待指派执行人', 'success')
        }
        onSaved(id)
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
      footer={
        <div className="dt-modal-footer">
          <Button onClick={onClose}>取消</Button>
          <Button variant="primary" loading={submitting} disabled={!hasChange} onClick={submit}>
            {submitText}
          </Button>
        </div>
      }
    >
      <FormField label="标题" required>
        <TextInput
          value={form.title}
          width="100%"
          onChange={(title) => setForm((prev) => ({ ...prev, title }))}
        />
      </FormField>
      <FormField label="描述">
        <TextArea
          rows={3}
          placeholder="任务说明"
          value={form.description}
          onChange={(description) => setForm((prev) => ({ ...prev, description }))}
        />
      </FormField>
      <FormField label={assigneeLabel}>
        <SelectInput
          mode="multiple"
          showSearch
          width="100%"
          value={form.assignee_ids}
          options={assigneeOptions}
          placeholder={assigneePlaceholder}
          onChange={(value) => setForm((prev) => ({ ...prev, assignee_ids: (value as string[]) || [] }))}
        />
      </FormField>
      <FormField label="所属团队（选填）">
        <SelectInput
          width="100%"
          showSearch
          value={form.team_id}
          options={myTeams.map((t) => ({ label: t.name, value: t.id }))}
          placeholder="不归属虚拟团队"
          onChange={(value) => setForm((prev) => ({ ...prev, team_id: (value as string) || '' }))}
        />
      </FormField>
      <div className="dt-task-form-grid">
        <FormField label="优先级">
          <SelectInput
            width="100%"
            value={form.priority}
            options={PRIORITY_OPTIONS}
            allowClear={false}
            onChange={(value) =>
              setForm((prev) => ({ ...prev, priority: ((value as string) || 'medium') as TaskPriority }))
            }
          />
        </FormField>
        <FormField label="截止日期">
          {isSubtask ? (
            <DateInput
              width="100%"
              value={form.due_at}
              onChange={(due_at) => setForm((prev) => ({ ...prev, due_at }))}
            />
          ) : (
            <DateTimeInput
              width="100%"
              value={form.due_at}
              onChange={(due_at) => setForm((prev) => ({ ...prev, due_at }))}
            />
          )}
        </FormField>
      </div>
      <FormField label="标签" hint="输入标签后按回车添加，可多次添加自定义标签">
        <div className="dt-task-tag-editor">
          {form.tags.map((tag) => (
            <span key={tag} className="dt-task-tag">
              {tag}
              <button type="button" title="移除标签" onClick={() => removeTag(tag)}>
                ×
              </button>
            </span>
          ))}
          <TextInput
            width={160}
            value={tagInput}
            placeholder="可输入自定义标签"
            onChange={setTagInput}
            onEnter={addTag}
          />
        </div>
      </FormField>
      {tipText && <div className="dt-task-form-tip">{tipText}</div>}
    </ModalDialog>
  )
}
