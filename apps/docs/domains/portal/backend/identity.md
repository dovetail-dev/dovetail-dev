# 门户后端 · 身份与权限域（identity）

> 代码位置：`rust-backends/portal-api/src/app/identity/`（权限目录扫描在 `portal-api/src/shared/catalog.rs`）

## 这个域解决什么问题

身份与权限域管理「**谁在这个租户里、能看什么页面、能点什么按钮、能看到哪些数据**」。它是门户端最基础的管理域，使用场景包括：

- 租户管理员在「用户管理」里查看本租户成员（姓名/手机按权限脱敏）、创建 7 天有效的邀请链接、批量启停或软删成员；
- 在「角色管理」里配置角色的数据范围（`self/team/dept/tenant`）、复制角色、给角色勾选菜单与按钮权限；
- 在「菜单管理」里维护目录/菜单/按钮三级树、按套餐功能模板一键生成菜单、回收站恢复误删菜单；
- 在「部门管理」「岗位管理」里维护租户组织架构树，供成员归属与数据范围过滤使用；
- 前端登录后调用 `/auth/menus` 获取动态侧边栏，调用 `/menus/permissions` 获取权限点清单供菜单管理页下拉使用。

## 核心原理

### 1. 全局身份 + 租户成员关系

一个人只有一个全局登录账号（`portal_system_users.username` 全局唯一），但可以在多个租户拥有独立的成员关系（`portal_system_user_tenants`）：每个租户内单独指定 `status`、`dept_id`、`position_id`，角色绑定放在 `portal_system_user_roles`（按 `tenant_id + user_id + role_id` 唯一）。**因此同一个账号在 A 租户是管理员、在 B 租户可能只是普通成员**；JWT 的 `tenant_id` 决定当前请求按哪套关系计算权限。

### 2. 权限点是怎么算出来的

`repository.rs::permissions_for` 用一条 SQL 把四张表串起来：

```text
portal_system_user_roles (按租户+用户)
  → portal_system_roles (active、未软删)
  → portal_system_role_menus
  → portal_system_menus (active、未软删、permission 非空)
```

取 `DISTINCT m.permission`，排序去重后作为该用户的 RBAC 权限点集合。`/oauth/userinfo` 返回该集合，前端路由守卫与按钮 `v-if` 都依赖它（**权限点是 `module:resource:action` 形式，不是角色码**）。`/menus/permissions` 则返回 `shared::catalog::permission_catalog()` 从后端代码静态扫描出的全量权限清单，供菜单管理页配置按钮权限时选择。

### 3. 数据范围（data_scope）多角色取最大

`data_scope_for` 查用户所有启用角色的 `data_scope`，按 `self(1) < team(2) < dept(3) < tenant(4)` 取最大值作为有效范围。业务域查询时再结合 `tenant_id`、`dept_id` 或虚拟团队成员 ID 落实行级过滤；`service.rs::visible_user_ids` 提供纯逻辑辅助。注意 JWT 中的 `data_scope` 只是签发快照，鉴权时以实时查询结果为准。

### 4. 动态菜单树与套餐对账

`GET /auth/menus` 的流程：

1. 取当前租户全部菜单，按 `sort` 用 `build_tree_ordered` 构造树；
2. 查该租户订阅套餐包含的已发布功能码（`common_tenant_plan_features` ⋈ `common_tenant_features` ⋈ `common_tenant_tenants`）；
3. `navigation_tree` 逐节点过滤：剔除 `button`、不可见、停用、`plan_state != active`、`feature_code` 不在套餐功能内、以及无权限的页面；目录仅在存在可访问子节点时保留。

菜单表上的 `feature_code` 与 `feature_node` 是与运营端功能模板对账的稳定标识，`uq_system_menus_feature_node(tenant_id, vk_feature_node)` 保证同一租户内同一个功能节点只生成一次菜单。`/menus/available-features` 与 `POST /menus/from-feature` 负责把功能模板展开成目录/菜单/按钮并落库。

### 5. 软删除、虚拟唯一键与回收站

业务表普遍含 `deleted_at` 与 `vk_*` 生成列（软删时 `vk_*` 置 NULL，未删时等于业务键），使「软删后重建同名用户/角色/菜单」不会撞唯一约束。菜单额外提供 `recyclable_menus` 与 `POST /menus/{id}/restore` 做回收站恢复；删除菜单前必须先删子级，内置角色（`is_builtin = 1`）不可删除。

### 6. 邀请与隐私脱敏

`POST /users/invitations` 生成随机令牌，**库里只存 SHA-256 哈希**（`vk_token_hash` 虚拟唯一），默认有效期 7 天（可配置 1~30 天），邀请人姓名取实时真实姓名/账号而非用户 ID。用户列表在 `enrich_user` 中按权限对姓名与手机号脱敏（`mask_name`、`mask_phone`），避免普通成员批量看到完整通讯录。

## 模块清单

| 文件 | 职责 |
|---|---|
| `mod.rs` | 域声明与子模块导出 |
| `routes.rs` | 43 条路由：用户、角色、菜单、部门、岗位、邀请与权限目录 |
| `handler.rs` | 全部 Axum handler（1072 行）：每个写操作先 `guard(state, headers, "<权限码>")` 校验当前用户权限，再做业务处理与统一响应 |
| `model.rs` | 域内通用输出结构与枚举声明，供 handler/repository 复用 |
| `service.rs` | 纯逻辑与工具：`guard`、`enrich_user`（脱敏）、`navigation_tree`、`build_tree_ordered`、`flatten_feature_menu` / `dedup_feature_specs`（功能模板展开）、`visible_user_ids`、`normalize_page`、`permission_catalog` 等 |
| `repository.rs` | SQLx 查询：`permissions_for`、`data_scope_for`、`list_users`、`list_roles`、`list_menus`、`list_depts`、`list_positions`、`soft_delete`、`set_status` |
| `dto.rs` | 请求/响应 DTO 与 `preserve_null` 反序列化辅助（区分「不更新」与「置空」） |
| `tests.rs` | 导航树过滤、树构造、权限可见性、脱敏、数据范围等单测 |

## 数据库表设计

### `portal_system_users` — 全局门户用户表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | varchar(36) PK | 全局用户 UUID |
| `username` | varchar(64) | 登录账号，全局唯一（通过 `vk_username`） |
| `password_hash` | varchar(255) | bcrypt 密码哈希 |
| `real_name` / `phone` / `email` | varchar | 姓名、手机、邮箱 |
| `last_login_at` | datetime NULL | 最近登录时间 |
| `created_at` / `updated_at` / `deleted_at` | datetime | 时间戳与软删 |
| `vk_id` / `vk_username` | varchar NULL | 虚拟唯一键，软删后置 NULL |

索引：`uq_system_users_vk_username(vk_username)`、`ix_system_users_username`、`PRIMARY(id)`。

### `portal_system_user_tenants` — 用户-租户成员关系表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | varchar(36) PK | 成员关系 UUID |
| `tenant_id` / `user_id` | varchar(36) | 所属租户与全局用户 |
| `status` | varchar(20) | `active` / `disabled` |
| `dept_id` / `position_id` | varchar(36) NULL | 该租户内的部门与岗位 |
| `created_at` / `updated_at` / `deleted_at` / `vk_id` / `vk_membership` | — | 时间戳、软删、`租户+用户` 虚拟唯一键 |

索引：`uq_system_user_tenants_vk_membership(vk_membership)`、`ix_system_user_tenants_{tenant_id,user_id,tenant_dept,tenant_status_created}`。设计要点：部门/岗位/状态按租户独立，不挂在全局用户表上。

### `portal_system_roles` — 租户角色表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | varchar(36) PK | 角色 UUID |
| `tenant_id` / `code` / `name` | varchar | 租户内唯一编码（`vk_code`）、角色名 |
| `data_scope` | varchar(20) | `self` / `team` / `dept` / `tenant` |
| `description` | varchar(500) NULL | 描述 |
| `is_builtin` | tinyint(1) | 内置角色不可删除 |
| `status` | varchar(20) | `active` / `disabled` |
| `deleted_at` / `vk_code` / `vk_id` | — | 软删与虚拟唯一键 |

索引：`vk_code(vk_code) UNIQUE`、`ix_system_roles_tenant_code`、`ix_system_roles_tenant_status_created`。

### `portal_system_user_roles` 与 `portal_system_role_menus` — 授权关联表

- `portal_system_user_roles(tenant_id, user_id, role_id)`：主键 `(tenant_id, user_id, role_id)`，有 `fk_system_user_roles_user` / `fk_system_user_roles_role` 索引。
- `portal_system_role_menus(role_id, menu_id)`：主键 `(role_id, menu_id)`，另有 `menu_id` 索引。

两张表是权限计算与数据范围聚合的连接枢纽，无独立时间戳/软删字段，撤权即删关联行。

### `portal_system_menus` — 菜单与权限点表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `parent_id` | varchar(36) | UUID 与父级 ID（NULL 为顶级） |
| `name` / `icon` / `sort` | — | 显示名、图标、排序 |
| `type` | varchar(20) | `directory` / `menu` / `button`（另有外链 link） |
| `path` / `url` | varchar | 前端路由路径（子级按父级拼接）或外链地址 |
| `permission` | varchar(100) NULL | 权限点编码，与后端代码扫描清单对齐 |
| `visible` / `status` / `plan_state` | — | 是否显示、启停、套餐状态（`active`/`suspended`） |
| `feature_code` / `feature_node` | varchar | 套餐功能码与模板节点键 |
| `tenant_id` / `deleted_at` / `vk_id` / `vk_feature_node` | — | 租户、软删与虚拟唯一键 |

索引：`uq_system_menus_feature_node(tenant_id, vk_feature_node) UNIQUE`、`ix_system_menus_{parent_id,permission,feature_code,tenant_parent}`。设计要点：菜单路径由本表下发，前端业务包只按 `permission` 匹配组件，不写死 URL。

### `portal_system_departments` — 部门表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `tenant_id` / `parent_id` | varchar(36) | 主键、租户、父部门（NULL 顶级） |
| `name` / `leader_id` / `sort` / `status` | — | 部门名、负责人、排序、启停 |
| `created_at` / `updated_at` / `deleted_at` / `vk_id` | — | 时间戳与软删 |

索引：`ix_system_departments_tenant_parent`、`ix_system_departments_tenant_status`。树查询与 `dept` 数据范围的子树遍历依赖 `parent_id` 索引。

### `portal_system_positions` — 岗位表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `tenant_id` / `dept_id` | varchar(36) | 主键、租户、所属部门 |
| `name` / `code` / `sort` / `status` | — | 岗位名、编码、排序、启停 |
| `created_at` / `updated_at` / `deleted_at` / `vk_id` | — | 时间戳与软删 |

### `portal_system_user_invitations` — 租户用户邀请表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `tenant_id` | varchar(36) PK | 邀请 ID 与所属租户 |
| `token_hash` | varchar(64) | 邀请令牌 SHA-256 摘要（`vk_token_hash` 虚拟唯一） |
| `invited_by` / `invited_by_name` | varchar | 邀请人 ID 与姓名快照（展示优先实时查询） |
| `role_ids` | json | 加入后授予的角色 ID 列表 |
| `dept_id` / `position_id` | varchar(36) NULL | 加入后的部门与岗位 |
| `expires_at` / `used_at` / `revoked_at` | datetime | 有效期（默认 7 天）、使用与撤销时间 |
| `created_at` / `updated_at` / `deleted_at` / `vk_id` | — | 时间戳与软删 |

## 接口清单

| 分组 | 代表路径 | 所需权限码 / 说明 |
|---|---|---|
| 用户 | `GET /users`、`GET/PUT/DELETE /users/{id}`、`POST /users/batch-status`、`/batch-delete` | `system:user:list` / `system:user:update` / `system:user:delete` |
| 邀请 | `POST /users/invitations` | `system:user:create`；返回一次性 token 与 `/invite/{token}` 路径 |
| 角色 | `GET/POST /roles`、`GET/PUT/DELETE /roles/{id}`、`POST /roles/{id}/copy`、`/batch-status`、`/batch-delete`、`GET /roles/options` | `system:role:*`；内置角色不可删 |
| 菜单 | `GET /auth/menus` | 登录后调用，返回按权限与套餐过滤后的导航树 |
| 菜单 | `GET /menus/tree`、`GET /menus/permissions`、`GET /menus/available-features`、`POST /menus/from-feature`、`GET/POST /menus`、`PUT/DELETE /menus/{id}`、`POST /menus/{id}/restore`、`GET /menus/recyclable` | `system:menu:list` / `system:menu:create` / `system:menu:update` / `system:menu:delete` |
| 权限目录 | `GET /internal/catalog` | 内部目录读取（配合套餐功能对账） |
| 部门 | `GET /departments/tree`、`/options`、`POST /departments`、`PUT/DELETE /departments/{id}`、`/batch-status`、`/batch-delete` | `system:dept:*` |
| 岗位 | `GET /positions`、`/options`、`POST /positions`、`PUT/DELETE /positions/{id}`、`/batch-status`、`/batch-delete` | `system:position:*` |

## 与前端和其他域的协作

- 前端 `PortalOAuthStrategy.loadProfile` 调用 `/auth/menus`，`core` 按菜单 `permission` 匹配已装配包的 `views`；`portal-system` 包的用户/角色/菜单/部门/岗位页面调用管理接口。
- 认证域 `auth` 创建邀请时依赖本域的角色、部门、岗位校验；登录与 `/oauth/userinfo` 直接使用本域的 `permissions_for`、`data_scope_for` 与成员关系。
- 运营端 `ops-api` 的 `tenant_user`、`portal_user`、`tenant_department`、`tenant_position`、`menu` 域会直接读写这些共享表。

## 常见坑与扩展指引

1. 新增页面或按钮权限时，必须在后端代码扫描目录（`shared::catalog::permission_catalog`）与前端业务包 `dovetail.permissions` 同时登记，否则菜单管理页选不到该权限码，或页面渲染为「页面未安装」。
2. 软删表重建记录依赖 `vk_*` 生成列；新增唯一业务键时同步设计对应 `vk_*` 列与唯一索引，不要直接在真实列上加 UNIQUE。
3. `navigation_tree` 中目录节点只有存在可访问子节点才保留；`/auth/menus` 返回的是导航树（剔除按钮），而 `/menus/tree` 返回完整管理树。
4. 用户列表脱敏在 `enrich_user` 完成，新增用户输出字段时检查是否需要按权限脱敏。
5. `GET /users` 与 `GET /roles` 共用 `UserListQuery`，分页字段为 `page_no`/`page_size`（同时通过 `#[serde(alias = "page")]` / `alias = "size"` 兼容 `page`/`size`）。Axum `Query` 会静默忽略未声明字段，前端传错参数名不会报错，但会恒定返回第 1 页；新增筛选条件时须前后端同提交对齐。
