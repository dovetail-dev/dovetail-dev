# 门户后端 · SSO 授权域（sso）

> 代码位置：`rust-backends/portal-api/src/app/sso/`

## 这个域解决什么问题

SSO 域实现「**门户作为 OAuth 2.0 授权服务器**」：第三方应用在用户登录门户后请求授权码，经同意页确认后回跳第三方换取令牌，实现单点登录。使用场景：

- 第三方系统跳转到门户 `/sso/authorize` 请求授权；门户展示应用名、说明、图标与申请的权限范围，用户同意后浏览器回跳 `redirect_uri?code=...&state=...`；
- 用户勾选「记住授权」后，下次同一客户端、同一范围不再弹同意页；
- 用户在个人资料「已授权应用」中查看记忆授权，可「移除记忆」（下次需重新同意）或「取消授权」（同时吊销已签发令牌）。

## 核心原理

### 1. 租户上下文取已验签 JWT（关键设计）

`POST /sso/authorize` **不接受 `tenant_code` 入参**：`require_current` 从已验签会话 JWT 取 `tenant_id`，再反查租户与客户端。用户以哪个租户登录，就在该租户下授权；第三方 URL 中的 `tenant_code` 仅作登录页预填提示，不参与授权决策，避免用不可信入参去印证 JWT 已有的事实。

### 2. 授权请求校验链（`dto.rs::validate_authorize` + `handler.rs::authorize`）

```text
response_type == code
client_id 非空
redirect_uri 必须是 https:// 或 http://localhost / http://127.0.0.1
state 非空（防 CSRF）
code_challenge 非空且 code_challenge_method == S256（强制 PKCE）
  ↓
按当前 tenant_id 查 active 租户与租户级 OAuth 客户端
客户端开启 authorization_code grant 且 redirect_uri 在注册列表中精确匹配
请求的 scope 必须是客户端配置 scope 的子集（scope 只做白名单，不映射权限）
用户存在且其当前租户成员关系有效（active_membership）
```

任一步失败返回 RFC 6749 风格错误体，不套业务信封。

### 3. 同意策略与记忆授权

`needs_consent(consent_required, remember, grant_scopes, requested)` 决定是否需要弹同意页：

- 客户端 `consent_required = false` 或用户勾选 `remember` → 不弹；
- 已有记忆授权且覆盖本次请求范围（`scopes_subset`）→ 不弹；
- 否则返回 `{ consentRequired: true, client: {name, description, logoUrl...}, scopes, state }` 供前端桥接页渲染。

记住授权时 `union_scopes` 合并旧范围与新范围，避免重新同意后意外缩小授权。授权码通过 `AuthService::issue_auth_code` 生成，库中只存 SHA-256 哈希（`code_hash`），后续由 `/oauth/token` 的 `authorization_code` 模式校验一次性、过期与 PKCE `code_verifier` 后换发令牌（见 `auth` 域）。

### 4. 移除记忆 vs 取消授权

| 操作 | 接口 | 效果 |
|---|---|---|
| 移除记忆 | `DELETE /oauth-grants/{id}` | 仅软删授权记录，下次需重新同意；**已签发令牌不受影响** |
| 取消授权 | `POST /oauth-grants/{id}/revoke` | 软删记录 + `revoke_tokens` 按该用户/租户/客户端吊销**所有会话 jti、refresh token 与未使用的授权码**，立即失效 |

`GET /sso/clients/{client_id}` 返回同意页所需的客户端公开信息；`GET /oauth-grants` 返回当前用户已记忆授权列表。

### 5. 当前边界

- 仅实现 OAuth 2.0 授权码 + PKCE；**OIDC discovery / JWKS 尚未实现**；
- `scope` 只做白名单校验，不与 RBAC 权限点映射；
- 第三方拿到的令牌暂不限制业务 API 访问范围。

## 模块清单

| 文件 | 职责 |
|---|---|
| `mod.rs` | 域声明与 `resp` 统一响应 |
| `routes.rs` | 5 条路由：`/sso/authorize`、`/sso/clients/{client_id}`、`/oauth-grants`、`/oauth-grants/{id}`、`/oauth-grants/{id}/revoke` |
| `dto.rs` | `AuthorizeRequest`、`ClientMeta` 与纯逻辑：`scope_vec`、`scopes_subset`、`union_scopes`、`needs_consent`、`validate_authorize` |
| `handler.rs` | `require_current`、`resolve_tenant`、`load_client`、`client_info`、`authorize`、`list_grants`、`remove_grant`、`revoke_grant` |
| `repository.rs` | `GrantRepo`：`active`、`upsert`、`list`、`find_owned`、`soft_delete`、`revoke_tokens`（批量吊销会话/refresh/授权码） |

## 数据库表设计

### `portal_auth_oauth_authorization_codes` — 一次性授权码表

| 字段 | 类型 | 说明 |
|---|---|---|
| `code_hash` | varchar(64) | 授权码 SHA-256 哈希（`vk_code_hash` 虚拟唯一） |
| `client_id` / `user_id` / `tenant_id` | varchar | 客户端、用户与授权租户 |
| `redirect_uri` / `scope` | text | 回调地址精确匹配与授权范围 |
| `code_challenge` / `code_challenge_method` | varchar | PKCE 挑战码与算法（S256） |
| `expires_at` / `used_at` | datetime | 过期时间与一次性使用时间 |
| `id` / `created_at` / `updated_at` / `deleted_at` / `vk_id` | — | UUID、时间戳、软删与虚拟唯一键 |

索引：`vk_code_hash(vk_code_hash) UNIQUE`、`ix_oauth_authorization_codes_{client_id,tenant_id}`。设计要点：只存哈希，换取令牌时检查 `used_at IS NULL` 并标记已用。

### `portal_auth_oauth_authorization_grants` — 记忆授权表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `tenant_id` / `user_id` / `client_id` | varchar | UUID、租户、用户、客户端 |
| `scopes` | text | 已记住的授权范围（并集） |
| `created_at` / `updated_at` / `deleted_at` | datetime | 时间戳与软删 |
| `vk_user_client` | varchar(220) NULL | `用户+租户+客户端` 虚拟唯一键（软删后置 NULL） |

索引：`uk_user_client(vk_user_client) UNIQUE`、`idx_tenant_user(tenant_id,user_id)`、`idx_client(client_id)`。设计要点：同一用户对同一租户同一客户端只保留一条有效记忆授权。

## 接口清单

| 方法与路径 | 说明 |
|---|---|
| `POST /sso/authorize` | 授权入口：返回授权码或 `consentRequired: true` 与客户端展示信息 |
| `GET /sso/clients/{client_id}` | 查询客户端公开信息（同意页展示） |
| `GET /oauth-grants` | 当前用户已记忆授权列表 |
| `DELETE /oauth-grants/{id}` | 移除记忆（不影响已签发令牌） |
| `POST /oauth-grants/{id}/revoke` | 取消授权（移除记忆 + 吊销令牌） |

## 与前端和其他域的协作

- 前端桥接流程：`/sso/authorize` → 同意页（展示 `client.name/description/logo_url` 与 scopes）→ 用户同意后再次调用 `/sso/authorize` 带 `remember` → 拿 `code` 回跳第三方；
- `auth` 域的 `POST /oauth/token?grant_type=authorization_code` 消费授权码；`oauth_client` 域维护客户端的图标、说明、同意策略与 TTL；`auth` 域的 jti 黑名单与刷新令牌表支撑 `revoke_grant` 立即失效。

## 常见坑与扩展指引

1. 授权请求必须强制 PKCE S256 与 `state`，`redirect_uri` 只允许 https 或本机回环并与客户端注册值精确匹配。
2. 租户上下文永远从会话 JWT 取，不要再给授权接口加 `tenant_code` 参数。
3. `revoke_grant` 必须同时吊销 access jti、refresh token 与授权码，否则取消授权后旧令牌仍能访问。
4. 后续实现 OIDC discovery/JWKS 时，应沿用本域的租户上下文与客户端模型，不要把 scope 直接当权限点。
