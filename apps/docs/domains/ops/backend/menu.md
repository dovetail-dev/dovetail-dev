# 运营后端 · 运营菜单域（menu）

> 代码位置：`rust-backends/ops-api/src/app/menu/`

## 这个域解决什么问题

维护运营端自身的目录/菜单/按钮三级树与权限点（`ops_system_menus`），决定运营人员登录后看到哪些页面、能点哪些按钮。使用场景：新增或调整运营菜单、配置 `ops:模块:动作` 权限码、启停菜单、查看权限点清单。

## 核心原理

- 权限码 `ops:menu:list/create/update/delete/toggle`；
- `GET /menus/tree` 由 `shared::tree` 按 `parent_id` 构造嵌套树；`GET /menus/permissions` 返回代码扫描的权限点清单；
- `type` 为 `directory` / `menu` / `button`，`visible` 控制是否显示在导航，`status` 控制启停；
- **删除菜单前必须先删子级**，内置角色不可删（与门户端一致）；删除后走软删 + `vk_id` 虚拟唯一键。

## 模块清单

| 文件 | 职责 |
|---|---|
| `routes.rs` | 7 条路由：`/menus/tree`、`/menus/permissions`、`/menus`、`/menus/{id}`、`/menus/{id}/status` |
| `handler.rs` | 菜单列表、树、权限点清单、创建、更新、软删与启停 |
| `service.rs` / `repository.rs` / `model.rs` / `dto.rs` / `tests.rs` | 辅助逻辑、数据访问、DTO 与单测 |

## 数据库表设计

### `ops_system_menus` — 运营菜单表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `parent_id` | varchar(36) | UUID、父级 ID（NULL 顶级） |
| `name` / `icon` / `sort` | — | 显示名、图标、排序 |
| `type` | varchar(20) | `directory` / `menu` / `button`，默认 `menu` |
| `path` | varchar(200) NULL | 前端路由路径 |
| `permission` | varchar(100) NULL | 权限点编码（`ops:模块:动作`） |
| `visible` / `status` | tinyint(1) / varchar(20) | 是否显示、`active`/`disabled` |
| `vk_id` / `created_at` / `updated_at` / `deleted_at` | — | 虚拟唯一键与时间戳 |

### `ops_system_role_menus` — 角色-菜单授权关联表

由 [运营角色域](/domains/ops/backend/role) 维护 `(role_id, menu_id)` 授权关系。

## 接口清单

| 方法与路径 | 权限码 | 说明 |
|---|---|---|
| `GET /menus/tree`、`GET /menus/permissions` | `ops:menu:list` | 菜单树与权限点清单 |
| `GET/POST /menus` | `ops:menu:list/create` | 列表与创建 |
| `PUT/DELETE /menus/{id}` | `ops:menu:update/delete` | 更新与软删（须先删子级） |
| `PATCH /menus/{id}/status` | `ops:menu:toggle` | 启停 |

## 与前端和其他域的协作

- 前端 `ops-system` 包的 `OpsMenusPage.tsx` 维护运营菜单；
- [运营认证域](/domains/ops/backend/auth) `/auth/menus` 按 `is_super` 与角色授权返回树；[运营角色域](/domains/ops/backend/role) 勾选本表权限点。

## 常见坑与扩展指引

1. 运营菜单权限码以 `ops:` 开头，与门户菜单（`system:`/`task:` 等）分属不同表与不同 JWT 体系。
2. 新增运营页面须同步：前端 `ops-*` 包 `manifest.permissions` → 本表菜单 path + permission → 角色授权。
