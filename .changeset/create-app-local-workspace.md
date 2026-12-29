---
'@dovetail-dev/create-app': minor
---

脚手架生成的项目改为 pnpm workspace 结构：默认生成 `pnpm-workspace.yaml` 与本地示例业务包 `packages/<target>-demo/`（宿主 `dependencies` 以 `workspace:*` 引用），业务页面直接在本地包的 `src/pages/<feature>/` 下开发，宿主 `src/` 只保留启动壳；`typecheck` 同时检查宿主与 `packages/*`。示例包自带权限码声明与欢迎页，并同步把模板依赖版本更新为已发布最新版本（`core ^0.5.1`、`ui ^2.1.1`、`portal-dashboard / ops-dashboard ^4.0.0`）。文档 `getting-started.md`、`authoring-a-package.md`、`architecture.md`、`packages.md` 同步本地工作区包开发路径。
