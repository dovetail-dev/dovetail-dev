# 门户后端功能域总览

门户后端 `portal-api` 监听 `0.0.0.0:8000`，是**租户内业务与身份的入口**：企业员工在这里登录、切换租户、查看任务、上传文件、生成报告，租户管理员在这里维护本租户的用户、角色、菜单、部门、岗位和套餐功能。

与之相对，运营后端 `ops-api`（:8001）面向平台运营人员，管理全局租户、运营账号、套餐与功能字典；两者共享同一个 MySQL 数据库 `task_workbench`，并通过 `common` 库复用配置、安全、响应信封和租户上下文。

## 一段请求是怎么走完的

以「员工打开任务列表」为例，可以理解为六层接力：

```text
浏览器 (portal :5180)
  │  Authorization: Bearer <access_token>
  ▼
portal-api :8000  /api/v1/tasks
  ├─ 1. CORS / RequestId / CatchPanic 等横切中间件
  ├─ 2. 鉴权中间件：校验 HS256 JWT 签名、过期时间、jti 吊销状态
  ├─ 3. 租户上下文：从已验签 JWT 取 tenant_id、user_id、data_scope 注入请求上下文
  ├─ 4. 权限校验：按路由所需权限码检查用户角色菜单集合
  ├─ 5. Handler → Service → Repository（SQLx 参数化 SQL，自动带 tenant_id 条件）
  └─ 6. 统一响应信封 { code: 0, message: "ok", data: ... }
  ▼
MySQL task_workbench
```

几个关键原则，后面每个域都会反复出现：

1. **用户是全局身份，权限是租户内身份**：`portal_system_users` 保存一个人唯一的登录账号，同一个人可以属于多个租户（关系在 `portal_system_user_tenants`）；JWT 中的 `tenant_id` 决定这次请求「以哪个租户的身份」访问数据。
2. **租户隔离是硬约束**：业务查询默认带 `tenant_id`；只有平台级管理或跨租户统计才显式使用 `all_tenants`。
3. **数据范围是真拦截**：`data_scope` 取 `self / team / dept / tenant`，在 SQL 层限制可见行（例如「仅本人」），而不是只在前端隐藏按钮。
4. **软删除 + 虚拟唯一键**：业务表普遍用 `deleted_at` 标记删除；为了在软删后仍允许创建同名记录，唯一约束常以 `vk_*` 生成列实现（把 `deleted_at` 或删除标记纳入唯一键计算）。
5. **契约对齐**：路由同时挂在 `/api/v1` 与根路径；业务响应用统一信封，唯独 OAuth 协议端点（`/oauth/token`、`/oauth/authorize`、`/oauth/revoke`）按 RFC 6749 返回原生 JSON。

## 代码布局

```text
rust-backends/
├── common/src/                 # 共享库：config / app/<能力域> / middleware / shared
├── portal-api/src/
│   ├── main.rs                 # 启动入口：加载 .env、连接数据库、挂路由
│   ├── router.rs               # 顶层路由：/api/v1 与根路径同时挂载
│   ├── state.rs                # AppState（连接池、仓储、配置）
│   ├── config.rs               # 环境变量配置
│   ├── middleware/             # 鉴权、权限校验、响应处理
│   ├── shared/                 # 树构造、权限目录等通用工具
│   └── app/<业务域>/           # 每个业务域一套标准文件
│       ├── mod.rs              # 域声明与模块导出
│       ├── model.rs            # 领域模型 + 数据库行映射
│       ├── dto.rs              # 请求/响应结构
│       ├── repository.rs       # SQLx 查询与写入
│       ├── service.rs          # 业务逻辑（状态机、规则校验）
│       ├── handler.rs          # Axum handler（参数解析、调用 service）
│       ├── routes.rs           # 路由表（静态路径在前）
│       └── tests.rs            # 领域单测
```

`common/src/lib.rs` 用 `pub use` 保留 `common::security / error / response / config / db / cors / auth / tenant / data_scope / pagination / login_guard` 兼容别名；业务域代码看到的仍是这些稳定路径。

## 业务域与数据库表速查

| 业务域         | 目录               | 负责什么                                                               | 主要数据库表                                                                                                                                                                                                                                        |
| -------------- | ------------------ | ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 认证与会话     | `app/auth`         | 登录、OAuth 令牌、MFA、会话吊销、邀请注册                              | `portal_auth_sessions`、`portal_auth_login_attempts`、`portal_auth_mfa_settings`、`portal_auth_oauth_refresh_tokens`、`portal_auth_oauth_revoked_tokens`                                                                                            |
| 身份与权限     | `app/identity`     | 用户、角色、菜单、部门、岗位、租户成员与邀请、管理员会话查询与强制退出 | `portal_system_users`、`portal_system_roles`、`portal_system_menus`、`portal_system_user_roles`、`portal_system_role_menus`、`portal_system_user_tenants`、`portal_system_user_invitations`、`portal_system_departments`、`portal_system_positions` |
| 任务管理       | `app/task`         | 任务主表、执行人、进展日志、附件、站内通知、仪表盘与逾期调度           | `portal_task_tasks`、`portal_task_assignees`、`portal_task_progress_logs`、`portal_task_attachments`、`portal_task_notifications`                                                                                                                   |
| 虚拟团队       | `app/team`         | 跨部门虚拟团队、成员维护与业务域生命周期钩子                           | `portal_system_teams`、`portal_system_team_members`                                                                                                                                                                                                 |
| 文件管理       | `app/file`         | 存储配置（LOCAL/S3）、文件上传下载与配额                               | `portal_file_configs`、`portal_file_files`                                                                                                                                                                                                          |
| 报告生成       | `app/report`       | 模型配置、报告模板、匿名化与异步生成、导出                             | `portal_system_model_configs`、`portal_task_report_templates`、`portal_task_report_reports`                                                                                                                                                         |
| 日志审计       | `app/log`          | 操作日志、访问日志、错误日志查询                                       | `portal_log_operation_logs`、`portal_log_access_logs`、`portal_log_error_logs`                                                                                                                                                                      |
| 套餐与权限目录 | `app/plan`         | 当前租户套餐、配额与可用功能点                                         | `common_tenant_plans`、`common_tenant_plan_features`、`common_tenant_plan_subscriptions`、`common_tenant_features`、`common_tenant_tenants`                                                                                                         |
| OAuth 客户端   | `app/oauth_client` | 租户级第三方接入客户端配置与默认值                                     | `portal_auth_oauth_clients`                                                                                                                                                                                                                         |
| SSO 授权       | `app/sso`          | 授权码、PKCE、同意页、记忆授权与取消授权                               | `portal_auth_oauth_authorization_codes`、`portal_auth_oauth_authorization_grants`                                                                                                                                                                   |
| 社交登录       | `app/social`       | GitHub/微信/钉钉三方登录与账号绑定                                     | `portal_auth_social_clients`、`portal_auth_social_users`、`portal_auth_social_bindings`、`portal_auth_social_states`                                                                                                                                |
| 租户初始化     | `app/internal`     | 新租户 bootstrap 数据初始化（内部调用）                                | 复用上述各域表                                                                                                                                                                                                                                      |

## 数据库设计通用约定

- 字符集统一 `utf8mb4` / `utf8mb4_unicode_ci`；含中文的 `docker exec mysql` 必须加 `--default-character-set=utf8mb4`，检验乱码以 HEX 为准。
- 业务表普遍含 `id`、租户字段 `tenant_id`、`created_at`、`updated_at`、`deleted_at`；`vk_*` 为虚拟唯一键，用于「软删后允许重建同名记录」。
- 金额/配额类统计注意 `SUM(int)` 在 SQLx 中读为 `i64`，必要时 `CAST(... AS SIGNED)`。
- 表与字段的中文 COMMENT 是数据字典的一部分，新增表/字段须同步补齐。

## 本地运行与验证

```bash
cd rust-backends
cargo run -p portal-api          # 启动 :8000，日志出现 database connected 才算完整挂载
cargo test --workspace           # 全量单测
node scripts/dev-watch.mjs portal # 保存即重启（停旧进程后 cargo run）
```

启动时若数据库不可用，服务会降级为只挂 `/health`，此时 `/api/v1/*` 全部 404；先确认 Docker 容器 `mysql` 正常，再从源码重启。

## 域文档索引

后续按域逐一补齐（每篇覆盖域内每个模块的原理、表设计与使用场景）：

- [认证与会话 auth](/domains/portal/backend/auth)
- [身份与权限 identity](/domains/portal/backend/identity)
- [任务管理 task](/domains/portal/backend/task)
- [虚拟团队 team](/domains/portal/backend/team)
- [文件管理 file](/domains/portal/backend/file)
- [报告生成 report](/domains/portal/backend/report)
- [日志审计 log](/domains/portal/backend/log)
- [套餐与权限目录 plan](/domains/portal/backend/plan)
- [OAuth 客户端 oauth_client](/domains/portal/backend/oauth_client)
- [SSO 授权 sso](/domains/portal/backend/sso)
- [社交登录 social](/domains/portal/backend/social)
- [租户初始化 internal](/domains/portal/backend/internal)
