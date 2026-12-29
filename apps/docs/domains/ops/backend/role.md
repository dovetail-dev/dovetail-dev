# 运营后端 · 运营角色域（role）

> 代码位置：`rust-backends/ops-api/src/app/role/`

## 这个域解决什么问题

维护运营端角色及其菜单权限集合（`ops_system_roles`、`ops_system_role_menus`、`ops_system_user_roles`）。使用场景：新建运营角色、勾选菜单与按钮权限、复制/启停/删除角色、按内置标记筛选。

## 核心原理

- 权限码 `ops:role:list/create/update/delete/toggle`；
- 列表返回裸数组（非分页信封），组装后按 `status` 与 `is_builtin` 过滤；`/roles/options` 提供下拉选项；
- 创建时 `is_builtin = 0`、`status = active`，写入角色与菜单授权关联；
- **内置角色（`is_builtin = 1`）不可删除**，批量删除时跳过内置角色并返回 `skipped` 原因列表；
- 角色权限通过 `ops_system_role_menus` 生效，运营认证域 `current_user` 据此计算 `/auth/me.permissions` 与 `/auth/menus`；内置 `ops_admin` 角色拥有 `ops:*` 通配权限。

## 模块清单

| 文件 | 职责 |
|---|---|
| `routes.rs` | 7 条路由：`/roles`、`/roles/options`、`/roles/{id}`、`/roles/{id}/status`、`/roles/batch-status`、`/roles/batch-delete` |
| `handler.rs` | 列表、选项、详情、创建、更新、软删（含内置保护）、启停与批量操作 |
| `repository.rs` | `role_out` 组装角色与菜单授权信息 |
| `service.rs` / `model.rs` / `dto.rs` / `tests.rs` | 辅助工具、DTO 与单测 |

## 数据库表设计

### `ops_system_roles` — 运营角色表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `code` / `name` | varchar | UUID、唯一角色编码（`vk_code`）、角色名 |
| `description` | varchar(500) NULL | 描述 |
| `is_builtin` / `status` | tinyint(1) / varchar(20) | 内置标记（不可删）、`active`/`disabled` |
| `vk_code` / `vk_id` | varchar NULL | 虚拟唯一键（软删后置 NULL） |
| `created_at` / `updated_at` / `deleted_at` | datetime | 时间戳与软删 |

### `ops_system_role_menus` — 运营角色-菜单关联表

`(role_id, menu_id)` 主键，记录角色勾选的菜单/按钮权限点。

### `ops_system_user_roles` — 运营用户-角色关联表

`(user_id, role_id)` 关联，用户角色多对多。

## 接口清单

| 方法与路径 | 权限码 | 说明 |
|---|---|---|
| `GET /roles`、`GET /roles/options` | `ops:role:list` | 角色列表（裸数组）、下拉选项 |
| `GET/PUT/DELETE /roles/{id}` | `ops:role:list/update/delete` | 详情、更新（含菜单授权）、软删 |
| `POST /roles` | `ops:role:create` | 新建角色 |
| `PATCH /roles/{id}/status` | `ops:role:toggle` | 启停 |
| `POST /roles/batch-status`、`/batch-delete` | `ops:role:toggle/delete` | 批量启停/删除（内置跳过） |

## 与前端和其他域的协作

- 前端 `ops-system` 包的 `OpsRolesPage.tsx` 提供角色列表与菜单权限勾选；
- [运营认证域](/domains/ops/backend/auth) 与 [运营菜单域](/domains/ops/backend/menu) 消费授权关联。

## 常见坑与扩展指引

1. 内置角色不可删除，批量删除要返回逐条 `skipped` 原因，避免前端误以为全部成功。
2. 角色编码在软删后重建依赖 `vk_code` 虚拟唯一键，不要直接对真实列加 UNIQUE。
3. 权限码以后端 `ops_system_menus.permission` 与代码扫描清单为准，删除菜单须先删子级。
