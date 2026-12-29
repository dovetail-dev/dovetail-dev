# 运营后端 · 运营用户域（user）

> 代码位置：`rust-backends/ops-api/src/app/user/`

## 这个域解决什么问题

维护平台运营人员的账号（`ops_system_users`），与门户租户用户完全隔离。使用场景：创建运营账号并分配角色、编辑姓名/角色、启停账号、重置密码、批量启停与软删。

## 核心原理

- `guard(&s, &h, "ops:user:*")` 校验权限码：`ops:user:list/create/update/delete/toggle/reset-pwd`；
- 创建时校验用户名 1~64 字符与 `vk_username` 唯一性，密码缺省 `Admin@123`、用 bcrypt 哈希落库，同时写入 `ops_system_user_roles` 角色关联；
- 重置密码校验长度 6~128 并重写 `password_hash`；
- 删除为软删（`deleted_at`），批量启停与批量删除逐一校验内置/状态后执行；
- `repository.rs::user_out` 组装输出（含角色列表），列表支持分页与状态/关键字过滤。

## 模块清单

| 文件 | 职责 |
|---|---|
| `routes.rs` | 9 条路由：`/users`、`/users/{id}`、`/users/{id}/status`、`/users/{id}/reset-password`、`/users/batch-status`、`/users/batch-delete` |
| `handler.rs` | 列表、详情、创建、更新、软删、启停、重置密码与批量操作 |
| `repository.rs` | `user_out` 输出组装 |
| `service.rs` / `model.rs` / `dto.rs` / `tests.rs` | 工具与 DTO、单测 |

## 数据库表设计

### `ops_system_users` — 运营用户表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `username` | varchar(36) / varchar(64) | UUID、唯一运营登录账号（`vk_username`） |
| `password_hash` | varchar(255) | bcrypt 密码哈希 |
| `real_name` / `status` | varchar | 姓名、`active` / `disabled` |
| `vk_username` / `vk_id` | varchar NULL | 虚拟唯一键（软删后置 NULL） |
| `created_at` / `updated_at` / `deleted_at` | datetime | 时间戳与软删 |

### `ops_system_user_roles` — 运营用户-角色关联表

`(user_id, role_id)` 关联，无独立时间戳；撤权即删关联行。

## 接口清单

| 方法与路径 | 权限码 | 说明 |
|---|---|---|
| `GET /users` | `ops:user:list` | 分页列表，支持 `keyword`、`status`、`role_id`、`page_no`/`page_size`（兼容 `page`/`size` 别名） |
| `GET/PUT/DELETE /users/{id}` | `ops:user:list/update/delete` | 详情、更新、软删 |
| `POST /users` | `ops:user:create` | 新建并分配角色 |
| `PATCH /users/{id}/status` | `ops:user:toggle` | 启停（Query 参数） |
| `POST /users/{id}/reset-password` | `ops:user:reset-pwd` | 重置密码（6~128 位） |
| `POST /users/batch-status`、`/batch-delete` | `ops:user:toggle/delete` | 批量操作 |

## 与前端和其他域的协作

- 前端 `ops-system` 包的 `OpsUsersPage.tsx` 维护运营账号；
- [运营认证域](/domains/ops/backend/auth) 的登录与 `/auth/me` 读取本表与角色关联。

## 常见坑与扩展指引

1. 运营账号与门户 `portal_system_users` 完全独立，不要混用表或密钥。
2. 默认密码 `Admin@123` 仅用于初始化，创建后应提示修改；密码只存 bcrypt 哈希。
3. 停用用户后其已签发 JWT 仍需在 jti 黑名单或过期后失效，敏感场景应配合强制下线。
