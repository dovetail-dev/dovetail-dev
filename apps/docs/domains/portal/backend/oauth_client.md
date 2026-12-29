# 门户后端 · OAuth 客户端域（oauth_client）

> 代码位置：`rust-backends/portal-api/src/app/oauth_client/`（运营端同名域管理全局默认值）

## 这个域解决什么问题

OAuth 客户端域管理「**哪些第三方应用可以接入本租户**」。租户管理员在「系统管理 / OAuth / 应用管理」菜单登记应用，配置应用名、说明、图标、回调地址、授权类型、scope、同意页策略和令牌有效期；员工在授权码登录第三方系统时，前端会展示这里配置的应用信息。

典型场景：

- 第三方 SaaS 通过 PKCE 授权码模式接入门户，管理员登记 `redirect_uris` 与 `grant_types`；
- 对机密客户端（`confidential`）设置 `client_secret`（bcrypt 哈希落库），对公开客户端（`public`，如 SPA/移动端）隐藏密钥、不校验密钥；
- 为某个客户端单独设置 access/refresh token 有效期（分钟），未设置则沿用全局默认值；
- 设置 `consent_required = false` 免展示同意页（记住授权的场景另见 `sso` 域）。

## 核心原理

### 1. 客户端校验（由 `auth` 域执行）

`AuthService::verify_client(client_id, secret, tenant_id)` 先按 `(tenant_id, client_id)` 查租户级客户端，找不到再回退平台级内置客户端；要求 `is_active = 1`；若 `client_type == "confidential"` 必须用 bcrypt 校验 `client_secret_hash`。公开客户端不返回密钥哈希，也不要求传密钥。

### 2. 双端权限与租户隔离

门户端 `tenant_of` 从已验签 JWT 取 `tenant_id`，要求非空；所有查询/更新/删除都带 `tenant_id` 条件。权限码为 `system:oauth-client:list/create/update/delete/toggle`。`built_in = 1` 的内置客户端**不可删除，也不可停用**（允许从停用状态重新启用）。

### 3. TTL 单位统一为分钟

`validate_ttl` 限制 access TTL 为 `0` 或 `1~10080` 分钟（7 天），refresh TTL 为 `0` 或 `1~525600` 分钟（1 年）；全局默认值接口 `GET /oauth-clients/defaults` 把 `refresh_token_expire_days * 1440` 折算成分钟返回给前端预填。更新语义：`None` 表示不修改，`Some(0)` 清空为 NULL 回退全局，`Some(n>0)` 写入 n 分钟（`ttl_or_null`）。

### 4. 字段与 JSON 列表

`redirect_uris`、`grant_types` 为 JSON 数组文本，输出 DTO `ClientOut::from_row` 解析为 `Vec<String>`；默认 `client_type = public`、`grant_types = ["password", "refresh_token"]`、`scopes = "openid profile api offline_access"`。

## 模块清单

| 文件         | 职责                                                                                                       |
| ------------ | ---------------------------------------------------------------------------------------------------------- |
| `mod.rs`     | 域声明与 `resp` 统一响应                                                                                   |
| `routes.rs`  | 5 条路由：`/oauth-clients`、`/oauth-clients/defaults`、`/oauth-clients/{id}`、`/oauth-clients/{id}/toggle` |
| `handler.rs` | `validate_ttl`、`defaults`、`tenant_of`、增删改查、启用停用与内置保护                                      |
| `dto.rs`     | `ClientCreate` / `ClientUpdate`（camelCase 入参）/ `ClientOut`（含 `from_row` 解析）                       |

## 数据库表设计

### `portal_auth_oauth_clients` — OAuth 客户端表

| 字段                                         | 类型              | 说明                                           |
| -------------------------------------------- | ----------------- | ---------------------------------------------- |
| `id` / `tenant_id`                           | varchar(36)       | UUID；`tenant_id` 为 NULL 表示平台级内置客户端 |
| `client_id`                                  | varchar(100)      | 客户端 ID（业务唯一）                          |
| `client_name` / `description` / `logo_url`   | varchar           | 应用名、说明、图标地址（供同意页展示）         |
| `consent_required`                           | tinyint(1)        | 是否必须展示同意页，默认 1                     |
| `client_type`                                | varchar(20)       | `confidential` 机密 / `public` 公开            |
| `client_secret_hash`                         | varchar(255) NULL | 机密客户端密钥 bcrypt 哈希；公开客户端不返回   |
| `redirect_uris` / `grant_types`              | text              | JSON 数组，回调地址精确匹配与授权模式白名单    |
| `scopes`                                     | text              | 允许的授权范围（仅白名单，不映射权限）         |
| `access_token_ttl` / `refresh_token_ttl`     | int NULL          | 令牌有效期（分钟），NULL 沿用全局配置          |
| `is_active` / `built_in`                     | tinyint(1)        | 启用状态与内置标记（内置不可删、不可停用）     |
| `created_at` / `updated_at` / `deleted_at`   | datetime          | 时间戳与软删                                   |
| `vk_id` / `vk_client_id` / `vk_scope_client` | varchar NULL      | 虚拟唯一键（软删后置 NULL）                    |

索引：`uk_scope_client(vk_scope_client) UNIQUE`（租户 + 客户端 ID）、`ix_system_oauth_clients_vk_id`。设计要点：虚拟唯一键让同一租户软删旧客户端后仍可重建同名 `client_id`。

## 接口清单

| 方法与路径                        | 权限码                       | 说明                                     |
| --------------------------------- | ---------------------------- | ---------------------------------------- |
| `GET /oauth-clients`              | `system:oauth-client:list`   | 当前租户客户端列表（公开客户端隐藏密钥） |
| `GET /oauth-clients/defaults`     | `system:oauth-client:list`   | 全局令牌有效期默认值（分钟）             |
| `POST /oauth-clients`             | `system:oauth-client:create` | 创建客户端                               |
| `PUT /oauth-clients/{id}`         | `system:oauth-client:update` | 更新信息与 TTL                           |
| `DELETE /oauth-clients/{id}`      | `system:oauth-client:delete` | 软删（内置不可删）                       |
| `POST /oauth-clients/{id}/toggle` | `system:oauth-client:toggle` | 启停（内置不可停用）                     |

## 与前端和其他域的协作

- 门户前端 `portal-system` 包的 `OAuthClientsPage.tsx` 提供配置界面；
- `auth` 域的 `verify_client` 读取本表校验客户端；`sso` 域的同意页读取 `client_name`、`description`、`logo_url`、`consent_required`；
- 运营端 `oauth_client` 域维护平台级默认配置，与门户端共用同一张表。

## 常见坑与扩展指引

1. `redirect_uris` 必须精确匹配（含协议、域名、端口与路径），不能做前缀模糊匹配，避免授权码劫持。
2. 公开客户端不要下发或要求 `client_secret`；机密客户端密钥只存哈希，创建后不再回显明文。
3. TTL 单位统一分钟，0 表示清空回退全局；不要把旧版「天」的配置直接写到客户端 TTL 字段。
