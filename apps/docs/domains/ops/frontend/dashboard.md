# 运营前端 · 运营台概览包（ops-dashboard）

> 代码位置：`dovetail-dev/packages/ops-dashboard/`

## 这个包解决什么问题

运营人员登录后的首个页面，用于确认「当前运营账号、角色、管理视角与权限点数量」，并快速跳转到高频管理入口（租户、套餐、功能、运营用户/角色/菜单、操作日志）。与门户概览不同，运营端是**平台级身份**，没有租户切换与无租户警告，也不调用任何业务接口。

## 模块清单

| 文件 | 职责 |
|---|---|
| `manifest.ts` | 声明 `id: 'ops-dashboard'`、`targets: ['ops']`、`permissions: ['ops:dashboard:view']`，`views['ops:dashboard:view'] = OpsDashboardPage`，`pages` 登记「概览/工作台」 |
| `pages/dashboard/OpsDashboardPage.tsx` | 页面主组件：身份条、四张指标卡、管理入口快捷卡片 |
| `pages/dashboard/dashboard.css` | 页面样式（`dt-odash-`、`dt-stat-`、`dt-shortcut-` 前缀，引用 `var(--dovetail-*)`） |
| `index.ts` | 导出 `OpsDashboardPage` |

## 实现原理与使用场景

1. **身份来源**：`useDovetail().auth` 由 `OpsAuthStrategy` 在登录时调用 `/auth/login`、`/auth/me`、`/auth/menus` 后写入。页面读取 `auth.userInfo` 的 `username`、`name`、`roles`、`permissions`、`isSuper` / `is_super`（兼容两种命名）。
2. **可访问页面统计**：`useMemo` 递归遍历 `auth.menus`，只统计 `type === 'menu'` 的节点。`isSuper` 决定「管理视角」显示「全局」还是「受限」，并影响指标卡文案（超级管理员 / 按角色授权）。
3. **快捷入口按权限过滤**：内置 7 个入口（租户管理、套餐管理、功能管理、用户、运营角色、运营菜单、操作日志），每个都带 `perm`；通过 `auth.hasPermission(item.perm)` 过滤后再渲染，点击由 `useNavigate()` 跳转到后端菜单下发的路径。
4. **纯展示无请求**：页面不调用 `api.get`，所有数据均来自内存中的身份上下文，切换账号或角色后由 `core` 重新加载 profile 自动刷新。

## 与后端的对应

| 前端依赖 | 后端来源 |
|---|---|
| `auth.userInfo.permissions` / `roles` / `isSuper` | `ops-api` `/auth/me`（见 [运营认证域](/domains/ops/backend/auth)） |
| `auth.menus` | `ops-api` `/auth/menus`（超级管理员返回全量 `ops_system_menus` 树） |
| `ops:dashboard:view` | `ops_system_menus` 中概览菜单权限点（见 [运营菜单域](/domains/ops/backend/menu)） |

## 视觉与扩展指引

- 快捷卡片首个元素有高亮主色样式（`dt-shortcut:first-child`），因此**调整入口顺序会改变高亮项**；
- 响应式断点在 1300px / 1100px 分别把快捷卡片与指标卡降列，新增卡片时注意栅格对齐；
- 要新增管理入口，需在 `shortcuts` 追加 `{title, desc, path, perm}`，并确认后端已注册对应权限码、下发对应菜单路径；路径写死在前端仅用于快捷跳转，真正的路由由后端菜单驱动。
