# 运营后端功能域总览

运营后端 `ops-api` 监听 `0.0.0.0:8001`，面向**平台运营人员**：管理全局租户与套餐、运营账号与角色菜单、门户全局用户与租户成员关系、功能字典与权限目录，以及平台级日志与 OAuth 客户端默认配置。

运营端有独立的身份体系（`ops_system_users`），不与门户用户混用；但两者共享 MySQL 库 `task_workbench`，运营端会直接读写门户与公共表（如 `common_tenant_*`、`portal_system_users`、`portal_system_user_tenants`）。

## 请求链路与权限模型

```text
浏览器 (ops :5182)
  │  Authorization: Bearer <ops_access_token>
  ▼
ops-api :8001  /api/v1/<路由>
  ├─ 鉴权中间件：校验 OPS_SECRET_KEY 签发的 HS256 JWT 与 jti 吊销状态
  ├─ 运营身份：从 ops_system_users / ops_system_roles / ops_system_user_roles 取权限
  ├─ 权限码校验：ops:* 或具体菜单权限
  └─ Handler → Service → Repository（直接操作共享库中的运营/公共/门户表）
```

运营管理员 `ops_admin / Admin@123` 拥有 `ops:*` 通配权限；内置角色不可删除，删除菜单须先删子级。运营端登录走 `/auth/login`、`/auth/refresh`、`/auth/me`、`/auth/menus`，与门户 OAuth 密码模式分离。

## 业务域与数据库表速查

| 业务域 | 目录 | 负责什么 | 主要数据库表 |
|---|---|---|---|
| 运营认证 | `app/auth` | 登录、刷新、登出、当前用户与菜单 | `ops_system_users`、`ops_system_roles`、`ops_system_user_roles`、`ops_system_menus`、`ops_auth_refresh_tokens`、`ops_auth_revoked_tokens` |
| 运营用户 | `app/user` | 运营账号增删改查、启停、重置密码 | `ops_system_users` |
| 运营角色 | `app/role` | 运营角色授权与批量操作 | `ops_system_roles`、`ops_system_role_menus`、`ops_system_user_roles` |
| 运营菜单 | `app/menu` | 运营端菜单树与权限点 | `ops_system_menus`、`ops_system_role_menus` |
| 租户管理 | `app/tenant` | 租户 CRUD、启停、套餐订阅与历史 | `common_tenant_tenants`、`common_tenant_plans`、`common_tenant_plan_subscriptions` |
| 租户部门 | `app/tenant_department` | 跨租户维护门户部门树 | `portal_system_departments` |
| 租户岗位 | `app/tenant_position` | 跨租户维护门户岗位 | `portal_system_positions` |
| 租户成员 | `app/tenant_user` | 租户内成员关系、角色/部门/岗位绑定 | `portal_system_user_tenants`、`portal_system_user_roles` |
| 门户用户 | `app/portal_user` | 全局门户用户维护、导入导出、绑定租户 | `portal_system_users`、`portal_system_user_tenants` |
| 套餐管理 | `app/plan` | 套餐配额定义与启停 | `common_tenant_plans`、`common_tenant_plan_features` |
| 功能字典 | `app/feature` | 功能模板与权限点定义、发布 | `common_tenant_features` |
| 权限目录 | `app/catalog` | 汇总门户权限目录供菜单对账 | 只读聚合 `portal_system_menus`、`common_tenant_features` 等 |
| OAuth 客户端 | `app/oauth_client` | 平台级 OAuth 客户端默认值管理 | `portal_auth_oauth_clients` |
| 日志审计 | `app/log` | 运营操作/访问/错误日志 | `ops_log_operation_logs`、`ops_log_access_logs`、`ops_log_error_logs` |

## 与门户端的边界

- 运营端维护**全局门户用户**（`portal_system_users`）与租户成员关系；租户内用户只能通过**邀请注册**（7 天有效链接）加入，避免运营侧直接凭空造租户业务身份。
- 套餐与功能字典在运营端定义，门户端 `app/plan` 只读取当前租户的套餐与可用功能点。
- 运营端 OAuth 客户端管理按租户维度配置客户端的图标、说明、logo、同意策略与 TTL（分钟），公开客户端隐藏密钥。

## 本地运行与验证

```bash
cd rust-backends
cargo run -p ops-api             # 启动 :8001，日志出现 database connected
cargo test --workspace
node scripts/dev-watch.mjs ops   # 保存即重启
```

## 域文档索引

- [运营认证 auth](/domains/ops/backend/auth)
- [运营用户 user](/domains/ops/backend/user)
- [运营角色 role](/domains/ops/backend/role)
- [运营菜单 menu](/domains/ops/backend/menu)
- [租户管理 tenant](/domains/ops/backend/tenant)
- [租户部门 tenant_department](/domains/ops/backend/tenant_department)
- [租户岗位 tenant_position](/domains/ops/backend/tenant_position)
- [租户成员 tenant_user](/domains/ops/backend/tenant_user)
- [门户用户 portal_user](/domains/ops/backend/portal_user)
- [套餐管理 plan](/domains/ops/backend/plan)
- [功能字典 feature](/domains/ops/backend/feature)
- [门户权限目录 catalog](/domains/ops/backend/catalog)
- [OAuth 客户端 oauth_client](/domains/ops/backend/oauth_client)
- [日志审计 log](/domains/ops/backend/log)
