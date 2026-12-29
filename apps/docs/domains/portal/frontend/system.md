# 门户前端 · 系统管理包（portal-system）

> 代码位置：`dovetail-dev/packages/portal-system/`

## 这个包解决什么问题

门户端「租户自助管理」的全部页面集合：租户管理员在本包维护用户、角色、菜单、部门、岗位、虚拟团队，查看本租户会话并强制退出用户，查看自己的套餐，配置三方登录、LLM 模型与 OAuth 客户端。十一个菜单页面按后端权限码装配，对应后端 [身份与权限域](/domains/portal/backend/identity)、[认证与会话域](/domains/portal/backend/auth)、[虚拟团队域](/domains/portal/backend/team)、[套餐域](/domains/portal/backend/plan)、[OAuth 客户端域](/domains/portal/backend/oauth_client)、[社交登录域](/domains/portal/backend/social) 与 [报告生成域](/domains/portal/backend/report)。

## 装配契约（manifest.ts）

| 权限码                      | 页面                | 中文名 / 分组               |
| --------------------------- | ------------------- | --------------------------- |
| `system:user:list`          | `UsersPage`         | 用户管理 / 系统管理         |
| `system:role:list`          | `RolesPage`         | 角色管理 / 系统管理         |
| `system:menu:list`          | `MenusPage`         | 菜单管理 / 系统管理         |
| `system:dept:list`          | `DeptPage`          | 部门管理 / 系统管理         |
| `system:position:list`      | `PositionPage`      | 岗位管理 / 系统管理         |
| `system:team:list`          | `TeamPage`          | 团队管理 / 系统管理         |
| `system:my-plan:view`       | `MyPlanPage`        | 我的套餐 / 系统管理         |
| `system:session:list`       | `SessionsPage`      | 会话管理 / OAuth / 系统管理 |
| `system:social-client:list` | `SocialClientsPage` | 三方登录 / 系统管理         |
| `system:model-config:view`  | `ModelConfigPage`   | 模型配置 / 系统管理         |
| `system:oauth-client:list`  | `OAuthClientsPage`  | 应用管理 / OAuth / 系统管理 |

侧栏菜单为三级结构：「系统管理」→「OAuth」（目录 `/system/oauth`，无权限码）→「应用管理」（`/system/oauth-client`）与「会话管理」（`/system/sessions`）。目录由后端 bootstrap 与存量迁移幂等建立，权限码与页面路由保持不变。

## 逐模块说明

| 文件                                                           | 职责与关键交互                                                                                                                                                                                                                                                                        |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pages/user/UsersPage.tsx`                                     | 用户列表（姓名/手机按 `data_scope` 脱敏）、编辑资料、批量启停/删除、`POST /users/invitations` 生成 7 天邀请链接（含 `/invite/{token}` 路径与有效期）                                                                                                                                  |
| `pages/role/RolesPage.tsx`                                     | 角色列表与 CRUD、`data_scope` 选择（`self/team/dept/tenant`）、复制角色、菜单与按钮权限勾选、批量启停/删除；内置角色不可删                                                                                                                                                            |
| `pages/menus/MenusPage.tsx`                                    | 菜单树管理（目录/菜单/按钮）、权限点来自 `GET /menus/permissions`（后端代码扫描清单）、套餐功能模板 `GET /menus/available-features` 与 `POST /menus/from-feature`、回收站 `GET /menus/recyclable` 与 `POST /menus/{id}/restore`；删除父菜单须先删子级                                 |
| `pages/dept/DeptPage.tsx`                                      | 部门树（`GET /departments/tree`）、新建/编辑/删除、批量启停/删除；支撑 `dept` 数据范围与任务部门隔离                                                                                                                                                                                  |
| `pages/position/PositionPage.tsx`                              | 岗位列表与选项（`GET /positions/options`）、按部门关联、批量操作                                                                                                                                                                                                                      |
| `pages/team/TeamPage.tsx`                                      | 虚拟团队列表/我参与的团队、新建/编辑/删除、可选成员 `GET /teams/available-users`、`PUT /teams/{id}/members` 整体替换成员、`POST /teams/{id}/transfer` 转移所有者                                                                                                                      |
| `pages/my-plan/MyPlanPage.tsx`                                 | 只读展示 `GET /auth/plan`：当前套餐、配额上限、包含功能、订阅状态与到期时间                                                                                                                                                                                                           |
| `pages/session/SessionsPage.tsx`                               | 本租户会话管理（`GET /sessions` 分页、关键字/状态/用户过滤、查询/重置）：行操作「强制退出」（`POST /sessions/revoke`）与「下线该用户」（`POST /sessions/revoke-user`）、勾选批量「强制退出所选」（`POST /sessions/batch-revoke`）；按钮权限 `system:session:revoke`，当前会话自动跳过 |
| `pages/social-clients/SocialClientsPage.tsx`                   | 三方登录应用配置（github/gitee/wechat/dingtalk/oidc）：`client_id`、密钥（不回显）、`extra_config`、`auto_register`、`enabled`                                                                                                                                                        |
| `pages/model-config/ModelConfigPage.tsx`                       | 租户 LLM 模型配置：OpenAI 兼容 `base_url`、`model_name`、`api_key`（脱敏不回显）、`temperature`、`max_tokens`、`timeout_seconds`、默认模型、备用模型与 `POST /model-configs/{id}/test` 连通性测试                                                                                     |
| `pages/oauth-clients/OAuthClientsPage.tsx`                     | 租户级 OAuth 客户端：名称/说明/图标/logo、公开或机密类型、`redirect_uris`、`grant_types`、`scopes`、`consent_required`、access/refresh TTL（分钟，0 沿用全局）、启停；公开客户端隐藏密钥，内置客户端不可删/停用                                                                       |
| `components/`、`utils/`                                        | 通用分页器、筛选行、错误提示、树构造与表单辅助组件                                                                                                                                                                                                                                    |
| `types.ts`                                                     | 各页面请求/响应 DTO 类型                                                                                                                                                                                                                                                              |
| `manifest.ts` / `views.tsx` / `index.ts` / `styles/system.css` | 装配清单、导出与 `dt-sys-` 前缀样式                                                                                                                                                                                                                                                   |

## 权限与交互约定

- 所有按钮通过 `auth.hasPermission(...)` 控制显隐，批量操作按钮有权限即常驻并显示「已选 N」；
- 筛选行均提供「重置」；列表、表单、抽屉统一走 `useDovetail().api` 与统一错误提示；
- 涉及删除、恢复、主配置切换、钥匙吊销等操作前调用 `useDovetail().confirm` 二次确认；
- 密钥类字段（OAuth 客户端密钥、三方应用密钥、LLM API Key）编辑时不回显明文，留空表示不修改。

## 与后端和其他域的协作

| 页面                     | 后端文档                                               |
| ------------------------ | ------------------------------------------------------ |
| 用户/角色/菜单/部门/岗位 | [身份与权限域](/domains/portal/backend/identity)       |
| 会话管理                 | [认证与会话域](/domains/portal/backend/auth)           |
| 团队                     | [虚拟团队域](/domains/portal/backend/team)             |
| 我的套餐                 | [套餐与权限目录域](/domains/portal/backend/plan)       |
| OAuth 客户端             | [OAuth 客户端域](/domains/portal/backend/oauth_client) |
| 三方登录                 | [社交登录域](/domains/portal/backend/social)           |
| 模型配置                 | [报告生成域](/domains/portal/backend/report)           |

## 常见坑与扩展指引

1. 菜单管理页的权限点下拉来自后端代码扫描清单；新增页面/按钮权限时须先更新后端权限目录与 `manifest.permissions`，否则这里无法配置。
2. 团队成员是整体替换语义；OAuth 客户端 TTL 单位是分钟，0 表示清空回退全局默认值。
3. 新增系统管理页面时按「建组件 → `views.tsx` 导出 → `manifest.ts` 登记 views/pages/permissions → 后端菜单与权限点」的顺序接入，并在同一提交中更新对应文档。
4. `UsersPage`、`RolesPage` 与 `DeptPage` 调 `api/v1/users`、`api/v1/roles` 时须传 `page_no`/`page_size`（后端 `UserListQuery` 字段；`DeptPage` 用 `page_no:1, page_size:200` 拉取用户下拉）。传 `page`/`size` 会被 Axum 静默忽略，导致翻页无变化或下拉只显示 20 条。
