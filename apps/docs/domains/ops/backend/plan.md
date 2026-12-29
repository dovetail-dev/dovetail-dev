# 运营后端 · 套餐管理域（plan）

> 代码位置：`rust-backends/ops-api/src/app/plan/`

## 这个域解决什么问题

运营人员定义租户套餐及其配额上限（`common_tenant_plans`）。使用场景：新建/编辑套餐、设置用户/角色/部门/岗位上限与日志保留天数、指定新租户默认套餐、启停与批量删除套餐。租户订阅与账本由 [租户管理域](/domains/ops/backend/tenant) 维护，门户端只消费（见 [门户套餐域](/domains/portal/backend/plan)）。

## 核心原理

- 权限码 `ops:plan:list/create/update/delete/toggle`；
- `status` 为 `draft` / `active` / `disabled`，`is_default` 标记新租户默认套餐；`create_tenant` 未指定套餐时优先 `free` 再取任一 active 套餐；
- 配额字段 `max_users`、`max_roles`、`max_departments`、`max_positions` 中 **0 表示不限**，`log_retention_days` 决定门户日志查询可见下界（默认 30 天）；
- `code` 通过 `vk_code` 虚拟唯一键保证软删后可重建；删除走软删与批量操作。

## 模块清单

| 文件 | 职责 |
|---|---|
| `routes.rs` | 7 条路由：`/plans`、`/plans/{id}`、`/plans/{id}/status`、`/plans/batch-status`、`/plans/batch-delete` |
| `handler.rs` | 列表、详情、创建、更新、启停、批量操作 |
| `service.rs` / `repository.rs` / `model.rs` / `dto.rs` / `tests.rs` | 校验、SQL 与 DTO |

## 数据库表设计

### `common_tenant_plans` — 套餐定义表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `code` / `name` | varchar | UUID、唯一编码（`vk_code`）、名称 |
| `status` / `is_default` / `sort` | — | `draft/active/disabled`、默认标记、排序 |
| `max_users` / `max_roles` / `max_departments` / `max_positions` | int | 资源上限，0 不限 |
| `log_retention_days` | int | 日志保留天数，默认 30 |
| `description` | text NULL | 套餐说明 |
| `vk_code` / `vk_id` / `created_at` / `updated_at` / `deleted_at` | — | 虚拟唯一键与时间戳 |

索引：`uq_system_plans_vk_code(vk_code) UNIQUE`。套餐-功能关联见 `common_tenant_plan_features`（由 [功能字典域](/domains/ops/backend/feature) 维护）。

## 接口清单

| 方法与路径 | 权限码 | 说明 |
|---|---|---|
| `GET/POST /plans` | `ops:plan:list/create` | 分页列表与创建 |
| `GET/PUT /plans/{id}` | `ops:plan:list/update` | 详情与更新配额/字段 |
| `PATCH /plans/{id}/status` | `ops:plan:toggle` | 启停 |
| `POST /plans/batch-status`、`/batch-delete` | `ops:plan:toggle/delete` | 批量启停/删除 |

## 与前端和其他域的协作

- 前端 `ops-system` 包的 `PlansPage.tsx` 维护套餐与功能勾选；
- 门户 `log` 域按 `log_retention_days` 截断日志，`file` 域按租户 `max_storage_mb` 校验本地配额，门户 `identity` 域按套餐功能过滤菜单。

## 常见坑与扩展指引

1. 配额统一约定 `0` 为不限；新增配额字段时同步更新门户端校验逻辑与 `common_tenant_plan_subscriptions.limits_snapshot`。
2. 停用套餐（`disabled`）后，新租户创建与套餐变更均不能选择该套餐。
