# 运营前端功能包总览

运营宿主 `apps/ops` 运行在 `:5182`，`/api` 代理到 `ops-api`（`:8001`）。宿主只做依赖声明与启动，页面由 `packages/ops-*` 业务包提供，按运营端菜单权限码自动装配。

## 包清单与职责

| 包 | 权限码 | 业务域 | 主要页面 |
|---|---|---|---|
| `@dovetail-dev/ops-dashboard` | `ops:dashboard:view` | 平台概览 | 身份条、可访问页面/权限点/角色指标卡、管理入口 |
| `@dovetail-dev/ops-logs` | `ops:log:list`、`ops:access-log:list`、`ops:error-log:list` | 运营日志 | 操作日志、访问日志、错误日志 |
| `@dovetail-dev/ops-system` | 运营用户/角色/菜单/租户/套餐/功能/门户用户/OAuth 客户端等 | 平台管理 | 运营用户、角色、菜单、租户、租户部门/岗位/成员、门户用户、套餐、功能与菜单映射、OAuth 客户端 |

## 与门户前端的共性与差异

- **共性**：同样遵守 `DovetailPackage` 契约、`views` 按权限码映射、只依赖 `@dovetail-dev/core` 与 `@dovetail-dev/ui`、网络统一走 `useDovetail().api`、样式引用 `var(--dovetail-*)`。
- **认证差异**：运营端走 `/auth/login`（JSON）+ `/auth/refresh` + `/auth/me`，没有租户切换；`core` 的 `OpsAuthStrategy` 已将该差异收口，业务包不感知。
- **视觉差异**：宿主根节点带 `[data-dovetail-target='ops']`，`tokens.css` 为运营端覆写品牌蓝色系（`--dovetail-primary: #1f5fbf` 等）。
- **业务隔离**：`ops-*` 与 `portal-*` 包互不依赖，各自持有实现副本，换取两端独立演进。

## 装配与验证

构建期插件按 `targets: ['ops']` 装配并输出 `dist/dovetail-permissions-ops.json`。本地 `pnpm -C apps/ops dev` 登录后，菜单树由 `/auth/menus` 下发，点击菜单按权限码渲染对应组件；未安装显示「页面未安装」，无权限显示 403。

## 域文档索引

- [运营台概览包 ops-dashboard](/domains/ops/frontend/dashboard)
- [日志审计包 ops-logs](/domains/ops/frontend/logs)
- [平台管理包 ops-system](/domains/ops/frontend/system)
