# 包清单

全部发布在 GitHub Packages（`https://npm.pkg.github.com`），scope 与 GitHub 组织同名。

各业务包的逐模块原理、接口与使用场景见 [功能域文档总览](/domains/index)。

## 底座（两端共用）

| 包                   | 说明                                                                                                  |
| -------------------- | ----------------------------------------------------------------------------------------------------- |
| `@dovetail-dev/core` | 框架壳：DovetailApp、ApiClient（ky）、双认证策略、useDovetail、构建期发现插件与 dovetailPreset        |
| `@dovetail-dev/ui`   | 设计系统：`--dovetail-*` tokens、Button/Input/Card/Badge 等基础组件、DataTable、FilterBar、FormDrawer |

## 门户端（portal）

| 包                               | targets | 权限码                                                                                              | 说明                                                                        | 域文档                                     |
| -------------------------------- | ------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------ |
| `@dovetail-dev/portal-dashboard` | portal  | `dashboard:view`                                                                                    | 工作台概览：会话/菜单统计                                                   | [概览](/domains/portal/frontend/dashboard) |
| `@dovetail-dev/portal-file`      | portal  | `file:list:view`、`file:config:view`                                                                | 文件列表与本地/S3 存储配置                                                  | [文件](/domains/portal/frontend/file)      |
| `@dovetail-dev/portal-logs`      | portal  | `system:operation:list`、`system:access:list`、`system:error:list`                                  | 操作日志、访问日志、错误日志                                                | [日志](/domains/portal/frontend/logs)      |
| `@dovetail-dev/portal-task`      | portal  | `task:dashboard:view`、`task:list:view`、`notification:view`、`report:view`、`report-template:view` | 任务工作台、消息中心、报告生成与模板                                        | [任务](/domains/portal/frontend/task)      |
| `@dovetail-dev/portal-system`    | portal  | `system:user:list` 等 10 个菜单权限点                                                               | 租户自助管理：用户/角色/菜单/部门/岗位/团队/套餐/三方登录/模型/OAuth 客户端 | [系统](/domains/portal/frontend/system)    |

## 运营端（ops）

| 包                            | targets | 权限码                                                      | 说明                                                             | 域文档                                  |
| ----------------------------- | ------- | ----------------------------------------------------------- | ---------------------------------------------------------------- | --------------------------------------- |
| `@dovetail-dev/ops-dashboard` | ops     | `ops:dashboard:view`                                        | 平台概览：身份条、可访问页面/权限点/角色指标卡、管理入口         | [概览](/domains/ops/frontend/dashboard) |
| `@dovetail-dev/ops-logs`      | ops     | `ops:log:list`、`ops:access-log:list`、`ops:error-log:list` | 操作日志、访问日志、错误日志                                     | [日志](/domains/ops/frontend/logs)      |
| `@dovetail-dev/ops-system`    | ops     | `ops:tenant:list` 等 11 个菜单权限点                        | 平台管理：租户/套餐/功能/租户组织/门户用户/运营权限/OAuth 客户端 | [系统](/domains/ops/frontend/system)    |

## 工具

| 包                         | 说明                                                                                                     |
| -------------------------- | -------------------------------------------------------------------------------------------------------- |
| `@dovetail-dev/create-app` | 脚手架：`npm create @dovetail-dev/app` 一键生成门户/运营宿主项目，默认带 pnpm workspace 与本地示例业务包 |

## 命名规则

- 底座固定两个：`core`、`ui`，不承载业务；
- 业务包必须带端前缀 `portal-*` / `ops-*`，一个业务域一个包；
- 业务包之间零依赖（只依赖 core/ui），保证装拆互不影响；
- `package.json` 中的 `dovetail` 字段声明 `targets` 与 `permissions`，是构建期发现的依据。
