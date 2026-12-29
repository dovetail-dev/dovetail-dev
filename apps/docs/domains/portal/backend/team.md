# 门户后端 · 虚拟团队域（team）

> 代码位置：`rust-backends/portal-api/src/app/team/`

## 这个域解决什么问题

虚拟团队是**与部门正交的跨部门协作组织**：部门决定行政归属与 `dept` 数据范围，虚拟团队把不同部门的人临时聚到一起完成项目。使用场景：

- 项目负责人创建一个虚拟团队，从全租户可选用户中挑选成员，并指定团队所有者（owner）；
- 任务可以挂到 `team_id` 上，成员在团队视图里查看彼此的任务；角色的 `data_scope = team` 时也以团队成员集合作为可见数据范围；
- 所有者可以转移管理权，团队删除时只清空任务上的 `team_id` 引用，任务本身保留。

## 核心原理

### 1. 团队身份与成员关系

每个团队属于一个租户，有 `owner_id`（管理权）、`name`/`code`/`description`、`status`；成员关系存 `portal_system_team_members`（`team_id + user_id` 通过 `vk_team_user` 虚拟唯一，软删后可重新加入）。`service.rs` 提供 `team_ids_for_user`、`members_of_teams`、`shared_team_ids`、`is_team_member_or_owner`、`my_teams` 等能力，供任务域、身份域与数据范围过滤复用。

### 2. 权限与校验

`handler.rs::auth` 校验菜单权限码（团队列表/创建/编辑/删除），`validate_users` 确保所有成员 ID 属于当前租户且未软删，`ensure_unique` 校验团队名称/编码在租户内的唯一性；`update_members` 以整体替换方式维护成员集合，`transfer_team` 转移所有者。`available_users` 返回当前租户内可被选入团队的用户列表。

### 3. 与业务域的解耦钩子（关键设计）

`team/service.rs` 维护一个按名称注册的删除钩子表：`register_delete_hook(name, f)` 与 `run_delete_hooks(pool, tenant_id, team_id)`。**团队域不感知任何业务表**；任务域在 `app/mod.rs` 装配时通过 `task::register_team_hooks()` 注册清理逻辑：团队删除时执行 `UPDATE portal_task_tasks SET team_id=NULL WHERE tenant_id=? AND team_id=?`，任务数据完整保留。新增业务域引用团队时，应在自己的 `mod.rs` 注册钩子，而不是反过来改团队域代码。

### 4. 与 data_scope 的关系

角色数据范围中的 `team` 并非由部门推导，而是由团队成员 ID 集合提供（见 `common/src/app/tenant/data_scope.rs` 的注释与本域 `members_of_teams`）。业务域查询时先取团队成员，再按 `user_id IN (...)` 落实行级过滤。

## 模块清单

| 文件 | 职责 |
|---|---|
| `mod.rs` | 域声明、`resp` 统一响应辅助 |
| `routes.rs` | 6 条路由：`/teams`、`/teams/my`、`/teams/available-users`、`/teams/{id}`、`/teams/{id}/members`、`/teams/{id}/transfer` |
| `handler.rs` | 权限校验、成员/名称唯一性校验、CRUD、成员替换与所有者转移 |
| `service.rs` | 团队查询与成员集合纯逻辑、删除钩子注册与执行 |
| `dto.rs` | 团队创建/更新/成员维护请求结构 |

## 数据库表设计

### `portal_system_teams` — 虚拟团队主表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `tenant_id` | varchar(36) PK | 团队 UUID、所属租户 |
| `name` / `code` / `description` | varchar | 名称、编码、说明 |
| `owner_id` | varchar(36) | 团队所有者，可转移 |
| `status` | varchar(20) | `active` / `disabled`，默认 `active` |
| `created_by` / `created_at` / `updated_at` / `deleted_at` | — | 创建人、时间戳与软删 |

索引：`idx_team_tenant_status(tenant_id,status)`、`idx_team_owner(tenant_id,owner_id)`、`PRIMARY(id)`。

### `portal_system_team_members` — 虚拟团队成员表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `tenant_id` / `team_id` / `user_id` | varchar(36) | UUID、租户、团队、成员全局用户 ID |
| `joined_at` / `created_by` | datetime / varchar(36) | 加入时间与添加人 |
| `created_at` / `updated_at` / `deleted_at` | datetime | 时间戳与软删 |
| `vk_team_user` | varchar(128) NULL | `租户+团队+用户` 虚拟唯一键，软删后置 NULL |

索引：`uq_team_member_active(vk_team_user) UNIQUE`、`idx_team_member_team(tenant_id,team_id)`、`idx_team_member_user(tenant_id,user_id)`。设计要点：软删 + 虚拟唯一键允许成员退出后再次加入同一团队。

## 接口清单

| 方法与路径 | 说明 |
|---|---|
| `GET /teams`、`POST /teams` | 租户团队列表与创建 |
| `GET /teams/my` | 当前用户所属/管理的团队 |
| `GET /teams/available-users` | 可选成员列表（当前租户） |
| `GET/PUT/DELETE /teams/{id}` | 团队详情、更新与软删（触发业务域删除钩子） |
| `PUT /teams/{id}/members` | 整体替换成员集合 |
| `POST /teams/{id}/transfer` | 转移团队所有者 |

## 与前端和其他域的协作

- 门户前端 `portal-system` 包的 `TeamPage.tsx` 提供团队列表、成员维护与转移操作。
- 任务域 `app/task` 在 `mod.rs` 注册删除钩子并在任务上保存 `team_id`；身份域的角色 `data_scope=team` 依赖本域成员集合。

## 常见坑与扩展指引

1. 新增引用虚拟团队的业务域时，务必在自己的 `mod.rs` 注册删除钩子，避免团队删除后留下悬空引用；不要在团队域里直接写业务表 SQL。
2. 成员集合是「整体替换」语义，前端提交时必须带上完整成员列表，否则未提交的成员会被移除。
3. `data_scope=team` 的成员 ID 由本域查询提供，不要退回用部门推导。
