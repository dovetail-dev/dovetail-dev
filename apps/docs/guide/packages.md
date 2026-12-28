# 包清单

全部发布在 GitHub Packages（`https://npm.pkg.github.com`），scope 与 GitHub 组织同名。

## 底座（两端共用）

| 包                   | 说明                                                                                                  |
| -------------------- | ----------------------------------------------------------------------------------------------------- |
| `@dovetail-dev/core` | 框架壳：DovetailApp、ApiClient（ky）、双认证策略、useDovetail、构建期发现插件与 dovetailPreset        |
| `@dovetail-dev/ui`   | 设计系统：`--dovetail-*` tokens、Button/Input/Card/Badge 等基础组件、DataTable、FilterBar、FormDrawer |

## 门户端（portal）

| 包                               | targets | 权限码                                        | 说明                           |
| -------------------------------- | ------- | --------------------------------------------- | ------------------------------ |
| `@dovetail-dev/portal-dashboard` | portal  | `dashboard:view`                              | 工作台概览：会话/菜单统计      |
| `@dovetail-dev/portal-logs`      | portal  | `system:operation:list`、`system:access:list` | 操作日志、访问日志（分页表格） |

## 运营端（ops）

| 包                            | targets | 权限码                                                      | 说明                                         |
| ----------------------------- | ------- | ----------------------------------------------------------- | -------------------------------------------- |
| `@dovetail-dev/ops-dashboard` | ops     | `ops:dashboard:view`                                        | 平台概览：租户数、运营用户数（真实接口数据） |
| `@dovetail-dev/ops-logs`      | ops     | `ops:log:list`、`ops:access-log:list`、`ops:error-log:list` | 操作日志、访问日志、错误日志                 |

## 工具

| 包                         | 说明                                                                |
| -------------------------- | ------------------------------------------------------------------- |
| `@dovetail-dev/create-app` | 脚手架：`npm create @dovetail-dev/app` 一键生成 portal/ops 宿主项目 |

## 命名规则

- 底座固定两个：`core`、`ui`，不承载业务；
- 业务包必须带端前缀 `portal-*` / `ops-*`，一个业务域一个包；
- 业务包之间零依赖（只依赖 core/ui），保证装拆互不影响；
- `package.json` 中的 `dovetail` 字段声明 `targets` 与 `permissions`，是构建期发现的依据。
