# 开发一个业务包

以 `portal-logs` 为例走一遍完整流程。业务包只依赖 `@dovetail-dev/core` 与 `@dovetail-dev/ui`，**不直接发起网络请求以外的任何框架配置**。

## 0. 开发位置：本地工作区包（推荐起步）

新功能一律写在业务包里，**不要写进宿主 `src/`**：构建期装配插件只发现声明了 `dovetail.package` 的包
（项目根的 `packages/*` 与 `node_modules/@dovetail-dev/*`），宿主 `src/` 只保留 `main.tsx` 启动壳。

- **独立项目**：`npm create @dovetail-dev/app my-portal -- --target portal` 生成的项目默认已是 pnpm workspace
  （`pnpm-workspace.yaml` + `packages/portal-demo/` 示例包，宿主依赖写 `workspace:*`）。按下面的骨架在
  `packages/<target>-<domain>/` 里开发，`pnpm dev` 直接生效，不需要先发布或构建该包。
- **本 monorepo 内**：直接建 `packages/<target>-<domain>/`，在 `apps/<target>/package.json` 声明
  `"@dovetail-dev/<target>-<domain>": "workspace:*"`。
- **对外分发**：本地包稳定后删除 `private: true`、改成带 scope 的包名发布，宿主依赖改为版本号；
  包内代码无需改动。

## 1. 包骨架

业务包统一按**功能点文件夹 + 共享层**组织：页面与私有组件放 `pages/<feature>/`，跨页面复用的内容放共享层，避免所有文件平铺在 `src/` 根。

```
packages/portal-logs/
├── package.json
├── tsconfig.json          # extends ../../tsconfig.base.json, include: ["src"]
└── src/
    ├── pages/             # 功能点文件夹：每个功能一个目录，只放自己的
    │   └── logs/
    │       ├── LogsView.tsx   # 页面组件
    │       ├── configs.tsx    # 本功能专用的类型 + 列定义 / 配置
    │       └── logs.css       # 本功能样式（dt-<pkg>- 前缀）
    ├── components/        # 跨页面共享组件（如 Pager、SearchTail）
    ├── hooks/             # 跨页面共享 hooks（按需）
    ├── api/               # 接口调用封装（按需）
    ├── utils/             # 纯函数工具（按需）
    ├── styles/            # 跨页面共享样式（按需）
    ├── types.ts           # 共享 DTO 类型
    ├── views.tsx          # 权限码对应页面组件导出（汇总 pages/）
    ├── manifest.ts        # 装配清单（被构建期插件读取）
    └── index.ts           # 包公开出口
```

目录约定：

- `pages/<feature>/`：一个功能点一个文件夹，页面私有的子组件、配置、样式都放在该文件夹内；不要被其他页面引用的文件挪去 `components/`。
- `components/`、`hooks/`、`api/`、`utils/`、`styles/`、`types.ts` 是跨功能共享层，**不得反向引用 `pages/`**。
- `manifest.ts`、`views.tsx`、`index.ts` 固定在 `src/` 根；`package.json` 的 `exports` 只指向 `./src/index.ts` 与 `./src/manifest.ts`，外部不直接依赖内部路径。
- 共享样式（如 `styles/system.css`）在 `views.tsx` 顶部统一引入一次，页面内不再重复 import。

## 2. package.json 契约

关键字段：

```jsonc
{
  "name": "@dovetail-dev/portal-logs",
  "exports": {
    ".": "./src/index.ts",
    "./manifest": "./src/manifest.ts",
  },
  "peerDependencies": {
    "@dovetail-dev/core": "^0.2.1",
    "@dovetail-dev/ui": "^1.1.0",
    "@tanstack/react-query": "^5.90.12",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
  },
  // 构建期发现插件读取此字段过滤端与权限
  "dovetail": {
    "package": true,
    "targets": ["portal"],
    "permissions": ["system:operation:list", "system:access:list"],
  },
  "publishConfig": { "registry": "https://npm.pkg.github.com" },
}
```

## 3. manifest：装配清单

```ts
import type { DovetailPackage } from '@dovetail-dev/core'
import { PortalOperationLogs, PortalAccessLogs } from './views'

export default {
  id: 'portal-logs',
  name: '@dovetail-dev/portal-logs',
  version: '0.1.0',
  targets: ['portal'],
  permissions: ['system:operation:list', 'system:access:list'],
  // 权限码 → 视图组件；菜单项的 permission 匹配到哪个码，就渲染哪个组件
  views: {
    'system:operation:list': PortalOperationLogs,
    'system:access:list': PortalAccessLogs,
  },
} satisfies DovetailPackage
```

## 4. 视图组件

视图是普通 React 组件，通过 `useDovetail()` 拿到上下文（api、auth、notify、confirm、target）：

```tsx
import { useDovetail } from '@dovetail-dev/core'
import { DataTable } from '@dovetail-dev/ui'
import { useQuery } from '@tanstack/react-query'

export function PortalOperationLogs() {
  const { api } = useDovetail()
  const query = useQuery({
    queryKey: ['portal-logs', 'operation', page],
    queryFn: () => api.get<PagedLogs>('api/v1/logs/operations', { page, page_size: PAGE_SIZE }),
  })
  return <DataTable columns={columns} data={query.data?.items ?? []} rowKey={(r) => r.id} />
}
```

要点：

- **网络一律走 `useDovetail().api`**（token 注入、401 刷新重放、信封解包已内置），不要自己 fetch/axios；
- 数据获取用 TanStack Query；表单用 react-hook-form + zod；抽屉用 ui 的 `FormDrawer`；
- 样式文件用独立前缀（如 `dt-plog-`），视觉值引用 `--dovetail-*` tokens，禁止硬编码颜色。

## 5. 接入与验证

1. **让宿主装配该包**：把包放进宿主项目根的 `packages/` 并在宿主 `package.json` 的 `dependencies` 声明
   `"<pkg>": "workspace:*"`（create-app 生成的项目已内置 `packages/<target>-demo/` 与该依赖），执行一次
   `pnpm install`；对外发布的包则直接写版本号依赖，如 `"@dovetail-dev/portal-logs": "^0.1.0"`；
2. **对接后端菜单与权限点**：路由 path 与菜单不在前端写死，由后端 `/api/v1/auth/menus` 下发。在后端权限
   目录注册 `dovetail.permissions` 中的权限码，并新增菜单（path 自定、permission 与权限码一致）授权给角色后，
   重新登录才能在侧栏看到页面；权限码不一致会显示「页面未安装」；
3. `pnpm dev` 后登录，检查该权限码对应的菜单项渲染你的组件、`dist/dovetail-permissions-<target>.json`
   包含声明的权限码；
4. `pnpm typecheck && pnpm test && pnpm build` 全绿后再提 changeset（生成项目里 `pnpm typecheck` 同时检查
   宿主与 `packages/*` 全部本地包）；
5. **同步文档（发版/发新包必做）**：更新 `apps/docs/guide/packages.md`、`apps/docs/.vitepress/config.mts` 与对应象限 `apps/docs/domains/<portal|ops>/frontend/index.md`，并按四象限模板新建该包的扫盲文档；提交前跑 `pnpm -C apps/docs exec vitepress build --outDir ../../.tmp-vp-dist-release` 确认无死链。详见 [发布流程](./release) 的「发布前的文档检查」。

## 6. 注意事项

- 权限码以后端菜单/权限点为准，`dovetail.permissions` 要与后端一致；
- 同一包可以注册多个权限码视图；一个包只服务一个端（`targets` 单端）；
- 自建业务包 / 本地工作区包**不要求** `@dovetail-dev` scope，任意合法包名均可（如 `portal-demo`、`@acme/portal-crm`），只要 `package.json`、`manifest.ts`、`views` 三处权限码一致；
- 未登录直接访问深链会被重定向到 `/login`，登录后回到首个可访问页面。
