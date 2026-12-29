# Dovetail 前端 · Agent 入口

本目录是 Dovetail 前端 monorepo（独立 git 仓库）。任何 Agent 在此修改代码前，先读本文件与下方「必读文档」，再动手。

## 技术栈与结构

React 19 · TypeScript 5.9 · Vite 8 · pnpm 12 · Turborepo · React Router 7 · TanStack Query 5 · Zustand 5 · ESLint + Prettier。

```
apps/
  portal/        门户宿主，dev :5180，/api 代理至 127.0.0.1:8000
  ops/           运营宿主，dev :5182，/api 代理至 127.0.0.1:8001
  docs/          VitePress 文档站（pnpm -C apps/docs dev）
packages/
  core/          @dovetail-dev/core：宿主壳、ApiClient、双认证策略、构建期装配插件与 dovetailPreset
  ui/            @dovetail-dev/ui：设计 tokens、基础组件、DataTable、FilterBar、FormDrawer
  portal-*/      门户域业务包（portal-dashboard / portal-task / portal-file / portal-logs / portal-system）
  ops-*/         运营域业务包（ops-dashboard / ops-logs / ops-system）
  create-app/    脚手架模板包
```

**分层铁律**：宿主只做依赖声明与入口启动；业务包按端完全分离（`portal-*` 与 `ops-*` 互不依赖），只有 `core` 与 `ui` 共用。

## 必读文档

修改界面、交互、包结构或权限契约前，完整阅读：

1. `README.md` — 仓库概览与常用命令
2. `apps/docs/guide/architecture.md` — 分层、构建期装配机制、双认证策略、后端契约
3. `apps/docs/guide/authoring-a-package.md` — 开发一个业务包的完整流程
4. `apps/docs/guide/packages.md` — 现有包清单与职责
5. `apps/docs/guide/release.md` — changeset 与 GitHub Packages 发布流程
6. `apps/docs/domains/index.md` — 门户/运营 × 前端/后端四象限功能域扫盲文档索引（逐模块原理、数据库表与使用场景）

契约源头是 `packages/core/src/contracts.ts`（`DovetailPackage`、`DovetailViewMap`、`DovetailRouteMount`、`DovetailPageMeta`），改动契约必须同步上述文档。

## 启动与验证

```bash
pnpm -C apps/portal dev          # 门户前端 :5180
pnpm -C apps/ops dev             # 运营前端 :5182
pnpm typecheck                   # 全量类型检查（turbo）
pnpm test                        # 全量单测（vitest）
pnpm build                       # 增量构建
pnpm lint                        # ESLint
pnpm format:check                # Prettier
```

改完至少跑 `pnpm typecheck && pnpm test && pnpm build`，再登录浏览器验证菜单渲染与权限门；最后校验 `http://127.0.0.1:5180/` 与 `http://127.0.0.1:5182/` 返回 200、`/api/v1/auth/menus` 代理可达（未登录返回 401 属正常）。Vite 有 HMR，保存即生效；不要同时启动多个同端口 dev 进程。

## 强约束（必须遵守）

### 装配与权限

- 业务包 `package.json` 必须声明 `"dovetail": { "package": true, "targets": ["portal"|"ops"], "permissions": [...] }`，并导出 `"./manifest": "./src/manifest.ts"`；`peerDependencies` 锁定 `@dovetail-dev/core` 与 `@dovetail-dev/ui` 兼容主版本。
- manifest 用 `satisfies DovetailPackage` 默认导出：`views` 是「**权限码 → 组件**」映射，**禁止写死路由 path**；路由 path 由后端 `/api/v1/auth/menus` 下发，宿主按菜单 `permission` 匹配组件。非菜单子页（详情页等）用 `mounts` 挂到宿主菜单之下，`pages` 供菜单管理页的权限点下拉使用。
- 一个包只服务一个端；权限码以后端菜单/权限点为准，`dovetail.permissions` 必须与后端注册的权限码一致。新增页面权限码时须与 `rust-backends` 同步（后端权限点 + 菜单数据），并与 `task-workbench-mcp` 的工具清单同步（若适合暴露为 MCP 工具）。
- 构建期插件从 `cwd` 向上扫描 `packages/*` 与各级 `node_modules/@dovetail-dev/*`，按 `targets` 自动装配并输出 `dist/dovetail-permissions-<target>.json`。**不要在宿主手写路由注册表**，业务页面也不放宿主 `src/`：`create-app` 生成的项目默认就是 pnpm workspace（`packages/<target>-demo/` 本地工作区包）。未安装页面显示「页面未安装：<权限码>」，无权限显示 403。
- 业务包 `src/` 统一按功能点组织：`pages/<feature>/` 放该功能的页面与私有组件/样式；跨页面共享放 `components/`、`hooks/`、`api/`、`utils/`、`styles/`、`types.ts`（共享层不得反向引用 `pages/`）；`manifest.ts`、`views.tsx`、`index.ts` 固定在 `src/` 根。详见 `apps/docs/guide/authoring-a-package.md`。

### 网络与状态

- 网络一律走 `useDovetail().api`（token 注入、401 single-flight 刷新重放、`{code,message,data}` 信封解包已内置），**禁止业务包自行 fetch/axios**。
- 数据获取用 TanStack Query；表单用 react-hook-form + zod；抽屉/确认框用 `useDovetail().confirm` 或 `@dovetail-dev/ui` 的 `FormDrawer`。业务包不直接依赖具体 UI 库实现通知。
- 认证差异全部收口在 `core` 的 `AuthStrategy`：门户走 OAuth password grant（`/oauth/token`、`/oauth/userinfo`，支持租户切换），运营走 `/auth/login`、`/auth/me`。业务包不感知端差异、不写认证接口地址。
- 后端契约：响应 `{ code, message, data }`，`code === 0` 成功；分页 `{ items, total, page, size }`；菜单树节点 `type`（directory/menu/button）、`name`、`path`、`permission`、`children`。

### 视觉与设计 token

- 设计 token 只存在于 `packages/ui/src/tokens.css`（`--dovetail-*`），含 `[data-dovetail-target='ops']` 双端主题与暗色模式。
- 业务组件样式一律引用 `var(--dovetail-*)`，使用 CSS Modules 或 `dt-<pkg>-` 前缀；**禁止在业务包硬编码颜色、字体、圆角、间距**。改 token 必须同步 `core`/`ui` 与两端页面，并更新 `apps/docs/guide` 相关说明。

## 改动流程

1. 明确目标端（portal / ops）与权限码，核对后端是否已注册该权限码与菜单。
2. 在对应 `packages/<target>-<domain>` 中实现视图，更新 `manifest.ts` 的 `views`/`mounts`/`pages`/`permissions`；新包则按 `authoring-a-package.md` 建骨架。
3. 在宿主 `apps/portal` 或 `apps/ops` 的 `package.json` 声明依赖（monorepo 内用 `workspace:*`），必要时更新锁文件。
4. 跑 `pnpm typecheck && pnpm test && pnpm build`，浏览器登录验证菜单、权限与样式。
5. 涉及对外发版或包版本变化时补 changeset；**发布版本或发布新包时必须先检查是否需要更新/编写文档，需要则在同一发布提交中同步处理**（检查清单见 `apps/docs/guide/release.md`「发布前的文档检查」）；每个功能一次 commit（沿用 `feat(scope): ...` / `fix(scope): ...` 风格）。

## 常见坑

- `.npmrc` 将 `@dovetail-dev` 指向 GitHub Packages；pnpm 不展开仓库内 `.npmrc` 的环境变量，本地安装已发布包需在用户级 `~/.npmrc` 配 `read:packages` PAT，CI 由 workflow 写入。
- 静态路径与动态参数路由冲突时，静态路径在前；`mounts.fallbackPath` 不带前导斜杠。
- 权限码命名与后端不一致会导致页面显示「页面未安装」；先查后端再改前端。

## 文档维护

当目录结构、端口、契约、设计 token 或装配机制变化时，**在同一提交中更新本文件与 `apps/docs/guide/` 对应文档**，确保后续 Agent 拿到的指引与代码一致。

**发布同步约定（用户要求）**：后续每次发布版本或发布新包，必须检查并按需同步包清单、文档站导航/侧栏、四象限功能域文档与 Agent 入口；文档站 VitePress 构建通过且无死链后才算发布准备完成。

**GitHub Release 约定（用户要求）**：发布包后必须为每个本次升级的包创建 GitHub Release 并写明 changelog——tag/标题为 `<包名>@<版本>`，正文取该包 `CHANGELOG.md` 对应版本段落。发布工作流在 `changeset publish` 成功后通过 `.github/scripts/create-releases.mjs` 自动完成（已存在同名 Release 会跳过，可本地 `--dry-run` 预览）；若需手工补发，发布完成后执行同一脚本即可。
