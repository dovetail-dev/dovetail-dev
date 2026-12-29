# 运营后端 · OAuth 客户端管理域（oauth_client）

> 代码位置：`rust-backends/ops-api/src/app/oauth_client/`

## 这个域解决什么问题

门户端是 OAuth 2.0 授权服务器，每个接入的第三方应用（或门户自身登录应用）都对应 `portal_auth_oauth_clients` 中的一条租户级客户端记录。运营人员通过本域**按租户**维护这些客户端：客户端 ID、展示名称/图标/说明、同意策略、回调白名单、授权类型、scope、令牌有效期与启停状态。

使用场景：

1. 运营选中某个租户，查看该租户下的 OAuth 客户端列表（含内置客户端与自建客户端），搜索或按启用状态过滤；
2. 新建第三方应用客户端：选择公开/机密类型，配置 `redirect_uris`、`grant_types`、`scopes`、同意页策略与 TTL；
3. 修改应用图标、说明、logo、回调地址、密钥或令牌有效期，启用/停用或软删客户端；
4. 前端新建表单通过 `/oauth-clients/defaults` 获取全局令牌有效期作为预填值。

注意：**运营端只管理客户端元数据**，真正的授权码签发、PKCE 校验、同意页与令牌签发全部由门户端完成（见 [门户 SSO 域](/domains/portal/backend/sso) 与 [门户 OAuth 客户端域](/domains/portal/backend/oauth_client)）。

## 核心原理

### 租户作用域

所有读写接口（除 `/defaults`）都要求查询参数 `tenant_id`，`ensure_tenant` 校验非空，否则返回 400「必须先选择租户」。SQL 均以 `tenant_id = ?` 限定，不依赖运营用户 JWT 中的租户（运营账号是平台级身份）。

列表 SQL 通过 `LEFT JOIN common_tenant_tenants t ON t.id = c.tenant_id` 附带 `tenant_name`，并按 `built_in DESC, created_at` 排序，让内置客户端置顶。

### 客户端类型与密钥

| `client_type` | 密钥处理 |
|---|---|
| `public` | 不保存 `client_secret_hash`；对应 PKCE 公开客户端 |
| `confidential` | 创建时必须提供 `client_secret`，经 `common::security::hash_password` 做 bcrypt 哈希后存 `client_secret_hash`；更新时若提供了非空新密钥则重新哈希，若原哈希为空且未提供密钥则报错 |

列表与详情输出**不包含密钥哈希**，运营端无法回显明文或密文，只能重置。

### 令牌有效期（TTL）

`access_token_ttl` 与 `refresh_token_ttl` 单位为**分钟**，遵循三态语义：

| 值 | 含义 |
|---|---|
| `None`（不传） | 更新时不修改该字段 |
| `Some(0)` | 清空为 `NULL`，回退全局配置 |
| `Some(n > 0)` | 设置为 `n` |

`validate_ttl` 限制：access 允许 `1..=10080` 分钟（7 天），refresh 允许 `1..=525600` 分钟（365 天）；`ttl_or_null` 把 `<= 0` 转为 `NULL`。`GET /oauth-clients/defaults` 返回全局值：`accessTokenTtl = settings.access_token_expire_minutes`，`refreshTokenTtl = settings.refresh_token_expire_days * 1440`，供前端表单预填。

### 内置客户端保护

`built_in != 0` 的客户端：
- `PUT /oauth-clients/{id}` 中若 `is_active == Some(false)` → 400「内置客户端不可停用」；
- `POST /oauth-clients/{id}/toggle` 若当前启用（`active != 0`）→ 400「内置客户端不可停用」；但允许从停用状态重新启用；
- `DELETE /oauth-clients/{id}` → 400「内置客户端不可删除」。

创建时固定写入 `built_in = 0`。

### 权限码与过滤

| 权限码 | 接口 |
|---|---|
| `ops:oauth-client:list` | 列表、`/defaults` |
| `ops:oauth-client:create` | 创建 |
| `ops:oauth-client:update` | 更新 |
| `ops:oauth-client:delete` | 软删 |
| `ops:oauth-client:toggle` | 启停切换 |

列表在 SQL 查询后做内存过滤：`keyword` 匹配 `clientId` / `clientName`（转小写包含匹配），`active` 取 `"true"` / `"false"` 精确匹配 `isActive`，返回 `{items, total}`（非分页结构）。

## 模块清单

| 文件 | 职责 |
|---|---|
| `routes.rs` | 注册 5 条路由：`/oauth-clients`、`/oauth-clients/defaults`、`/oauth-clients/{id}`（PUT/DELETE）、`/oauth-clients/{id}/toggle` |
| `handler.rs` | `list_clients`、`defaults`、`create_client`、`update_client`、`delete_client`、`toggle_client`；含租户校验、密钥哈希、内置保护、动态 UPDATE 拼装 |
| `dto.rs` | `ClientQuery`（snake_case，因为前端 `api.get` 第三参传 `{ tenant_id, keyword, active }`）、`ClientCreate`/`ClientUpdate`（camelCase）、`ClientOut`、`validate_ttl`、`ttl_or_null`、`client_json` |

> 本域为机械迁移后的轻量结构，没有独立的 `model.rs` / `repository.rs` / `service.rs` / `tests.rs`，SQL 与转换逻辑集中在 `handler.rs`、`dto.rs`。

## 数据库表设计

### `portal_auth_oauth_clients` — OAuth 客户端表（门户端共用）

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | varchar(36) | UUID 主键 |
| `tenant_id` | varchar(36) NULL | 租户 ID；`NULL` 表示平台级内置客户端 |
| `client_id` | varchar(100) | 客户端 ID |
| `client_name` / `description` / `logo_url` | varchar | 展示名称、说明、应用图标地址 |
| `consent_required` | tinyint(1) | 是否必须展示同意页，默认 1 |
| `client_secret_hash` | varchar(255) NULL | 机密客户端密钥 bcrypt 哈希 |
| `client_type` | varchar(20) | `confidential` / `public` |
| `redirect_uris` / `grant_types` | text (JSON) | 回调地址白名单与允许的授权类型 |
| `scopes` | text | 允许的授权范围，默认 `openid profile api offline_access` |
| `access_token_ttl` / `refresh_token_ttl` | int NULL | 客户端级令牌有效期（分钟），NULL 沿用全局 |
| `is_active` / `built_in` | tinyint(1) | 启用状态 / 内置标记 |
| `created_at` / `updated_at` / `deleted_at` | datetime | 时间戳与软删除 |
| `vk_client_id` / `vk_id` / `vk_scope_client` | varchar GENERATED VIRTUAL | 虚拟唯一键：`vk_scope_client = concat(ifnull(tenant_id,'@global'), ':', client_id)` |

索引：`PRIMARY KEY(id)`、`UNIQUE KEY uk_scope_client(vk_scope_client)`、`KEY ix_system_oauth_clients_vk_id(vk_id)`。云租户隔离的核心在于 `vk_scope_client`：不同租户可以使用相同的 `client_id`，同一租户内未删除记录的 `client_id` 唯一。

## 接口清单

业务响应统一为 `{"code":0,"message":"ok","data":...}`。

| 方法与路径 | 权限码 | 请求参数 / 说明 |
|---|---|---|
| `GET /oauth-clients` | `ops:oauth-client:list` | `tenant_id`（必传）、`keyword`、`active`；返回 `{items,total}` |
| `GET /oauth-clients/defaults` | `ops:oauth-client:list` | 返回 `{accessTokenTtl, refreshTokenTtl}` 全局默认值（分钟） |
| `POST /oauth-clients` | `ops:oauth-client:create` | Query `tenant_id` + camelCase `ClientCreate`；返回 `{id, clientId}` |
| `PUT /oauth-clients/{id}` | `ops:oauth-client:update` | Query `tenant_id` + camelCase `ClientUpdate`（只更新传入字段）；返回 `{id}` |
| `DELETE /oauth-clients/{id}` | `ops:oauth-client:delete` | Query `tenant_id`；软删，内置客户端拒绝；返回 `{id}` |
| `POST /oauth-clients/{id}/toggle` | `ops:oauth-client:toggle` | Query `tenant_id`；翻转 `is_active`；返回 `{id, isActive}` |

## 使用场景

- **配置第三方 SSO 应用**：为租户创建 `public` + `authorization_code` + PKCE 客户端，配置精确回调地址与同意页，让第三方通过门户授权登录（见 [门户 SSO 域](/domains/portal/backend/sso)）；
- **配置服务间客户端凭证**：创建 `confidential` 客户端，设置 `client_credentials` 授权类型与密钥，用于系统集成；
- **调整令牌策略**：将某个客户端的 access TTL 改为 15 分钟、refresh TTL 改为 7 天，不影响同租户其他客户端；
- **临时停用应用**：通过 toggle 停用客户端而不删除配置，恢复时再启用；内置客户端不可停用。

## 与前端和其他域的协作

- 运营前端 `packages/ops-system/src/pages/ops-oauth-clients/OpsOAuthClientsPage.tsx`：租户选择器 + 列表 + 新增/编辑弹窗 + 启停/删除，表单预填来自 `/defaults`；
- 门户端 `app/oauth_client` 是这些客户端在运行时的消费方：授权服务器按 `tenant_id` + `client_id` 反查客户端，校验 `is_active`、`redirect_uris`、`grant_types`、`scopes` 与 TTL（见 [门户 OAuth 客户端域](/domains/portal/backend/oauth_client)）；
- 门户端「个人资料 → 已授权应用」可移除记忆授权或取消授权，取消授权会吊销该客户端签发的 jti/refresh/code（见 [门户 SSO 域](/domains/portal/backend/sso)）。

## 常见坑与扩展指引

1. **查询参数大小写不混用**：`ClientQuery` 是 snake_case（`tenant_id`），而 `ClientCreate`/`ClientUpdate` 是 camelCase（`clientId`、`accessTokenTtl`…），前端调用时不要把 `tenantId` 塞进 Query。
2. `PUT` 是**部分更新**：`sets` 为空会返回 400「没有需要更新的字段」；TTL 的 `None` 表示不改，`0` 表示清空回退全局。
3. 机密客户端密钥仅写入哈希，更新时不传 `clientSecret` 且原哈希存在则保持原密钥；若需要重置密钥，显式传新值。
4. `tenant_id` 是必填的业务维度，运营端不对平台级（`tenant_id IS NULL`）客户端提供编辑入口；如需调整平台级内置客户端，应走数据库迁移或内部管理接口。
5. 回调地址采用精确匹配（`redirect_uris` JSON 数组），增加回调地址时必须同步更新该字段，不能只改前端跳转地址。
