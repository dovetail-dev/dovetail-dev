# 门户后端 · 社交登录域（social）

> 代码位置：`rust-backends/portal-api/src/app/social/`

## 这个域解决什么问题

社交登录域让租户员工可以用第三方账号登录门户，或在已登录状态下绑定第三方账号。使用场景：

- 租户管理员在「社交登录配置」里启用 GitHub / Gitee / 微信 / 钉钉 / OIDC 应用，填入三方 `client_id` / `client_secret`，决定是否允许未绑定用户自助注册并加入租户；
- 员工在登录页点击三方图标 → 跳转三方授权 → 回调门户 → 若已绑定则直接签发门户令牌；若未绑定且开启 `auto_register` 则自动创建全局账号并加入租户；
- 员工在个人资料「社交账号绑定」里绑定或解绑三方账号。

## 核心原理

### 1. 完整 OAuth 流程

```text
GET /social/providers                  # 返回本租户已启用的三方登录入口
  ↓
GET /social/{provider}/authorize       # 生成随机 state，库里只存 SHA-256 摘要（含 tenant_id/provider/intent/redirect_uri）
  ↓ 302 到三方授权页
用户授权 → 三方回调前端
  ↓
POST /social/exchange {code, state}    # 一次性消费 state（防 CSRF 与重放）
  ├─ 解密三方 client_secret（Fernet，密钥来自 SOCIAL_SECRET_ENCRYPTION_KEY 或 SECRET_KEY 派生）
  ├─ fetch_user(provider, code, ...) 换三方 token 并拉取用户资料
  ├─ upsert_social_user（按 租户+平台+应用ID+平台用户ID 虚拟唯一键）
  ├─ intent=bind：校验用户存在 → create_binding → 返回「绑定成功」
  └─ intent=login：
       ├─ 已有有效 binding → 取系统用户
       ├─ 无绑定且 auto_register=true → register_and_join 自动建全局账号+成员关系+绑定
       └─ 校验 active_membership → issue_system_tokens 签发门户令牌
```

`GET /social/bind/{provider}/authorize` 与登录授权共用 state 机制，但 `intent = "bind"` 且带当前 `user_id`；`DELETE /social/accounts/{provider}` 软删绑定解绑。

### 2. 多平台支持与身份唯一性

`default_endpoint` 为 `github`、`gitee`、`wechat`、`dingtalk` 提供默认授权地址与 scope；`oidc` 的端点由 issuer discovery 决定，不提供硬编码默认值。`auto_username` 生成 `{provider 前 2 位}_{sha256(provider:app_id:user_id) 前 12 位}` 作为自助注册账号，避免账号冲突与明文暴露三方 ID。

`portal_auth_social_users` 以 `vk_social_identity = 租户 + 平台 + provider_app_id + provider_user_id` 作为虚拟唯一键，引入 `provider_app_id` 消除同一平台不同应用间用户 ID 冲突；`raw_profile` 保存三方原始资料 JSON（不含 token）。

### 3. 密钥与 state 安全

- 三方 `client_secret` 用 Fernet 加密落库（`client_secret_enc`），接口输出不回显；
- `state_hash` 与 `vk_state_hash` 保证 state 一次性消费（`used_at`），过期 state 拒绝；
- 所有查询按 `tenant_id` 隔离。

## 模块清单

| 文件 | 职责 |
|---|---|
| `mod.rs` | 域声明与导出 |
| `routes.rs` | 9 条路由：providers、authorize、bind_authorize、exchange、社交客户端 CRUD、账号列表与解绑 |
| `handler.rs` | `providers`、`authorize`、`bind_authorize`、`exchange`（完整回调编排）、客户端配置管理、`list_accounts`、`unbind` |
| `service.rs` | 平台名称/支持判断、`default_endpoint`、`authorization_url`、`auto_username`、`parse_intent`、`is_bind_intent`、`social_fernet_key`、`issue_system_tokens`、三方资料输出结构 |
| `repository.rs` | `build_authorize_url`、`consume_state`、`load_client`、`upsert_social_user`、`create_binding`、`load_user`、`register_and_join`、`active_membership` |
| `dto.rs` / `model.rs` | `ExchangeBody`、`SocialExchangeOut`、`StateIntent`、`SocialClientConfig`、`ProviderUser` 等 |

## 数据库表设计

### `portal_auth_social_clients` — 租户三方登录应用配置表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `tenant_id` | varchar(36) | 配置 ID、所属租户 |
| `provider` | varchar(20) | `github` / `gitee` / `wechat` / `dingtalk` / `oidc` |
| `client_id` | varchar(200) | 三方应用 ClientID |
| `client_secret_enc` | text NULL | 三方应用密钥（Fernet 密文，接口不回显） |
| `extra_config` | text | 平台扩展配置 JSON（如钉钉 `corpId`、OIDC issuer） |
| `auto_register` / `enabled` | tinyint(1) | 未绑定时是否允许自助注册并加入租户 / 是否启用 |
| `created_at` / `updated_at` / `deleted_at` / `vk_id` / `vk_tenant_provider` | — | 时间戳、软删与「租户+平台」虚拟唯一键 |

索引：`vk_tenant_provider(vk_tenant_provider) UNIQUE`。

### `portal_auth_social_users` — 三方社交账号用户表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `tenant_id` / `provider` | varchar | UUID、租户、平台 |
| `provider_app_id` / `provider_user_id` | varchar(200) | 三方应用标识与平台账号 ID |
| `nickname` / `avatar` | varchar | 三方昵称与头像 |
| `raw_profile` | text | 三方原始资料 JSON（不含 token） |
| `created_at` / `updated_at` / `deleted_at` / `vk_id` / `vk_social_identity` | — | 时间戳与「租户+平台+应用+平台用户」虚拟唯一键 |

索引：`vk_social_identity(vk_social_identity) UNIQUE`。

### `portal_auth_social_bindings` — 社交账号与系统用户绑定表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `tenant_id` / `social_user_id` / `user_id` | varchar(36) | UUID、租户、社交账号、全局用户 |
| `provider` | varchar(20) | 冗余自社交账号，用于唯一键约束 |
| `created_at` / `updated_at` / `deleted_at` | datetime | 绑定与解绑（软删）时间 |
| `vk_id` / `vk_social_user` / `vk_user_provider` | varchar NULL | 虚拟唯一键（软删后置 NULL） |

索引：`vk_social_user(vk_social_user) UNIQUE`、`vk_user_provider(vk_user_provider) UNIQUE`。设计要点：一个社交账号只能绑一个系统用户，一个用户在同一租户同一平台只能绑一个社交账号；解绑后可重新绑定。

### `portal_auth_social_states` — OAuth state 暂存表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `tenant_id` / `provider` | varchar | UUID、租户、平台 |
| `state_hash` | varchar(64) | state 的 SHA-256 摘要 |
| `intent` / `user_id` | varchar | `login` / `bind`；绑定意图带系统用户 ID |
| `redirect_uri` | text | 回调地址 |
| `expires_at` / `used_at` | datetime | 过期与一次性使用时间 |
| `created_at` / `updated_at` / `deleted_at` / `vk_id` / `vk_state_hash` | — | 时间戳、软删与虚拟唯一键 |

索引：`vk_state_hash(vk_state_hash) UNIQUE`、`ix_portal_auth_social_states_{state_hash,tenant_id}`。

## 接口清单

| 方法与路径 | 说明 |
|---|---|
| `GET /social/providers` | 当前租户已启用的三方登录入口 |
| `GET /social/{provider}/authorize` | 生成 state 并 302 跳转三方授权页（登录意图） |
| `GET /social/bind/{provider}/authorize` | 同上，绑定意图（需已登录） |
| `POST /social/exchange` | 凭 `code` + `state` 完成登录或绑定，返回门户令牌或绑定结果 |
| `GET/POST /social/clients`、`PUT/DELETE /social/clients/{config_id}` | 租户三方应用配置管理 |
| `GET /social/accounts`、`DELETE /social/accounts/{provider}` | 已绑定账号列表与解绑 |

## 与前端和其他域的协作

- 门户前端 `portal-system` 包的 `SocialClientsPage.tsx` 管理配置；登录页与「已绑定账号」页走 authorize/exchange 流程。
- 签发门户令牌复用 `auth` 域的 `AuthService::issue_tokens`；自助注册使用 `portal_system_users` + `portal_system_user_tenants` + `portal_system_user_roles`。

## 常见坑与扩展指引

1. state 必须一次性消费且按哈希存储，回调时校验 `provider`、`tenant_id`、过期时间与 `intent`，防止 CSRF 与跨租户串号。
2. `auto_register` 默认关闭；开启时自动加入租户需要校验租户与成员关系仍处于 active。
3. 新增三方平台时同时补 `default_endpoint`、`fetch_user` 实现与 `provider_name`，并确认密钥加密与 `provider_app_id` 唯一键策略。
