# 运营后端 · 租户岗位域（tenant_position）

> 代码位置：`rust-backends/ops-api/src/app/tenant_position/`

## 这个域解决什么问题

运营人员跨租户维护门户端岗位设置（`portal_system_positions`），用于成员归属与组织展示。所有接口通过 Query 参数 `tenant_id` 指定目标租户。使用场景：为新租户建立岗位字典、调整岗位所属部门与排序、批量启停/删除岗位。

## 核心原理

- 权限码 `ops:tenant-position:list/create/update/delete`；
- `GET /tenant-positions/options?tenant_id=...` 返回岗位下拉选项；
- 创建校验岗位名 1~100 字符、同租户岗位编码 `code` 唯一（`clean_code` 规范化空值）；`dept_id` 关联部门；
- 更新与删除均带 `tenant_id` 条件，删除走软删 + `vk_id` 虚拟唯一键，软删后可用同编码重建。

## 模块清单

| 文件 | 职责 |
|---|---|
| `routes.rs` | 7 条路由：`/tenant-positions`、`/tenant-positions/options`、`/tenant-positions/{position_id}`、`/batch-status`、`/batch-delete` |
| `handler.rs` | 列表、详情、选项、创建、更新、删除与批量操作 |
| `service.rs` / `repository.rs` / `model.rs` / `dto.rs` / `tests.rs` | 工具、SQL 与 DTO |

## 数据库表设计

### `portal_system_positions` — 门户岗位表（跨租户共享）

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `tenant_id` / `dept_id` | varchar(36) | UUID、目标租户、所属部门 |
| `name` / `code` / `sort` / `status` | — | 岗位名、编码、排序、`active`/`disabled` |
| `created_at` / `updated_at` / `deleted_at` / `vk_id` | — | 时间戳、软删与虚拟唯一键 |

索引：`ix_system_positions_tenant_dept`、`ix_system_positions_dept_id`、`ix_system_positions_tenant_status`。完整设计见 [门户身份与权限域](/domains/portal/backend/identity)。

## 接口清单

| 方法与路径 | 说明 |
|---|---|
| `GET/POST /tenant-positions?tenant_id=...` | 岗位列表与创建 |
| `GET/PUT/DELETE /tenant-positions/{position_id}?tenant_id=...` | 详情、更新、软删 |
| `GET /tenant-positions/options?tenant_id=...` | 下拉选项 |
| `POST /tenant-positions/batch-status`、`/batch-delete` | 批量启停/软删 |

## 与前端和其他域的协作

- 前端 `ops-system` 包的 `TenantPositionsPage.tsx` 维护岗位；
- 门户端用户/成员管理通过 `position_id` 引用岗位，租户初始化域会预置 3 个示例岗位（见 [门户租户初始化域](/domains/portal/backend/internal)）。

## 常见坑与扩展指引

1. `code` 为空时不做唯一性判断，`clean_code` 会规范化输入；`tenant_id` 必须贯穿所有查询。
2. 删除部门时需先删除或迁移其下岗位（见 [租户部门域](/domains/ops/backend/tenant_department)）。
