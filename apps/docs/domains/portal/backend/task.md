# 门户后端 · 任务管理域（task）

> 代码位置：`rust-backends/portal-api/src/app/task/`

## 这个域解决什么问题

任务域是门户端的核心业务：部门内把工作拆成任务指派给执行人，执行人接纳、汇报进展、上传附件、完成归档，管理者看仪表盘与负载趋势，系统自动推送临期/逾期/阶段汇报提醒。典型场景：

- **派活与子任务**：主管创建任务并指派执行人（可多选执行人），或拆出一层子任务由不同人协作；
- **进展反馈**：执行人写评论、阶段汇报、调整进度、修改截止日期，所有变更留痕在进展记录表；
- **完成与归档**：完成后自动同步父任务进度，归档时级联处理未归档子任务；软删任务仍在列表以删除线展示；
- **消息中心**：指派、接纳、拒绝、评论、汇报、完成、临期、逾期、归档都会生成站内通知；
- **仪表盘**：按部门统计待办/进行中/我创建的进行中/逾期任务、成员负载、趋势与风险任务。

## 核心原理

### 1. 状态机与指派模型

```text
未指派 (assignee_id = NULL)
   │ assign / create 指定执行人
   ▼
pending（待接纳）
   ├─ accept  → in_progress（接纳，写 accepted_at）
   ├─ reject  → rejected（拒绝，必填 reject_reason，通知指派人）
   └─ reassign → 更换执行人并重置为 pending，清原子执行人
in_progress
   ├─ update_progress / 阶段汇报 → 仍为 in_progress（或达 100% 时提示完成）
   └─ complete → completed（写 completed_at，进度 100%）
completed / archived（archived_at 非空，退出活跃统计）
```

数据库 `status` 枚举为 `pending / in_progress / completed / rejected`；「未指派」由 `assignee_id IS NULL` 表达，不是独立状态值。除主执行人列 `assignee_id` 外，`portal_task_assignees` 支持**一对多执行人**；关联表为空时调度器与部分查询回退到 `assignee_id`，兼容历史数据。

### 2. 父子任务与进度联动

子任务通过 `portal_task_tasks.parent_task_id` 指向父任务，**仅支持一层**（不允许孙任务）。父任务进度 = 完成子任务数 / 未归档未软删子任务数（见 `service.rs::subtask_progress`）；子任务状态或进展变化时，`sync_subtask_progress` 重新计算并写入父任务，同时写一条进展日志通知父任务执行人。父任务归档时 `archive_children` / `complete_and_archive_children` 级联处理子任务；删除父任务会清理子任务执行人关联。

### 3. 部门隔离与数据范围

`portal_task_tasks.dept_id` 是**严格同部门隔离**字段：任务的创建、查询、详情与操作都会经 `check_same_dept` / `check_assignable_all` / `can_access_task` 校验当前用户部门与任务部门一致；虚拟团队视图（`is_team_view`）按 `team_id` 放宽访问范围。`data_scope` 的 `self / team / dept / tenant` 由身份域计算，任务列表查询在 SQL 层追加可见执行人条件（`push_task_filters`）。

### 4. 富文本安全与附件存储

- 任务描述与进展记录支持富文本，`service.rs::sanitize_html` 用标签白名单过滤脚本/事件属性，只允许安全样式（如 `text-align`）与内联图片 data URI；`is_allowed_attachment_mime` 限制附件 MIME。
- 附件有两条路径：新版走统一文件模块（`portal_file_files.id` 非空，按 `file_key` 存储），旧版是任务域本地附件（`upload_root() + file_key`）。`portal_task_attachments.progress_log_id` 非空表示评论附件，NULL 表示任务级附件；下载接口做租户与权限校验。

### 5. 站内通知与定时调度器

`repository.rs::notify` 与 `notify_dedup` 写入 `portal_task_notifications`，去重键形如 `{kind}:{task_id}:{日期}`，由 `NOT EXISTS` 保证同日同任务同类型只发一次。`scheduler.rs::spawn_scheduler` 在 `main.rs` 启动时拉起，用 `tokio::interval` 每 10 分钟扫描（`TASK_SCHEDULER_MINUTES` 可配，启动立即跑一次补发）：

| 提醒类型 | 触发条件 | 去重日期 |
|---|---|---|
| `due_soon` | 截止前 `TASK_DUE_SOON_DAYS`（默认 1 天） | 截止日当天 |
| `overdue` | 截止日次日起每天最多 1 条 | 当日 |
| 汇报到期 | 超过 `report_cycle_days` 未汇报 | 当日 |

单轮扫描中某一类失败只记日志，不影响下一轮与其他类型。

### 6. 仪表盘聚合

`dashboard` 按当前用户部门用 `count_where` 统计待办、进行中、我创建的进行中、逾期、风险任务，再叠加 `team_load`（成员负载：总数/完成/逾期）、`trend`（按时间桶统计新建/完成/逾期）与 `risk_tasks`（长期无进展预警）。所有统计均排除 `archived_at IS NOT NULL` 与软删任务。

### 7. 与虚拟团队的解耦钩子

`mod.rs::register_team_hooks` 在路由装配时向 `team` 域注册删除钩子：**团队被删除时仅清空任务上的 `team_id`，任务本身保留**。任务域单向依赖团队域，团队域不感知任务表。

## 模块清单

| 文件 | 职责 |
|---|---|
| `mod.rs` | 域声明、导出与 `register_team_hooks()` |
| `routes.rs` | 23 条路由：仪表盘/选项、任务 CRUD、指派/接纳/拒绝/改派、进展/日志/截止日/字段更新、完成/归档/删除、子任务、附件、通知 |
| `model.rs` | 数据库行模型：`TaskRow`、`LogRow`、`AttachmentRow`、`NotificationRow`、`UserRow` 与聚合行 `CountRow`/`LoadRow`/`TrendRow`；特别暴露 `deleted_at` 供列表展示删除线 |
| `dto.rs` | 请求/响应结构、`fmt_time`、`parse_tags`（标签 JSON 数组） |
| `service.rs` | 纯逻辑与校验：`guard`、`require_dept`、`check_same_dept`、`check_assignable_all`、`validate_due_date_change`、`validate_progress`、`sanitize_html`、`store_attachment` / `attachment_path`、`task_out`、`subtask_progress`、各类输出组装 |
| `repository.rs` | 1551 行 SQLx 仓储：任务/执行人/日志/附件/通知全部读写、父子级联、仪表盘聚合、筛选条件构造 `push_task_filters` / `push_notif_filters` |
| `handler.rs` | 1653 行业务编排：每个操作的权限、状态迁移、日志留痕、通知发送与父任务进度同步 |
| `scheduler.rs` | 定时通知调度器：三类提醒扫描、幂等去重、启动补发 |
| `tests.rs` | 状态机、进度联动、HTML 清洗、筛选与附件路径单测 |

## 数据库表设计

### `portal_task_tasks` — 任务主表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `tenant_id` / `dept_id` | varchar(36) | 主键、租户、所属部门（严格同部门隔离） |
| `team_id` | varchar(36) NULL | 所属虚拟团队；团队删除时置 NULL |
| `parent_task_id` | varchar(36) NULL | 父任务 ID，仅一层子任务 |
| `assigner_id` / `assignee_id` | varchar(36) | 指派人；主执行人（NULL = 待指派） |
| `title` / `description` | varchar(200) / text | 标题与富文本描述（白名单过滤后） |
| `status` / `progress` / `priority` | varchar / int | `pending/in_progress/completed/rejected`、0~100、`high/medium/low` |
| `tags` | text | 标签 JSON 数组 |
| `due_at` / `accepted_at` / `completed_at` / `rejected_at` / `reject_reason` | — | 截止、接纳、完成、拒绝时间与拒绝理由 |
| `report_cycle_days` / `last_progress_at` | int / datetime | 阶段汇报周期与最近进展时间（预警用） |
| `archived_at` / `deleted_at` | datetime NULL | 归档与软删时间 |
| `vk_id` | varchar(36) NULL | ID 虚拟唯一键（软删后置 NULL） |
| `created_at` / `updated_at` | datetime | 时间戳 |

索引：`ix_task_tenant_dept_status`、`ix_task_parent(tenant_id,parent_task_id)`、`idx_task_tenant_team`、`ix_task_assignee_status`、`ix_portal_task_tasks_{due_at,status,dept_id,assignee_id,assigner_id}`、`PRIMARY(id)`。

### `portal_task_assignees` — 任务执行人关联表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `tenant_id` / `task_id` / `user_id` | varchar | UUID、租户、任务、全局用户 ID |
| `created_at` / `updated_at` / `deleted_at` / `vk_id` / `vk_task_user` | — | 时间戳、软删与「租户+任务+用户」虚拟唯一键 |

索引：`uq_task_assignee_vk_task_user(vk_task_user) UNIQUE`、`ix_task_assignee_task_user`、`ix_portal_task_assignees_{task_id,user_id,tenant_id}`。设计要点：任务与执行人多对多，虚拟唯一键支持软删后重新指派同一人。

### `portal_task_progress_logs` — 任务进展记录表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `tenant_id` / `task_id` / `author_id` | varchar(36) | 主键、租户、任务、操作人 |
| `type` | varchar(20) | `comment` / `report` / `progress` / `status` |
| `content` | mediumtext NULL | 富文本内容（白名单过滤后） |
| `progress` | int NULL | 变更后的进度百分比 |
| `extra` | text NULL | 扩展 JSON（状态迁移前后、附件引用） |
| `created_at` / `updated_at` / `deleted_at` / `vk_id` | — | 时间戳与软删 |

索引：`ix_task_log_task_time(tenant_id,task_id,created_at)`、`ix_portal_task_progress_logs_{task_id,tenant_id}`。

### `portal_task_attachments` — 任务附件表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `tenant_id` / `task_id` | varchar(36) | 主键、租户、任务 |
| `progress_log_id` | varchar(36) NULL | 所属进展记录；NULL = 任务级附件 |
| `file_key` / `file_id` | varchar | 存储相对路径；`portal_file_files.id`（NULL 表示旧版本地附件） |
| `file_name` / `size` / `mime` / `uploader_id` | — | 原始文件名、字节数、MIME、上传者 |
| `created_at` / `updated_at` / `deleted_at` / `vk_id` | — | 时间戳与软删 |

索引：`idx_portal_task_attachments_file_id`、`ix_portal_task_attachments_{task_id,progress_log_id,tenant_id}`。

### `portal_task_notifications` — 站内通知消息表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `tenant_id` / `user_id` | varchar(36) | 主键、租户、接收人 |
| `type` | varchar(30) | `assigned/accepted/rejected/commented/report/completed/due_soon/overdue/archived` |
| `title` / `payload` | varchar(200) / text | 摘要与扩展 JSON（必含 `task_id` 与去重键） |
| `read_at` | datetime NULL | NULL = 未读 |
| `created_at` / `updated_at` / `deleted_at` / `vk_id` | — | 时间戳与软删 |

索引：`ix_notif_unread(tenant_id,user_id,read_at,created_at)` 支撑未读数与未读列表查询。

## 接口清单

| 分组 | 路径 | 说明 |
|---|---|---|
| 概览 | `GET /tasks/dashboard`、`GET /tasks/options` | 仪表盘统计、筛选下拉选项 |
| 任务 | `GET/POST /tasks`、`GET/DELETE /tasks/{task_id}` | 列表（含软删删除线）、详情、创建、软删除 |
| 流转 | `POST /tasks/{task_id}/assign`、`accept`、`reject`、`reassign`、`complete`、`archive` | 指派/接纳/拒绝/改派/完成/归档与通知联动 |
| 进展 | `POST /tasks/{task_id}/progress`、`/logs/{log_id}/update`、`/due-date`、`/update` | 进度、日志编辑、截止日、字段批量更新 |
| 子任务 | `GET/POST /tasks/{task_id}/subtasks` | 子任务列表与创建（一层） |
| 附件 | `GET /tasks/attachments/{attachment_id}/download`、`POST /tasks/{task_id}/files`、`DELETE /tasks/{task_id}/files/{file_id}` | 附件下载、上传与移除 |
| 通知 | `GET /notifications`、`GET /notifications/unread-count`、`POST /notifications/read` | 消息列表、未读数、标记已读 |

## 与前端和其他域的协作

- 门户前端 `portal-task` 包的任务列表、任务详情、任务表单、仪表盘、消息中心页面调用本域接口；`portal-file` 为新版附件提供统一存储。
- `report` 域读取本域任务、日志与执行数据做统计与匿名化报告；`team` 域通过钩子删除时清空 `team_id`；`identity` 域提供部门、成员与 `data_scope` 计算。

## 常见坑与扩展指引

1. 任务严格按 `dept_id` 同部门隔离，新增任务入口必须保证 `dept_id` 来自当前用户部门，不能由客户端任意指定。
2. 任何改变子任务完成状态或进度的操作都要调用 `sync_subtask_progress`，否则父任务进度会滞后。
3. 富文本必须经 `sanitize_html` 后再入库；附件 MIME 与路径穿越校验不可跳过。
4. 调度器去重键依赖 `payload` 中的 `{kind}:{task_id}:{日期}`，新增提醒类型时沿用 `notify_dedup`。
5. 软删任务仍出现在列表（删除线），统计查询必须显式排除 `deleted_at IS NOT NULL`。
