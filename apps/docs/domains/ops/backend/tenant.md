# 运营后端 · 租户管理域（tenant）

> 代码位置：`rust-backends/ops-api/src/app/tenant/`

## 这个域解决什么问题

运营人员在此开通、启停、配置租户并管理其套餐订阅。使用场景：新建企业租户（自动分配初始套餐、写订阅账本、调用门户初始化基础数据）、修改本地存储配额、切换套餐与查看订阅历史。

## 核心原理

### 1. 创建租户与门户引导

`POST /tenants` 校验名称（1~100）、`code`（`valid_tenant_code`）、`max_storage_mb`（0~1048576 MB）与 `vk_code` 唯一性；未指定套餐时优先 `free`，其次任一启用套餐。写入 `common_tenant_tenants` 与一条 `common_tenant_plan_subscriptions`（`change_type='create'`）后，通过 `reqwest` 以 `X-Catalog-Token: CATALOG_SERVICE_TOKEN` 调用 `PORTAL_API_BASE_URL`（默认 `http://127.0.0.1:8000`）的 `POST /internal/tenants/{id}/bootstrap`：

- 超时 2 秒；**门户暂不可用只记录 warn，不阻断租户开通**，后续可重试 bootstrap（幂等）；
- bootstrap 会初始化内置角色、示例部门/岗位、工作台菜单与 `web` OAuth 客户端（见 [门户租户初始化域](/domains/portal/backend/internal)）。

### 2. 套餐变更与账本

`POST /tenants/{id}/subscription` 校验目标套餐 active 且不同于当前套餐，然后把旧 `active` 订阅标记为 `cancelled` 并写 `end_at = now`，插入新 `active` 订阅记录（含 `user_id`、`user_name`、`reason`），最后更新 `common_tenant_tenants` 的 `plan_id`、`plan_code`、`plan_expires_at`、`plan_status`。`GET /tenants/{id}/subscriptions` 返回完整订阅历史。

### 3. 权限与状态

权限码 `ops:tenant:list/create/update/delete/toggle/plan`；租户 `status` 为 `active/disabled`，套餐 `plan_status` 为 `active/grace/expired`（门户端据此限制写操作，见 [门户套餐域](/domains/portal/backend/plan)）。

## 模块清单

| 文件 | 职责 |
|---|---|
| `routes.rs` | 8 条路由：`/tenants`、`/tenants/{id}`、`/tenants/{id}/status`、`/tenants/{id}/subscription`、`/tenants/{id}/subscriptions`、`/tenants/batch-status`、`/tenants/batch-delete` |
| `handler.rs` | 列表、详情、创建（含 bootstrap 调用）、更新、启停、批量、套餐变更与订阅历史 |
| `repository.rs` | `tenant_out` 与订阅查询 |
| `service.rs` / `model.rs` / `dto.rs` / `tests.rs` | 校验、DTO 与单测 |

## 数据库表设计

### `common_tenant_tenants` — 租户主表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `code` / `name` | varchar | UUID、全局唯一租户编码（`vk_code`）、名称 |
| `status` / `description` | varchar / text | `active`/`disabled`、说明 |
| `plan_id` / `plan_code` / `plan_status` / `plan_expires_at` | — | 当前订阅套餐快查字段与到期时间 |
| `max_storage_mb` | int | 本地磁盘配额（MB），0 表示不限 |
| `vk_code` / `vk_id` / `created_at` / `updated_at` / `deleted_at` | — | 虚拟唯一键与时间戳 |

索引：`vk_code(vk_code) UNIQUE`、`ix_system_tenants_plan_id`。

### `common_tenant_plan_subscriptions` — 订阅账本表

记录每次套餐变更的 `plan_code`/`plan_name` 快照、`limits_snapshot`/`features_snapshot`、`start_at`/`end_at`、`status`、`change_type`、`user_id`/`user_name`/`reason`，详见 [门户套餐域](/domains/portal/backend/plan)。

## 接口清单

| 方法与路径 | 权限码 | 说明 |
|---|---|---|
| `GET/POST /tenants` | `ops:tenant:list/create` | 分页列表与创建（含 bootstrap） |
| `GET/PUT /tenants/{id}` | `ops:tenant:list/update` | 详情与更新 |
| `PATCH /tenants/{id}/status` | `ops:tenant:toggle` | 启停 |
| `POST /tenants/batch-status`、`/batch-delete` | `ops:tenant:toggle/delete` | 批量启停/软删 |
| `POST /tenants/{id}/subscription` | `ops:tenant:plan` | 变更套餐并记账 |
| `GET /tenants/{id}/subscriptions` | `ops:tenant:list` | 订阅历史 |

## 与前端和其他域的协作

- 前端 `ops-system` 包的 `TenantsPage.tsx` 提供租户管理与套餐变更；
- 创建时调用的 bootstrap 由门户 `internal` 域承接；配额与功能由 `plan`/`feature` 域定义。

## 常见坑与扩展指引

1. bootstrap 失败不阻断开通，排障时检查 `PORTAL_API_BASE_URL` 与两端 `CATALOG_SERVICE_TOKEN` 是否一致，再手动重调 `/internal/tenants/{id}/bootstrap`。
2. 变更套餐必须同时更新订阅账本与租户快查字段，历史账本通过 `end_at` 与 `status='cancelled'` 保留。
3. 租户编码唯一性依赖 `vk_code`，软删后重建同编码租户不会冲突。
