# 运营后端 · 租户成员域（tenant_user）

> 代码位置：`rust-backends/ops-api/src/app/tenant_user/`

## 这个域解决什么问题

运营人员跨租户维护「全局用户 ↔ 租户」的成员关系（`portal_system_user_tenants` 与 `portal_system_user_roles`），为该租户成员指定角色、部门、岗位与启停状态。使用场景：给某租户直接添加已有全局账号或新建账号、调整成员角色与部门、停用/移除成员。

> 约定提醒：门户端租户用户原则上通过**邀请注册**（7 天链接）加入；本域是平台运营侧的维护通道。

## 核心原理

- 权限码 `ops:tenant-user:list/create/update/delete`；所有接口通过 Query `tenant_id` 指定目标租户；
- 创建时按 `portal_system_users.vk_username` 查找全局用户：已存在则复用用户 ID 并校验该租户成员关系不重复；不存在则新建全局用户（bcrypt 哈希，默认密码 `Admin@123`）；随后写入 `portal_system_user_tenants` 与角色关联；
- `GET /tenant-users/roles` 提供角色下拉，`GET /tenant-users/dept-tree` 提供目标租户部门树，`GET /tenant-users/position-options` 提供岗位选项；
- 更新可改 `status`、`dept_id`、`position_id` 与角色集合；删除为软删，支持批量启停/删除。

## 模块清单

| 文件 | 职责 |
|---|---|
| `routes.rs` | 8 条路由：`/tenant-users`、`/tenant-users/{membership_id}`、`/roles`、`/dept-tree`、`/position-options`、`/batch-status`、`/batch-delete` |
| `handler.rs` | 列表、详情、辅助选项、创建（复用或新建全局用户）、更新、软删与批量操作 |
| `service.rs` / `repository.rs` / `model.rs` / `dto.rs` / `tests.rs` | 工具、SQL 与 DTO |

## 数据库表设计

### `portal_system_user_tenants` — 租户成员关系表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `tenant_id` / `user_id` | varchar(36) | UUID、目标租户、全局用户 ID |
| `status` / `dept_id` / `position_id` | — | `active`/`disabled`、部门、岗位（按租户独立） |
| `created_at` / `updated_at` / `deleted_at` / `vk_id` / `vk_membership` | — | 时间戳、软删与「租户+用户」虚拟唯一键 |

索引：`uq_system_user_tenants_vk_membership(vk_membership) UNIQUE`、`ix_system_user_tenants_{tenant_dept,tenant_status_created,user_id}`。

### `portal_system_user_roles` — 成员角色关联表

`(tenant_id, user_id, role_id)` 主键，按租户隔离角色授权。

### `portal_system_users` — 全局用户表

`vk_username` 保证登录账号全局唯一（软删后置 NULL）；详见 [门户身份与权限域](/domains/portal/backend/identity)。

## 接口清单

| 方法与路径 | 说明 |
|---|---|
| `GET/POST /tenant-users?tenant_id=...` | 成员列表与创建 |
| `GET/PUT/DELETE /tenant-users/{membership_id}?tenant_id=...` | 详情、更新角色/部门/岗位、软删 |
| `GET /tenant-users/roles?tenant_id=...` / `/dept-tree` / `/position-options` | 角色、部门树、岗位选项 |
| `POST /tenant-users/batch-status`、`/batch-delete` | 批量启停/软删 |

## 与前端和其他域的协作

- 前端 `ops-system` 包的 `TenantUsersPage.tsx` 维护成员；
- 门户端 [身份与权限域](/domains/portal/backend/identity) 与 [认证与会话域](/domains/portal/backend/auth) 依据成员关系计算登录、权限与 `data_scope`。

## 常见坑与扩展指引

1. `membership_id` 是 `portal_system_user_tenants.id`，不是全局用户 ID；删除成员只删成员关系，不删全局用户。
2. 角色/部门/岗位必须属于 `tenant_id` 指定租户，避免把 A 租户角色授予 B 租户成员。
3. 停用成员会立即影响其下次登录与刷新令牌（成员关系校验失败）。
