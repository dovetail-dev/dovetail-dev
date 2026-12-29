# 门户前端 · 工作台概览包（portal-dashboard）

> 代码位置：`dovetail-dev/packages/portal-dashboard/`

## 这个包解决什么问题

门户登录后的首个页面，让员工快速确认「当前以哪个租户、哪个账号、什么角色登录，有多少可访问页面与权限点」，并提供常用管理入口。它不调用任何业务接口，纯粹把 `core` 已加载的身份上下文可视化。

## 模块清单

| 文件 | 职责 |
|---|---|
| `manifest.ts` | 声明 `id: 'portal-dashboard'`、`targets: ['portal']`、`permissions: ['dashboard:view']`，`views['dashboard:view'] = DashboardPage`，`pages` 登记「概览/工作台」 |
| `pages/dashboard/DashboardPage.tsx` | 页面主组件：身份条、四张指标卡、管理入口快捷卡片 |
| `pages/dashboard/dashboard.css` | 页面样式（`dt-dash-` 前缀，引用 `var(--dovetail-*)`） |
| `index.ts` | 导出 `DashboardPage` |

## 实现原理与使用场景

1. **身份来源**：`useDovetail()` 返回 `auth`（由 `PortalOAuthStrategy.loadProfile` 请求 `/oauth/userinfo` 与 `/auth/menus` 后写入）。页面读取 `auth.userInfo` 的 `tenant_name/tenantName`、`username`、`roles`、`data_scope/dataScope`、`permissions`；同时兼容 camelCase 与 snake_case 字段。
2. **可访问页面统计**：`useMemo` 递归遍历 `auth.menus` 树，只统计 `type === 'menu'` 的节点。后端 `navigation_tree` 已按权限、可见性、套餐功能过滤，因此这个数字就是「后端菜单配置下发给当前用户可访问的页面数」。
3. **无租户提示**：若 `userInfo` 没有租户字段，显示 `AlertBox` 警告「当前未选择租户，暂无任何权限」，引导用户点击右上角切换租户；租户切换会重新签发 JWT 并重载菜单与权限。
4. **快捷入口**：用户管理、角色管理、菜单管理三个入口均用 `auth.hasPermission(permission)` 过滤，无权限时不渲染；点击通过 `useNavigate()` 跳转到菜单下发的路径。

## 与后端的对应

| 前端依赖 | 后端来源 |
|---|---|
| `auth.userInfo.permissions` / `roles` / `data_scope` | `portal-api` `/oauth/userinfo`（实时查角色、RBAC 权限点与最大数据范围，见 [认证与会话域](/domains/portal/backend/auth)） |
| `auth.menus` | `portal-api` `/auth/menus`（`navigation_tree` 过滤结果，见 [身份与权限域](/domains/portal/backend/identity)） |
| `dashboard:view` | 内置引导种子菜单（见 [租户初始化域](/domains/portal/backend/internal)） |

## 视觉与扩展指引

- 样式仅使用 `var(--dovetail-*)` token 与 `dt-dash-` 前缀，双端主题与暗色模式自动生效；
- `PagePanel`、`AlertBox` 来自 `@dovetail-dev/ui`，业务包不直接依赖具体组件库；
- 要新增指标卡或快捷入口，只需在 `DashboardPage.tsx` 中追加数据项；若新增快捷入口权限码，须确认后端已注册该权限码并下发对应菜单路径。
