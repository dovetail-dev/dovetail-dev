# @dovetail-dev/create-app

## 0.3.0

### Minor Changes

- [`bf70fa1`](https://github.com/dovetail-dev/dovetail-dev/commit/bf70fa1c5d34d2e9688f593fbe96ea86930f2b3d) - 脚手架生成的项目改为 pnpm workspace 结构：默认生成 `pnpm-workspace.yaml` 与本地示例业务包 `packages/<target>-demo/`（宿主 `dependencies` 以 `workspace:*` 引用），业务页面直接在本地包的 `src/pages/<feature>/` 下开发，宿主 `src/` 只保留启动壳；`typecheck` 同时检查宿主与 `packages/*`。示例包自带权限码声明与欢迎页，并同步把模板依赖版本更新为本次发布的 `core ^0.6.0`、`ui ^2.2.0`、`portal-dashboard / ops-dashboard ^4.1.0`。文档 `getting-started.md`、`authoring-a-package.md`、`architecture.md`、`packages.md` 同步本地工作区包开发路径。

## 0.2.3

### Patch Changes

- [`e45641b`](https://github.com/dovetail-dev/dovetail-dev/commit/e45641b521f152a0aef81afccab247831986a796) - Include CHANGELOG.md and README.md in the published package (the files whitelist previously excluded them).

## 0.2.2

### Patch Changes

- [`8d62819`](https://github.com/dovetail-dev/dovetail-dev/commit/8d62819373f572aa7e92db4474cdfd0ff35a8b66) - core: declare @vitejs/plugin-react as a real dependency so the dovetailPreset works outside the monorepo (was masked by workspace hoisting); create-app: stop writing an authToken line into project .npmrc (pnpm refuses to expand env-var credentials in project-level files) and document user-level `pnpm config set` instead

## 0.2.1

### Patch Changes

- [`979571e`](https://github.com/dovetail-dev/dovetail-dev/commit/979571ea223514e769d02070bd52552b23fbffe3) - Pin scaffold dependency ranges to versions actually published on GitHub Packages: core ^0.2.2, ui ^1.0.0, per-target dashboard packages (portal-dashboard ^1.0.0, ops-dashboard ^1.1.0)

## 0.2.0

### Minor Changes

- [`bc69f89`](https://github.com/dovetail-dev/dovetail-dev/commit/bc69f89a6ba8de7827594856b4957a4f15d30265) - First release of the Dovetail scaffold: `npm create @dovetail-dev/app <name> -- --target portal|ops` generates a ready-to-run host app wired to the dovetail preset, GitHub Packages registry config, and the matching dashboard package
