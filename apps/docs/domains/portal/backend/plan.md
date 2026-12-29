# 门户后端 · 套餐与权限目录域（plan）

> 代码位置：`rust-backends/portal-api/src/app/plan/`（数据表与运营端 `ops-api` 共享）

## 这个域解决什么问题

门户端 `plan` 域是**只读的套餐视图**：租户登录后查看「我的套餐」——当前套餐名称、配额上限、包含哪些功能、订阅状态与到期时间。套餐本身由运营端定义与变更（见运营后端 `plan` / `feature` / `tenant` 域），门户端只消费。

套餐状态直接影响门户端行为：

| 状态 | 行为 |
|---|---|
| `active` | 正常使用全部功能 |
| `grace`（宽限期） | 仅允许只读请求（`GET`/`HEAD`）与 `/auth/`、`/oauth/` 路径；写操作返回「套餐已过期，当前处于宽限期，仅可查看」 |
| `expired` | 拒绝全部业务请求，提示「套餐已过期」 |

## 核心原理

### 1. 套餐状态判定（`service.rs`）

- `effective_status(status, expires_at, now)`：显式 `expired` 优先；`active` 且 `expires_at < now` 自动视为 `expired`；`grace` 不因到期时间自动过期；
- `plan_allows(status, method, path)`：按上表决定是否放行写请求；
- `quota_exceeded(limit, used)`：统一约定 **`limit <= 0` 表示不限**，否则 `used >= limit` 即为超额。

### 2. 套餐如何约束其他业务域

`common_tenant_plans` 中的配置被多个域消费：

| 字段 | 消费方 | 作用 |
|---|---|---|
| `max_users` / `max_roles` / `max_departments` / `max_positions` | 运营端创建与门户端容量校验 | 用户、角色、部门、岗位数量上限 |
| `log_retention_days` | 门户 `log` 域 | 日志查询可见时间下界 |
| `max_storage_mb`（在 `common_tenant_tenants` 上） | 门户 `file` 域 | 本地磁盘配额（0 不限，S3 不受限） |
| `common_tenant_plan_features` ⋈ `common_tenant_features` | 门户 `identity` 域 | 决定 `/auth/menus` 中哪些功能菜单可见，以及 `/menus/available-features` 可添加哪些菜单模板 |

### 3. 订阅账本与快照

`common_tenant_plan_subscriptions` 记录每次套餐变更（新订/升级/降级/续费）的**配额与功能快照**、操作人、原因与时间区间（`start_at`、`end_at` NULL 表示当前有效）。`common_tenant_tenants` 上冗余保存 `plan_id`、`plan_code`、`plan_status`、`plan_expires_at` 作为当前状态快查入口，避免每次请求查历史表。

## 模块清单

| 文件 | 职责 |
|---|---|
| `mod.rs` | 域声明与导出 |
| `routes.rs` | 单条路由 `GET /auth/plan` |
| `handler.rs` | `my_plan`：从当前 JWT 租户读取套餐、配额、功能清单与订阅状态并组装响应 |
| `service.rs` | 纯逻辑：`plan_allows`、`quota_exceeded`、`effective_status` |
| `model.rs` / `repository.rs` | 套餐/功能输出结构与 SQLx 查询 |
| `tests.rs` | 套餐访问状态、配额规则、有效状态计算单测 |

## 数据库表设计（与运营端共享）

### `common_tenant_plans` — 套餐定义表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `code` / `name` | varchar | UUID、唯一编码（`vk_code`）、名称 |
| `status` | varchar(20) | `draft` / `active` / `disabled` |
| `is_default` / `sort` | tinyint(1) / int | 新租户默认套餐标记与排序 |
| `max_users` / `max_roles` / `max_departments` / `max_positions` | int | 各类资源上限，0 表示不限 |
| `log_retention_days` | int | 日志查询保留天数，默认 30 |
| `description` | text NULL | 套餐说明 |
| `created_at` / `updated_at` / `deleted_at` / `vk_id` / `vk_code` | — | 时间戳与软删虚拟唯一键 |

索引：`uq_system_plans_vk_code(vk_code) UNIQUE`。

### `common_tenant_features` — 功能字典表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `code` / `name` / `category` / `description` | varchar / text | UUID、唯一功能编码、名称、分类、说明 |
| `default_menu` / `permission_codes` | json | 功能默认菜单模板与包含的权限点列表 |
| `status` | varchar(20) | `draft` / `active` / `disabled` |
| `created_at` / `updated_at` / `deleted_at` / `vk_id` / `vk_code` | — | 时间戳与软删虚拟唯一键 |

### `common_tenant_plan_features` — 套餐-功能关联表

主键 `(plan_id, feature_id)`，另有 `feature_id` 索引。一个套餐可包含多个功能；`identity` 域据此过滤菜单可见性。

### `common_tenant_plan_subscriptions` — 订阅账本表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `tenant_id` / `plan_id` | varchar(36) | UUID、租户、套餐 |
| `plan_code` / `plan_name` | varchar | 套餐编码与名称快照 |
| `limits_snapshot` / `features_snapshot` | json | 配额与功能快照（历史变更不受套餐后续编辑影响） |
| `start_at` / `end_at` | datetime | 生效与失效时间（NULL 表示当前有效） |
| `status` / `change_type` | varchar | `active/expired/grace`；`create/upgrade/downgrade/renew` |
| `user_id` / `user_name` / `reason` | — | 操作人与变更原因 |
| `created_at` / `updated_at` / `deleted_at` / `vk_id` | — | 时间戳与软删 |

### `common_tenant_tenants` — 租户主表（套餐相关字段）

`plan_id`、`plan_code`、`plan_status`、`plan_expires_at` 保存当前订阅状态；`max_storage_mb` 保存本地存储配额（0 不限）。其余租户基础字段见运营后端 `tenant` 域文档。

## 接口清单

| 方法与路径 | 说明 |
|---|---|
| `GET /auth/plan` | 返回当前租户套餐、配额、功能列表与订阅状态 |

## 与前端和其他域的协作

- 门户前端 `portal-system` 包的 `MyPlanPage.tsx` 展示套餐信息；
- 菜单功能对账（`identity`）、日志留存（`log`）、本地文件配额（`file`）均消费本域数据表；
- 套餐定义、功能发布与租户订阅变更由运营端完成。

## 常见坑与扩展指引

1. 配额约定是 **`0` 或负数表示不限**，新增配额校验时统一调用 `quota_exceeded`，不要另写判断。
2. `expired` 拒绝全部，`grace` 放行只读与认证路径；修改鉴权中间件时保留该豁免列表，否则宽限期用户连退出登录都会失败。
3. 订阅历史依赖快照字段，新增套餐维度时要同步写入 `limits_snapshot` / `features_snapshot`。
