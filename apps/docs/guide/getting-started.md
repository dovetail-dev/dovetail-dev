# 快速开始

## 前置条件

- Node.js >= 20，pnpm >= 12
- 一个 GitHub Personal Access Token（classic，勾选 **read:packages**），用于从 GitHub Packages 拉取 `@dovetail-dev/*` 包
- 后端 API（门户端 :8000 / 运营端 :8001），本地开发可通过 `/api` 代理访问

## 一键初始化宿主

```bash
# 门户端（租户门户）
npm create @dovetail-dev/app my-portal -- --target portal

# 运营台
npm create @dovetail-dev/app my-ops -- --target ops
```

脚手架生成的**不是**只能放启动入口的空宿主，而是一个自带 pnpm workspace 与本地示例业务包的项目：

```
my-portal/
├── package.json            # 宿主 + workspace 根；dependencies 已声明本地包 workspace:*
├── pnpm-workspace.yaml     # packages: ['packages/*']
├── vite.config.ts          # dovetailPreset + /api 代理
├── index.html
├── tsconfig.json
├── .npmrc                  # GitHub Packages registry 配置
├── src/main.tsx            # DovetailApp 启动入口（只放启动壳，不放业务页面）
└── packages/
    └── portal-demo/        # 本地工作区包：直接在这里开发自己的功能
        ├── package.json    # dovetail.package=true，声明 targets 与 permissions
        ├── tsconfig.json
        └── src/
            ├── manifest.ts # 权限码 → 页面组件映射
            ├── views.tsx
            ├── index.ts
            └── pages/
                └── welcome/
                    ├── WelcomePage.tsx
                    └── welcome.css
```

也支持交互模式（省略参数运行即可），以及 `--port`、`--dir` 自定义。

> **为什么业务页面不放宿主 `src/`**：宿主只负责启动壳；构建期装配插件只发现声明了
> `"dovetail": { "package": true }` 的包（项目根的 `packages/*` 与 `node_modules/@dovetail-dev/*`）。
> 页面写在 `packages/<域包>/src/pages/<feature>/` 下才会进入路由与权限体系，宿主 `src/` 里直接放页面不会被装配。

## 在本地业务包里开发

1. **写页面**：在 `packages/portal-demo/src/pages/` 下按功能点新建文件夹，页面内通过 `useDovetail()`
   取 `api`、`auth`、`notify`，样式用 `var(--dovetail-*)` token（类名前缀 `dt-<pkg>-`）。
2. **登记页面**：在 `src/views.tsx` 导出该页面，并在 `src/manifest.ts` 的 `views` 中配置
   `权限码 → 组件`；权限码同时写进 `package.json` 的 `dovetail.permissions`，三处逐字一致。
3. **对接后端**：路由 path 与菜单由后端下发。需在后端注册同名权限点、新增菜单
   （如 path `/demo/welcome`、permission `demo:welcome:list`）并授权给角色，重新登录后侧栏才出现该页面；
   权限码不一致会显示「页面未安装」。
4. **新增域包**：在 `packages/` 下照抄 `portal-demo` 骨架建新目录，宿主 `package.json` 加
   `"<pkg>": "workspace:*"`，`pnpm install` 后自动装配——无需手写路由注册表。
5. **对外发布**：本地包验证稳定后，删除 `private: true`、改成带 scope 的包名发布，宿主依赖从
   `workspace:*` 换成版本号即可，详见[开发一个业务包](./authoring-a-package)。

包名、目录名都可以按自己的业务域改名（同步改宿主依赖即可）；示例页面确认后直接替换成真实页面。

## 配置包仓库权限

脚手架生成的 `.npmrc` 已指向 GitHub Packages（仅 registry 映射）。token 必须放在**用户级**配置——pnpm 会拒绝在项目级 `.npmrc` 中展开环境变量凭据：

```bash
pnpm config set //npm.pkg.github.com/:_authToken <你的 read:packages PAT>
```

写入后可在 `~/.npmrc`（或 `pnpm config list`）确认。

## 安装与启动

```bash
cd my-portal
pnpm install
pnpm dev        # http://localhost:5180（ops 默认 5182）
```

`package.json` 的 `typecheck` 会同时检查宿主与 `packages/*` 全部本地包（`tsc --noEmit && pnpm -r typecheck`）。

## 登录体验

dev 环境默认对接本地后端代理：

- **门户端**：租户 `demo`，账号 `admin / Admin@123`
- **运营端**：账号 `ops_admin / Admin@123`

登录后即可看到由后端返回的动态菜单，概览页由 `portal-dashboard` / `ops-dashboard` 业务包渲染。

## 装一个框架自带业务包

在宿主 `package.json` 的 `dependencies` 中声明即可，无需改任何代码：

```json
{
  "dependencies": {
    "@dovetail-dev/portal-logs": "^0.1.0"
  }
}
```

重新 `pnpm install` / `pnpm dev`，该包声明的页面会按权限码自动出现在菜单中。
