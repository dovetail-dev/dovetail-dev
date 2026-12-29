# 运营后端 · 运营认证域（auth）

> 代码位置：`rust-backends/ops-api/src/app/auth/`（中间件在 `ops-api/src/middleware/`）

## 这个域解决什么问题

运营端有**独立的身份体系**，与门户租户用户完全隔离：平台运营人员用 `ops_system_users` 账号登录 `:8001`，拿到由 `OPS_SECRET_KEY` 签发的 JWT。典型场景：运营管理员 `ops_admin / Admin@123` 登录、刷新令牌、登出、查看自身资料与动态菜单。

## 核心原理

### 1. 登录与令牌签发

```text
POST /auth/login {username, password}
  ├─ 按 vk_username 查 ops_system_users（未软删）
  ├─ bcrypt 校验密码
  ├─ roles_of：查 ops_system_user_roles ⋈ ops_system_roles（active、未软删）
  └─ issue_tokens：
       ├─ create_access_token(OPS_SECRET_KEY, user_id, tenant_id=None, roles, ...)
       │   生成 HS256 JWT 与 jti
       └─ 生成不透明 refresh_token，库中只存 hash_token 摘要（vk_token_hash）
```

JWT 无 `tenant_id`（运营端不按租户隔离），载荷含 `sub`、`roles`、`jti`、`iss`/`aud`/`exp`；中间件 `jwt_config(&settings)` 使用 `OPS_SECRET_KEY`、`OPS_JWT_ISSUER`、`OPS_JWT_AUDIENCE`，与门户端密钥分离。

### 2. 刷新与强制下线

- `POST /auth/refresh {refresh_token}`：按 `vk_token_hash` 查找未吊销、未过期记录，**吊销旧刷新令牌（轮换）**后签发新令牌对；
- `POST /auth/logout`：把当前 JWT 的 `jti` 写入 `ops_auth_revoked_tokens` 黑名单，鉴权中间件即时拒绝后续请求；
- `GET /auth/me`：返回 `id`、`username`、`real_name`、`roles`、`permissions`（RBAC 权限点）与 `is_super`；
- `GET /auth/menus`：`is_super` 返回全部 active 非按钮菜单，普通运营用户按其 active 角色授权的菜单过滤；`service.rs::menu_tree` 按 `parent_id` 构造嵌套树并按 `sort, name` 排序，跳过隐藏节点。

### 3. 权限判定

`middleware::guard` 从已验签 JWT 取用户并实时计算权限点，支持 `ops:*` 通配（内置 `ops_admin` 角色）；`ops_system_roles.is_builtin = 1` 的角色不可删除。

## 模块清单

| 文件 | 职责 |
|---|---|
| `routes.rs` | 5 条路由：`/auth/login`、`/auth/refresh`、`/auth/logout`、`/auth/me`、`/auth/menus` |
| `handler.rs` | 登录、刷新、登出、当前用户、菜单树查询 |
| `repository.rs` | `issue_tokens`、`roles_of` |
| `service.rs` | `to_menu_record`、`menu_tree`（菜单树构造与排序） |
| `model.rs` / `dto.rs` | `OpsUser`、`MenuTuple` / `MenuRecord`、`LoginBody`、`RefreshBody` |
| `tests.rs` | 菜单树嵌套、排序与隐藏节点过滤单测 |

## 数据库表设计

### `ops_auth_refresh_tokens` — 运营刷新令牌表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `user_id` | varchar(36) | UUID、运营用户 ID |
| `token_hash` | varchar(64) | 刷新令牌 SHA-256 摘要（`vk_token_hash` 虚拟唯一） |
| `expires_at` / `revoked` | datetime / tinyint(1) | 过期时间与吊销标记 |
| `vk_id` / `vk_token_hash` / `created_at` / `updated_at` / `deleted_at` | — | 虚拟唯一键与时间戳 |

### `ops_auth_revoked_tokens` — 运营 jti 黑名单表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `jti` / `user_id` | varchar | UUID、JWT 唯一标识、运营用户 ID |
| `expires_at` | datetime | 令牌原过期时间 |
| `vk_jti` / `vk_id` / `created_at` / `updated_at` / `deleted_at` | — | 虚拟唯一键与时间戳 |

### 关联表

`ops_system_users`、`ops_system_user_roles`、`ops_system_roles`、`ops_system_role_menus`、`ops_system_menus`（分别见本端用户、角色、菜单域文档）。

## 接口清单

| 方法与路径 | 说明 |
|---|---|
| `POST /auth/login` | 账号密码登录（业务信封返回 access/refresh） |
| `POST /auth/refresh` | 刷新令牌轮换 |
| `POST /auth/logout` | 将当前 jti 写入黑名单 |
| `GET /auth/me` | 当前操作员身份、角色、权限与 `is_super` |
| `GET /auth/menus` | 按权限过滤的运营端菜单树 |

## 与前端和其他域的协作

- `dovetail-dev` 的 `OpsAuthStrategy` 调用本域五个接口，与 `PortalOAuthStrategy` 的差异全部收口在 `core`；
- 运营端所有业务域中间件都依赖本域签发的 JWT 与 `ops_auth_revoked_tokens` 黑名单。

## 常见坑与扩展指引

1. 运营 JWT 使用 `OPS_SECRET_KEY`，**不能与门户 `SECRET_KEY` 混用**；运营端 token 不应被门户 API 接受。
2. 刷新必须轮换并吊销旧令牌；登出必须写 jti 黑名单才具备强制下线效果。
3. `/auth/menus` 返回非按钮菜单树，按钮权限点通过 `/auth/me.permissions` 下发。
