# 门户后端 · 认证与会话域（auth）

> 代码位置：`rust-backends/portal-api/src/app/auth/`（共享基础在 `common/src/app/{credential,login_guard}`）

## 这个域解决什么问题

认证域是门户端的「大门」，负责回答三个问题：**你是谁**、**你此刻以哪个租户的身份来**、**这个令牌还算不算数**。典型使用场景：

- 员工在登录页输入租户编码 + 账号密码（开启 MFA 时还要输入 6 位动态口令），拿到 `access_token` 与 `refresh_token`；
- 前端在令牌过期时自动刷新，或在「个人资料 → 已登录设备」里踢掉其他会话、强制下线；
- 一个员工同时属于多个租户，需要切换租户重新签发令牌；
- 第三方系统通过 OAuth 授权码 / PKCE 或客户端凭证接入门户，而不是拿到用户的密码；
- 新员工凭 7 天有效的邀请链接注册并加入租户。

所有 OAuth 协议端点（`/oauth/token`、`/oauth/authorize`、`/oauth/revoke`）遵循 RFC 6749/7009，**不套业务响应信封**；其余个人资料、会话、MFA 端点使用统一的 `{"code":0,"message":"ok","data":...}`。

## 核心原理

### 1. 双令牌与 JWT 载荷

登录成功后签发一对令牌：

- **access_token**：HS256 JWT，载荷包含 `sub`（全局用户 ID）、`tenant_id`（登录租户，空串表示无租户身份）、`roles`（该租户下的角色名快照）、`data_scope`（签发快照，`tenant` 或 `self`）、`scope`（白名单，不映射权限）、`jti`（令牌唯一 ID）、`iss`/`aud`/`exp`。密钥、issuer、audience 从 `.env` 读取，与旧 Python 版逐字一致以保证灰度期令牌互通。
- **refresh_token**：不透明随机串，库中只存 SHA-256 哈希 `token_hash`，按 `family_id` 组成「令牌家族」。

租户上下文、权限与数据范围都来自**已验签 JWT**，而不是请求参数；`scope` 只做白名单校验，不映射成 RBAC 权限。

### 2. 四种授权模式（`/oauth/token`）

`oauth_token_inner` 先按 `grant_type` 推断 `tenant_hint`，再调用 `AuthService::verify_client` 校验客户端（**租户级客户端优先，找不到才回退平台级内置客户端**；`confidential` 类型必须校验 `client_secret` 的 bcrypt 哈希）。随后分派：

| grant_type           | 流程要点                                                                                                 |
| -------------------- | -------------------------------------------------------------------------------------------------------- |
| `password`           | 按 `tenant_code` 查租户与成员关系，bcrypt 校验密码，检查登录锁定与 MFA，再签发令牌                       |
| `authorization_code` | 查授权码哈希 → 校验客户端、`redirect_uri` 精确匹配、一次性、未过期、PKCE S256 `code_verifier` → 签发令牌 |
| `refresh_token`      | 查刷新令牌哈希 → 校验客户端与过期 → 轮换签发新令牌并吊销旧令牌                                           |
| `client_credentials` | 面向系统间调用，按 `tenant_id` 签发无用户身份的客户端令牌                                                |

响应头强制带 `Cache-Control: no-store` 与 `Pragma: no-cache`。

### 3. 刷新令牌轮换与重放检测

`AuthService::refresh` 使用 `family_id` 做重放检测：每次刷新生成新 `refresh_token`（`replaced_by` 记录新令牌哈希）并吊销旧令牌；**如果有人拿已经轮换过的旧令牌再来刷新，说明令牌可能被盗，直接吊销整个 `family_id` 家族**，迫使用户重新登录。

### 4. 登录失败锁定（5 次 / 15 分钟）

`common/src/app/login_guard` 用 `tenant_code + 小写用户名` 做 SHA-256 得到 `identity_key`，避免明文账号进入状态存储；对应表 `portal_auth_login_attempts`。连续失败达到 `MAX_FAILURES = 5` 次即设置 `locked_until = now + 15 分钟`；锁定到期后重新计数，成功登录则清零。

### 5. TOTP 二次验证（MFA）

`MfaService` 遵循 RFC 6238（30 秒周期 / 6 位 / SHA1 / ±1 时间窗）：

1. `POST /auth/mfa/setup`：生成随机密钥、用由 `SECRET_KEY` 派生的 Fernet 密钥加密后落库（`enabled = false`），返回 `otpauth_uri` 供验证器扫码；
2. `POST /auth/mfa/enable`：校验一次动态口令后才把 `enabled` 置为 true；
3. `POST /auth/mfa/disable`：同样需要动态口令；
4. 密码登录时 `require_code` 检查：未开启直接放行；已开启但未提供或口令错误返回 OAuth `mfa_required` / `invalid_grant`。

密钥密文存 `portal_auth_mfa_settings.secret_enc`，不存明文。

### 6. 会话、jti 吊销与强制下线

`issue_tokens` 每次签发都往 `portal_auth_sessions` 插入一条以 `jti` 为主键的会话记录（含 `client_id`、`ip`、`user_agent`、`expires_at`、`revoked_at`）。RFC 7009 吊销 `/oauth/revoke` 与 `/auth/logout`、`/auth/sessions/revoke`、`/auth/sessions/revoke-others` 统一走 `AuthService::revoke`：

- JWT：解出 `jti` 写入 `portal_auth_oauth_revoked_tokens` 黑名单并标记会话吊销；
- 不透明 refresh token：按 `token_hash` 吊销刷新令牌记录。

鉴权中间件每次请求都会查 jti 黑名单，因此**吊销立即生效**，无需等待 JWT 过期。

#### 租户管理员会话管理（身份域实现）

个人中心只能管自己的会话；租户管理员需要查看并强制退出**本租户任意用户**的会话，由 `portal-api/src/app/identity/session.rs` 提供，使用 RBAC 权限码保护（与 `/auth/sessions*` 的个人自助端点区分）：

| 权限码                  | 端点                                 | 说明                                                                                                                               |
| ----------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| `system:session:list`   | `GET /api/v1/sessions`               | 本租户会话分页列表，支持 `keyword`（用户名/姓名/客户端/IP）、`status`（active/expired/revoked）、`user_id`、`page_no`、`page_size` |
| `system:session:revoke` | `POST /api/v1/sessions/revoke`       | 按 `jti` 强制退出单会话，`{ jti }`                                                                                                 |
| `system:session:revoke` | `POST /api/v1/sessions/batch-revoke` | 批量强制退出，`{ jtis }`                                                                                                           |
| `system:session:revoke` | `POST /api/v1/sessions/revoke-user`  | 强制退出指定用户在本租户的全部会话，`{ user_id }`                                                                                  |

所有查询与更新都带 `tenant_id = JWT.tenant_id` 条件，跨租户 `jti` 不可见且返回 404；撤销时同时写 `portal_auth_oauth_revoked_tokens` 黑名单。**管理员当前登录会话会被跳过或拒绝撤销**（单会话撤销返回 400「当前会话请通过退出登录结束」），避免误把自己锁在外面；响应统一为 `{ revoked, skipped }`。

菜单与按钮权限为 `system:session:list`（三级菜单 `/system/sessions`「会话管理」，位于「系统管理 / OAuth」目录下）+ `system:session:revoke`（按钮「强制退出」），内置 `tenant_admin` 角色默认授权。存量租户通过幂等脚本 `rust-backends/scripts/2026-12-29-session-menu.sql` 与 `rust-backends/scripts/2026-12-29-oauth-menu-group.sql` 补建/重组，新租户在 `internal/handler.rs` 的 bootstrap 中调用 `ensure_session_menu` 自动补建「OAuth」二级目录及「应用管理」「会话管理」三级菜单。

### 7. 租户切换与实时权限

`POST /auth/switch-tenant` 重新校验目标租户成员关系与租户状态，签发新令牌并吊销旧 access/refresh 令牌；`/auth/tenant-options` 列出该用户所有有效租户（含 `is_current`）。

`/oauth/userinfo` 刻意**不直接信任 JWT 里的角色与 data_scope 快照**：实时查询 `roles_for`、`permissions_for`（RBAC 权限点，不是角色码）与 `data_scope_for`，避免管理员调整角色后前端仍按旧权限渲染导致 403。

### 8. 邀请注册（7 天链接）

入口在 `POST /auth/register`、`GET /invites/{token}`、`POST /invites/{token}/accept`：

1. 运营端或租户管理员创建邀请，库里只存令牌哈希与有效期（默认 7 天）；
2. 未注册用户凭有效邀请注册全局账号，拿到**无租户令牌**（`tenant_id` 为空），回到邀请确认页；
3. 已登录用户点「确认加入」时，先校验角色/部门/岗位存在且同租户，再标记邀请已使用并写入 `portal_system_user_tenants` + `portal_system_user_roles`；
4. 已是该租户成员则直接确认，不重复建成员关系。

## 模块清单

| 文件            | 职责                                                                                                                                                                                                                                                                                                    |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mod.rs`        | 域声明与子模块导出                                                                                                                                                                                                                                                                                      |
| `routes.rs`     | 20 条路由；`/oauth/*` 与 `/auth/*` 及 `/invites/*` 分组装配                                                                                                                                                                                                                                             |
| `handler.rs`    | Axum handler：`oauth_token` / `oauth_authorize` / `oauth_revoke` / `oauth_userinfo`、`tenant_options_pre` / `switch_tenant`、会话与 MFA、个人资料与邀请注册；统一处理 RFC 6749 错误体与 `Cache-Control`                                                                                                 |
| `model.rs`      | `AuthService`（`verify_client`、`authenticate`、`issue_tokens`、`refresh`、`exchange_code`、`switch_tenant`、`revoke`、`client_credentials`）、`ProfileService`、`MfaService`、`InvitationService` 及领域行结构（`OAuthClient`、`User`、`Membership`、`AuthSession`、`RefreshToken`、`AuthCodeRow` 等） |
| `service.rs`    | `AuthRepo` trait 与 `MysqlAuthRepo` / `MemoryAuthRepo` 两套实现；表单校验、邀请状态判定、`otpauth_uri`、`max_data_scope`、OAuth 错误构造、`db_error` 映射                                                                                                                                               |
| `repository.rs` | SQLx 具体 SQL（会话、令牌、MFA、邀请、用户与成员关系查询）                                                                                                                                                                                                                                              |
| `dto.rs`        | 请求/响应 DTO：`TokenForm`、`TokenResponse`、`AuthorizeQuery`、`SwitchTenantBody`、`ProfileUpdateBody`、`MfaSetupOut`、`InvitationPreview` 等                                                                                                                                                           |
| `tests.rs`      | 内存仓储单测：四种授权模式、MFA、锁定、刷新重放、租户切换、邀请流程                                                                                                                                                                                                                                     |

## 数据库表设计

### `portal_auth_sessions` — 登录会话表

| 字段                                         | 类型                       | 说明                                      |
| -------------------------------------------- | -------------------------- | ----------------------------------------- |
| `id`                                         | varchar(36) PK             | access token 的 `jti`                     |
| `user_id` / `tenant_id`                      | varchar(36)                | 全局用户 ID；登录租户（空串为无租户会话） |
| `client_id`                                  | varchar(100)               | OAuth 客户端 ID                           |
| `ip` / `user_agent`                          | varchar(64) / varchar(500) | 登录来源，供「已登录设备」展示            |
| `created_at` / `expires_at` / `last_used_at` | datetime                   | 签发、过期与最近使用时间                  |
| `revoked_at`                                 | datetime NULL              | 吊销时间，NULL 表示有效                   |

索引：`PRIMARY(id)`、`ix_auth_sessions_user(user_id)`、`ix_auth_sessions_tenant(tenant_id)`。设计要点：会话主键与 JWT `jti` 同源，吊销只需按 `jti` 更新。

### `portal_auth_login_attempts` — 登录失败锁定记录

| 字段           | 类型               | 说明                                       |
| -------------- | ------------------ | ------------------------------------------ |
| `id`           | varchar(36) PK     | 主键                                       |
| `identity_key` | varchar(64) UNIQUE | `tenant_code + 小写用户名` 的 SHA-256 摘要 |
| `failed_count` | int                | 连续失败次数，默认 0                       |
| `locked_until` | datetime NULL      | 锁定截止时间                               |
| `updated_at`   | datetime           | 更新时间                                   |

索引：`uq_auth_login_attempt_identity(identity_key)`。设计要点：用摘要代替明文账号，失败达 5 次写锁定截止时间。

### `portal_auth_mfa_settings` — TOTP 二次验证配置

| 字段                        | 类型               | 说明                      |
| --------------------------- | ------------------ | ------------------------- |
| `id`                        | varchar(36) PK     | 主键                      |
| `user_id`                   | varchar(36) UNIQUE | 全局用户 ID               |
| `secret_enc`                | varchar(500)       | Fernet 加密后的 TOTP 密钥 |
| `enabled`                   | tinyint(1)         | 是否已启用二次验证        |
| `created_at` / `updated_at` | datetime           | 创建与更新时间            |

设计要点：`setup` 生成密钥先以 `enabled=0` 落库，必须经一次验证码确认才启用。

### `portal_auth_oauth_refresh_tokens` — 刷新令牌表

| 字段                                                        | 类型                                        | 说明                                                              |
| ----------------------------------------------------------- | ------------------------------------------- | ----------------------------------------------------------------- |
| `token_hash`                                                | varchar(64)                                 | 刷新令牌 SHA-256 哈希；虚拟唯一键 `vk_token_hash` 在软删后置 NULL |
| `client_id` / `user_id` / `tenant_id`                       | varchar                                     | 客户端、用户与所属租户                                            |
| `scope`                                                     | text                                        | 授权范围快照                                                      |
| `family_id`                                                 | varchar(36)                                 | 令牌家族 ID，用于重放检测                                         |
| `expires_at` / `revoked_at` / `replaced_by`                 | datetime / datetime NULL / varchar(64) NULL | 过期、吊销与轮换后的新令牌哈希                                    |
| `id` / `created_at` / `updated_at` / `deleted_at` / `vk_id` | —                                           | UUID、时间戳、软删与虚拟唯一键                                    |

索引：`PRIMARY(id)`、`vk_token_hash(vk_token_hash) UNIQUE`、`ix_oauth_refresh_tokens_{client_id,family_id,tenant_id,user_id}`。设计要点：只存哈希不存明文；软删 + `vk_*` 让同一令牌哈希在重建时不会冲突。

### `portal_auth_oauth_revoked_tokens` — JWT jti 黑名单

| 字段                        | 类型                             | 说明                                 |
| --------------------------- | -------------------------------- | ------------------------------------ |
| `jti`                       | varchar(36) PK                   | JWT 唯一标识；`vk_jti` 软删后置 NULL |
| `user_id` / `tenant_id`     | varchar(36)                      | 所属用户与租户                       |
| `expires_at` / `revoked_at` | datetime                         | 令牌原过期时间与吊销时间             |
| `deleted_at` / `vk_jti`     | datetime NULL / varchar(36) NULL | 软删与虚拟唯一键                     |

设计要点：签名校验通过后立即查黑名单，实现强制下线。

### 关联读取的表

本域还只读或写入 `portal_auth_oauth_clients`（客户端配置，见 OAuth 客户端域）、`portal_system_user_invitations`（邀请令牌，见身份与权限域）、`portal_system_users` 与 `portal_system_user_tenants`（用户与成员关系）、`common_tenant_tenants`（租户状态）。

## 接口清单

| 分组 | 方法与路径                                                                      | 说明                                                            | 响应格式              |
| ---- | ------------------------------------------------------------------------------- | --------------------------------------------------------------- | --------------------- |
| 令牌 | `POST /oauth/token`                                                             | 四种 grant_type 签发/刷新令牌                                   | RFC 6749              |
| 令牌 | `GET /oauth/authorize`                                                          | 302 回跳 `redirect_uri?code=...&state=...`，要求 Bearer 与 PKCE | 302 / RFC 6749 错误   |
| 令牌 | `POST /oauth/revoke`                                                            | RFC 7009 吊销 access 或 refresh                                 | `{}`                  |
| 令牌 | `GET /oauth/userinfo`                                                           | 实时用户信息、角色、RBAC 权限点与 data_scope                    | RFC 6749（平铺 JSON） |
| 租户 | `POST /auth/tenant-options`                                                     | 登录前按账号密码预查可加入租户                                  | 业务信封              |
| 租户 | `GET /auth/tenant-options`                                                      | 登录后查可选租户                                                | 业务信封              |
| 租户 | `POST /auth/switch-tenant`                                                      | 切换租户并重签令牌                                              | 业务信封              |
| 会话 | `GET /auth/sessions`                                                            | 列出当前用户会话                                                | 业务信封              |
| 会话 | `POST /auth/sessions/revoke`                                                    | 吊销指定 `jti`                                                  | 业务信封              |
| 会话 | `POST /auth/sessions/revoke-others`                                             | 吊销除当前会话外全部会话                                        | 业务信封              |
| 会话 | `POST /auth/logout`                                                             | 吊销当前令牌与刷新令牌                                          | 业务信封              |
| 个人 | `GET /auth/me` / `GET,PUT /auth/profile` / `POST /auth/change-password`         | 当前身份、资料维护与改密                                        | 业务信封              |
| MFA  | `GET /auth/mfa` / `POST /auth/mfa/setup` / `enable` / `disable`                 | 动态口令状态与开关                                              | 业务信封              |
| 邀请 | `POST /auth/register` / `GET /invites/{token}` / `POST /invites/{token}/accept` | 受邀注册、预览与确认加入                                        | 业务信封              |

## 与前端和其他域的协作

- 门户前端 `core` 的 `PortalOAuthStrategy` 调用 `/oauth/token`、`/oauth/userinfo`、`/auth/tenant-options`、`/auth/switch-tenant`、`/auth/logout`；401 时走 single-flight 刷新重放。
- `sso` 域复用 `AuthService::issue_tokens` 与 `exchange_code` 完成第三方授权码换令牌；`oauth_client` 域维护 `verify_client` 读取的租户级客户端；`identity` 域负责创建邀请与角色/成员关系。
- 每个业务域的鉴权中间件都依赖本域写入的 `portal_auth_sessions` 与 `portal_auth_oauth_revoked_tokens`。

## 常见坑与扩展指引

1. `/oauth/userinfo` 的 `permissions` 必须是 **RBAC 权限点**，误填角色码会导致前端所有动态页面 403；`data_scope` 也要实时查，不能只信 JWT 快照。
2. 客户端查找遵循「租户级优先、平台级兜底」，否则租户级第三方客户端换令牌时找不到客户端。
3. 授权码模式必须 PKCE S256 且 `redirect_uri` 精确匹配；刷新令牌重放必须吊销整个家族。
4. 新增 grant_type 或令牌字段时，须同步 `common/src/app/credential/jwt.rs` 的 claims 与 `dovetail-dev/packages/core/src/auth/strategy.ts` 的认证策略。
