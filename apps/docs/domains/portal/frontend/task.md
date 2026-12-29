# 门户前端 · 任务工作台包（portal-task）

> 代码位置：`dovetail-dev/packages/portal-task/`

## 这个包解决什么问题

门户端最核心的业务包，承载「任务仪表盘、任务列表与详情、消息中心、报告生成、报告模板」五个菜单页面和一个非菜单详情页。对应后端 [任务管理域](/domains/portal/backend/task)、[报告生成域](/domains/portal/backend/report) 与 [通知调度](/domains/portal/backend/task)。

## 装配契约（manifest.ts）

```text
views:
  task:dashboard:view    → TaskDashboardPage
  task:list:view         → TaskListPage
  notification:view      → NotificationPage
  report:view            → ReportPage
  report-template:view   → ReportTemplatePage
mounts:
  key: 'task:detail', under: 'task:list:view', path: 'detail/:taskId',
  component: TaskDetailPage, title: '任务详情', fallbackPath: 'task/detail/:taskId'
```

详情页不写死绝对 URL：通过 `utils/menu-path.ts` 的 `findMenuPath(menus, 'task:list:view')` + `taskDetailPath(menus, taskId)` 从后端下发菜单动态拼接，菜单缺失时用 `fallbackPath`。`pages` 数组供菜单管理页的「页面权限点」下拉选择。

## 模块清单

| 文件 | 职责 |
|---|---|
| `manifest.ts` | 装配清单：5 个 `views`、1 个 `mounts`、5 条 `pages`、权限码数组 |
| `types.ts` | 任务、执行人、进展日志、附件、通知、仪表盘、报告、模板等全部 DTO 类型 |
| `components/`、`hooks/`、`utils/`、`api/` | 公共组件与工具`Pager`、`TotalHint`、`SearchTail`、`errorMessage`、`useRowSelection`、状态/优先级文案与样式、`assigneeLabel`、`dueLabel`、`isAssigneeOf`、`findMenuPath`/`taskDetailPath`/`reportPagePath` |
| `pages/task-list/TaskListPage.tsx` | 任务列表（752 行）：筛选、分页、软删删除线、创建/指派/接纳/拒绝/改派/进展/完成/归档等快捷操作 |
| `pages/task-detail/TaskDetailPage.tsx` | 任务详情（1074 行）：任务信息、子任务列表、时间线式进展日志、评论/阶段汇报、附件上传下载、操作菜单 |
| `components/TaskFormDialog.tsx` | 新建/编辑任务弹窗：标题、描述（富文本）、优先级、标签、截止日、多执行人、子任务归属 |
| `components/TaskReassignDialog.tsx` | 改派弹窗：对比原执行人集合，提交新执行人并填写原因 |
| `components/RichTextEditor.tsx` | 富文本编辑器：图片压缩后转 data URI、粘贴与上传处理、空内容判定（后端 `sanitize_html` 白名单过滤） |
| `pages/task-dashboard/TaskDashboardPage.tsx` | 任务仪表盘：统计卡、成员负载、趋势图与风险任务（长期无进展/逾期预警） |
| `pages/notification/NotificationPage.tsx` | 消息中心：按类型展示指派/接纳/拒绝/评论/汇报/临期/逾期/归档通知，支持单条与全部已读 |
| `pages/report/ReportPage.tsx` | 报告生成（852 行）：范围/周期/输入粒度/模板/格式/模型选择、生成提交、队列状态每 4 秒轮询、重生成、md/html/docx 下载 |
| `pages/report-template/ReportTemplatePage.tsx` | 报告模板管理：预置/租户/个人模板、md/html/docx 上传、变量清单与预览 |
| `styles/task.css` | `dt-task-` 前缀样式，引用 `var(--dovetail-*)` |
| `views.tsx` / `index.ts` | 导出六个页面组件与类型 |

## 按钮权限矩阵

所有按钮均通过 `auth.hasPermission(...)` 控制显隐（权限码与后端菜单权限点一致）：

| 权限码 | 作用 |
|---|---|
| `task:create` | 新建任务、创建子任务 |
| `task:accept` / `task:progress` / `task:complete` / `task:archive` | 接纳、更新进展/汇报、完成、归档 |
| `task:assign` / `task:reassign` / `task:delete` | 指派、改派、删除（列表与详情） |
| `notification:read` | 标记消息已读 |
| `report:generate` / `report:delete` / `report:regenerate` / `report:download` | 报告生成与维护 |
| `report-template:create` / `update` / `delete` | 模板维护；`system:model-config:view` 判定管理员可见模型配置入口 |

## 关键交互流程

### 1. 任务列表与详情

- 列表调用 `GET api/v1/tasks`（含筛选、分页、`include_deleted`），软删任务以删除线展示；行操作按状态与权限动态呈现；
- 点击任务经 `taskDetailPath` 进入详情；详情调用 `GET api/v1/tasks/{task_id}` 与进展/附件数据，支持评论、阶段汇报、进度修改、截止日修改、字段更新、附件上传（先传文件模块再关联 `POST /tasks/{task_id}/files` 携 `file_id`）与下载（`api.getBlob` + 附件下载接口）；
- 子任务通过 `/tasks/{task_id}/subtasks` 创建与查询，仅一层；子任务变化后父任务进度由后端自动同步。

### 2. 报告生成与轮询

`ReportPage` 在提交生成后启动 `setInterval(..., 4000)` 轮询 `/reports`，当列表中不再有 `queued` / `running` 记录时自动停止轮询并提示完成/失败（对应后端 [报告生成域](/domains/portal/backend/report) 的异步编排）。下载通过 `api.getBlob('api/v1/reports/{id}/download', { format })` 支持 md/html/docx，PDF 由浏览器打印生成。

### 3. 富文本与附件

`RichTextEditor` 对插入图片先做压缩再转 data URI（后端 `sanitize_html` 允许内联图片 data URI）；`hasMeaningfulContent` 避免空评论提交。`TaskFormDialog` 与 `TaskReassignDialog` 用 `sameSet` / `originalAssigneeIds` 对比执行人集合，避免无变化提交。

## 与后端的对应

| 前端能力 | 后端来源 |
|---|---|
| 任务、子任务、进展、附件、消息、仪表盘 | [任务管理域](/domains/portal/backend/task)（`portal_task_*`） |
| 报告生成、模板、模型配置 | [报告生成域](/domains/portal/backend/report)（`portal_task_report_*`、`portal_system_model_configs`） |
| 附件上传复用 | [文件管理域](/domains/portal/backend/file)（`portal_file_files`） |
| 菜单路径与权限码 | [身份与权限域](/domains/portal/backend/identity) |

## 常见坑与扩展指引

1. 详情页是非菜单子页，`mounts.under` 指向 `task:list:view`；如果菜单路径变化，必须靠 `findMenuPath` 动态拼接而非硬编码。
2. 轮询必须清理定时器（组件卸载或终态时 `clearInterval`），否则切换页签后仍会发请求。
3. 新增按钮权限时同时登记后端权限目录与 `manifest.permissions`，否则菜单管理页无法配置该按钮权限。
4. 富文本提交前依赖后端 `sanitize_html` 白名单，前端压缩图片只解决体积，不承担安全过滤职责。
