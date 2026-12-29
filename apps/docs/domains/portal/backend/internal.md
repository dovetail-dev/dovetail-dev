# 门户后端 · 租户初始化域（internal）

> 代码位置：`rust-backends/portal-api/src/app/internal/`

## 这个域解决什么问题

internal 域提供一个**内部专用的幂等初始化接口**：当运营端创建一个新租户时，目录服务调用 `POST /internal/tenants/{tenant_id}/bootstrap`，为新租户一次性生成开箱即用的基础身份数据，避免每个新租户从零手工配置。

典型使用场景：运营人员在运营台新建租户 → 运营后端通过内部令牌调用门户 bootstrap → 新租户立刻拥有内置角色、示例部门/岗位、工作台菜单与 Web 登录 OAuth 客户端 → 管理员即可邀请员工加入。

## 核心原理

### 1. 内部服务鉴权

不接受普通用户 JWT，而是校验请求头 `x-catalog-token` 与配置中的 `CATALOG_SERVICE_TOKEN` 一致（`service.rs::verify_token`）；配置为空时直接拒绝。该令牌与 `common/src/app/catalog` 的目录服务共用，属于**服务间调用凭证**，不暴露给浏览器端。

### 2. 幂等引导流程

`handler.rs::bootstrap` 先确认租户存在且未软删，然后按「存在则复用、不存在则创建」逐项初始化：

| 步骤 | 内容 | 幂等依据 |
|---|---|---|
| 1 | 4 个内置角色（`is_builtin = 1`）：`tenant_admin`(`tenant`)、`team_leader`(`team`)、`dept_leader`(`dept`)、`member`(`self`) | `tenant_id + code` |
| 2 | 3 个示例部门：综合管理部、研发中心、产品组（挂研发中心下） | `tenant_id + name` |
| 3 | 3 个示例岗位：普通成员、团队负责人、部门负责人，并关联部门 | `tenant_id + code` |
| 4 | 若租户尚无菜单，补一条「工作台」菜单（`/dashboard`，`dashboard:view`） | 菜单数为 0 |
| 5 | 角色-菜单授权：`tenant_admin` 授权全部菜单；`member` 授权 `dashboard:view` | `INSERT IGNORE` 主键去重 |
| 6 | 租户级内置 `web` OAuth 客户端（`public`、`built_in = 1`，支持 password/authorization_code/refresh_token） | `tenant_id + client_id='web'` |

步骤 3 还会修补历史岗位缺失 `dept_id` 的情况。整个接口可重复调用，不会重复插入角色或菜单，也不会覆盖管理员后续修改。

## 模块清单

| 文件 | 职责 |
|---|---|
| `mod.rs` | 域声明与导出 |
| `routes.rs` | 单条内部路由 `POST /internal/tenants/{tenant_id}/bootstrap` |
| `service.rs` | 种子常量 `BUILTIN_ROLES` / `BUILTIN_DEPARTMENTS` / `BUILTIN_POSITIONS`、`verify_token`、`resp` |
| `handler.rs` | `bootstrap`：按序幂等写入内置角色、部门、岗位、菜单、角色菜单关联与内置 OAuth 客户端 |
| `tests.rs` | 种子数据唯一性/一致性、令牌校验、bootstrap 幂等性单测 |

## 数据库表设计

本域**没有独立表**，全部写入其他域的表：

- `portal_system_roles`（见 `identity` 域）：内置角色与 `data_scope`
- `portal_system_departments` / `portal_system_positions`：示例组织与岗位
- `portal_system_menus` / `portal_system_role_menus`：工作台菜单与初始授权
- `portal_auth_oauth_clients`（见 `oauth_client` 域）：租户内置 `web` 公开客户端
- `common_tenant_tenants`：确认租户存在

## 接口清单

| 方法与路径 | 鉴权 | 说明 |
|---|---|---|
| `POST /internal/tenants/{tenant_id}/bootstrap` | `x-catalog-token` == `CATALOG_SERVICE_TOKEN` | 幂等初始化新租户基础数据，返回 `{tenant_id, bootstrapped: true}` |

## 与前端和其他域的协作

- 由运营端（目录服务）在租户创建后调用，不参与前端直接交互；
- 初始化出的内置角色、菜单与 `web` 客户端分别被 `identity`、`auth`、`sso` 域消费；内置角色不可删除，内置 OAuth 客户端不可删除/停用。

## 常见坑与扩展指引

1. bootstrap 必须保持幂等：新增种子数据时沿用「先查后插」或 `INSERT IGNORE`，避免重复调用造成重复记录。
2. 修改 `BUILTIN_ROLES` 的 `data_scope` 会影响新租户默认权限边界，需同步评估 `data_scope` 真拦截逻辑。
3. 服务间令牌只在服务端传递，**不要下发到前端或写入公开配置**；如需轮换令牌，`CATALOG_SERVICE_TOKEN` 两端须同步更新。
