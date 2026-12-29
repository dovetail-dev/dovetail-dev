# 运营后端 · 租户部门域（tenant_department）

> 代码位置：`rust-backends/ops-api/src/app/tenant_department/`

## 这个域解决什么问题

运营人员跨租户维护门户端的组织架构树。所有接口通过 Query 参数 `tenant_id` 指定目标租户，直接读写 `portal_system_departments`。使用场景：为新租户搭建部门层级、调整部门负责人与排序、批量启停/删除部门。

## 核心原理

- 权限码 `ops:tenant-dept:list/create/update/delete`；
- `GET /tenant-departments/tree` 按目标租户构造部门树，`GET /tenant-departments/options` 提供下拉；
- 创建校验名称 1~100 字符、上级部门必须同租户且存在、同级部门名称不重复；
- **删除有三重引用保护**：存在未删子部门、存在启用中的成员（`portal_system_user_tenants.dept_id`）、存在岗位（`portal_system_positions.dept_id`）时拒绝删除，返回具体冲突数量提示先调整引用；
- 删除走软删（`deleted_at`），`vk_id` 虚拟唯一键允许软删后重建同名部门。

## 模块清单

| 文件 | 职责 |
|---|---|
| `routes.rs` | 8 条路由：`/tenant-departments`、`/tenant-departments/tree`、`/tenant-departments/options`、`/tenant-departments/{dept_id}`、`/batch-status`、`/batch-delete` |
| `handler.rs` | 列表、详情、树、选项、创建、更新、删除（含三重引用校验）与批量操作 |
| `service.rs` / `repository.rs` / `model.rs` / `dto.rs` / `tests.rs` | `list_dept_rows`、`soft_delete` 与 DTO/单测 |

## 数据库表设计

### `portal_system_departments` — 门户部门表（跨租户共享）

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `tenant_id` / `parent_id` | varchar(36) | UUID、目标租户、父部门（NULL 顶级） |
| `name` / `leader_id` / `sort` / `status` | — | 部门名、负责人、排序、`active`/`disabled` |
| `created_at` / `updated_at` / `deleted_at` / `vk_id` | — | 时间戳、软删与虚拟唯一键 |

索引：`ix_system_departments_tenant_parent(tenant_id,parent_id)`、`ix_system_departments_tenant_status`。部门树与 `dept` 数据范围子树遍历依赖 `parent_id` 索引；完整设计见 [门户身份与权限域](/domains/portal/backend/identity)。

## 接口清单

| 方法与路径 | 说明 |
|---|---|
| `GET /tenant-departments?tenant_id=...` | 租户部门列表 |
| `GET /tenant-departments/tree?tenant_id=...` / `/options` | 部门树与下拉选项 |
| `GET/PUT/DELETE /tenant-departments/{dept_id}?tenant_id=...` | 详情、更新、软删（三重引用保护） |
| `POST /tenant-departments?tenant_id=...` | 创建部门 |
| `POST /tenant-departments/batch-status`、`/batch-delete` | 批量操作 |

## 与前端和其他域的协作

- 前端 `ops-system` 包的 `TenantDeptsPage.tsx` 按选中租户维护部门；
- 门户端 [身份与权限域](/domains/portal/backend/identity) 与 [任务管理域](/domains/portal/backend/task) 消费部门树与 `dept_id`。

## 常见坑与扩展指引

1. `tenant_id` 是必传 Query 参数，所有 SQL 必须带该条件，防止跨租户误改部门。
2. 删除部门前先清理子部门、岗位与成员归属；不要绕过引用校验直接软删，否则会留下悬空 `dept_id`。
