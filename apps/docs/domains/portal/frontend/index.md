# 门户前端功能包总览

门户宿主 `apps/portal` 运行在 `:5180`，`/api` 代理到 `portal-api`（`:8000`）。宿主本身只声明依赖与启动 `DovetailApp`，所有业务页面由 `packages/portal-*` 业务包提供，按后端下发的菜单权限码自动装配。

## 包清单与职责

| 包 | 权限码 | 业务域 | 主要页面 |
|---|---|---|---|
| `@dovetail-dev/portal-dashboard` | `dashboard:view` | 工作台概览 | 概览统计 |
| `@dovetail-dev/portal-task` | `task:dashboard:view`、`task:list:view`、`notification:view`、`report:view`、`report-template:view` | 任务、通知、报告 | 任务仪表盘、任务列表与详情、消息中心、报告生成、报告模板 |
| `@dovetail-dev/portal-file` | `file:list:view`、`file:config:view` | 文件管理 | 文件列表、存储配置 |
| `@dovetail-dev/portal-logs` | `system:operation:list`、`system:access:list`、`system:error:list` | 日志审计 | 操作日志、访问日志、错误日志 |
| `@dovetail-dev/portal-system` | 用户/角色/菜单/部门/岗位/团队/模型配置/套餐/OAuth/社交等 | 租户设置 | 用户、角色、菜单、部门、岗位、团队、模型配置、我的套餐、OAuth 客户端、社交登录配置 |

## 所有业务包共同遵守的约定

1. **manifest 是装配入口**：`package.json` 声明 `"dovetail": { "package": true, "targets": ["portal"], "permissions": [...] }` 并导出 `"./manifest": "./src/manifest.ts"`；manifest 用 `satisfies DovetailPackage`，`views` 的 key 是后端权限码，不写死路由 path。
2. **只依赖 core/ui**：业务包之间零依赖，公共能力通过 `useDovetail()` 获取（`api`、`auth`、`notify`、`confirm`、`config`、`pages`）。
3. **网络统一走 `useDovetail().api`**：内置 token 注入、401 single-flight 刷新重放、`{code,message,data}` 信封解包；数据获取用 TanStack Query，表单用 react-hook-form + zod。
4. **视觉值一律用 `var(--dovetail-*)`**：token 定义在 `packages/ui/src/tokens.css`，样式文件用 `dt-<pkg>-` 前缀或 CSS Modules，禁止硬编码颜色/字体/圆角/间距。
5. **认证策略收口在 core**：门户走 OAuth password grant（`/oauth/token`、`/oauth/userinfo`），支持租户选项与切换；业务包不写认证地址。

## 页面怎么被渲染

```text
登录 → /oauth/token 拿到 access/refresh
     → /oauth/userinfo + /auth/menus 拿到用户与菜单树
     → flattenMenus 生成动态路由
     → 菜单 permission 匹配已装配包的 views[permission]
     → 命中则渲染组件；无对应包显示「页面未安装」；无权限显示 403
```

构建期插件扫描 `packages/*` 与 `node_modules/@dovetail-dev/*`，输出 `dist/dovetail-permissions-portal.json` 供权限审计。

## 域文档索引

- [工作台概览 dashboard](/domains/portal/frontend/dashboard)
- [任务工作台 task](/domains/portal/frontend/task)
- [文件管理 file](/domains/portal/frontend/file)
- [日志审计 logs](/domains/portal/frontend/logs)
- [系统管理 system](/domains/portal/frontend/system)
