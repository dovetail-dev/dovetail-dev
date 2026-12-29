# 架构设计

## 分层

```
┌─────────────────────────────────────────────┐
│ 宿主应用 apps/portal · apps/ops              │  ← 只做依赖声明与入口启动
├─────────────────────────────────────────────┤
│ 业务包层 portal-* / ops-*（按端完全分离）      │  ← manifest + 视图实现
├─────────────────────────────────────────────┤
│ 底座 @dovetail-dev/core · @dovetail-dev/ui  │  ← 框架壳与设计系统
└─────────────────────────────────────────────┘
```

- **core**：`DovetailApp` 宿主壳（登录页、动态菜单渲染、路由、权限门、toast）、门户个人中心静态路由（`/profile`、`/social/callback`，不依赖菜单权限）、`ApiClient`（ky 之上的 token 注入、401 single-flight 刷新重放、统一信封解包）、`AuthStrategy` 双认证策略、`useDovetail` 上下文、构建期发现插件与 `dovetailPreset`。
- **ui**：`--dovetail-*` 设计 tokens（含 `[data-dovetail-target='ops']` 双端主题与暗色）、基础组件、DataTable、FilterBar、FormDrawer（Radix + react-hook-form + zod）。
- **业务包**：一个业务域一个包，声明 manifest 并提供视图组件；门户端与运营端包互不依赖。

## 装配机制（构建期自动发现）

`core` 的 Vite 插件在构建/启动时从 `cwd` 向上扫描两类位置：

1. 项目根（或向上找到的首个）workspace 的 `packages/*`——monorepo 开发场景与 create-app 生成项目里的本地工作区包（如 `packages/portal-demo/`）
2. 各级 `node_modules/@dovetail-dev/*`（外部安装场景）

读取每个包 `package.json` 中的 `dovetail` 字段过滤端（`targets`），并收集 manifest 的 `views`（权限码 → 组件）。匹配结果生成虚拟模块 `virtual:dovetail-packages` 注入宿主，同时输出 `dovetail-permissions-<target>.json` 供权限审计。**宿主自身 `src/` 不参与装配**：宿主只做依赖声明与启动入口，业务页面一律写在声明了 `dovetail.package` 的包内。

宿主运行时流程：

```
登录 → 加载 userInfo + 菜单树 → flattenMenus 生成路由
     → 每个菜单按 permission 码从已装配 views 中取组件
     → 未安装的页面显示「页面未安装：<权限码>」，无权限显示 403
```

## 认证策略

认证差异全部收口在 `AuthStrategy` 接口，业务包不感知：

|          | 门户端 portal                                                         | 运营端 ops            |
| -------- | --------------------------------------------------------------------- | --------------------- |
| 登录     | OAuth password grant（`/oauth/token`，form 提交，携带 `tenant_code`） | `/auth/login`（JSON） |
| 刷新     | `grant_type=refresh_token`                                            | `/auth/refresh`       |
| 用户信息 | `/oauth/userinfo`                                                     | `/auth/me`            |
| 租户字段 | 需要 tenantCode                                                       | 不需要                |

401 处理为 single-flight 刷新重放：并发请求只触发一次刷新，其余等待后用新 token 重放原请求；刷新失败则清凭据跳转登录。

## 后端契约

后端统一响应信封 `{ code, message, data }`，`code === 0` 为成功；分页接口返回 `{ items, total, page, size }`。菜单树节点字段为 `type`（directory/menu/button）、`name`、`path`、`permission`、`children`；`/auth/menus` 可能返回裸数组或 `{ items }` 包装，core 内部已做归一化。

## 并非跨端共享业务包

设计决策：**门户端与运营端的业务包完全分离**（各自持有实现副本），仅 `core` 与 `ui` 共用。理由：两端字段、交互、迭代节奏差异大，隔离换取独立演进自由；`ui` 的通用组件足够兜底视觉一致性。
