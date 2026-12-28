# 项目介绍

Dovetail 是一套面向多租户 SaaS 的前端可插拔架构：宿主（portal / ops）只提供壳与装配，业务能力全部来自独立发布的功能包。

## 目标

- **主框架 + 可选包**：安装 `@dovetail-dev/core`、`@dovetail-dev/ui` 加所需业务包即可运行；
- **安装即装配**：构建期自动发现已安装的业务包，宿主无需手写路由与注册表；
- **两端完全分离**：门户端与运营端的业务包互不依赖（`portal-*` / `ops-*` 前缀区分），仅共用 `core` 与 `ui` 底座，各自演进；
- **统一 UI 规范**：所有业务包基于同一套 `--dovetail-*` tokens 与通用组件，第三方开发者可按规范开发新包。

## 技术栈

React 19（含 React Compiler）· TypeScript 5.9 · Vite 8 · pnpm workspaces + Turborepo · ky（传输层）· TanStack Query v5 · zustand · nuqs · react-hook-form + zod · Radix Primitives · react-router v7 · Vitest + Testing Library · ESLint + Prettier · Changesets + GitHub Packages。

## 一图看懂

```
宿主应用（apps/portal、apps/ops 或 create-app 生成的项目）
  └─ 依赖声明 = 装配清单
       ├─ @dovetail-dev/core          框架壳：登录、动态菜单、路由、权限门、网络层
       ├─ @dovetail-dev/ui            设计系统：tokens、基础组件、表格、抽屉
       └─ @dovetail-dev/portal-*      门户端业务包（按业务域一个包）
       └─ @dovetail-dev/ops-*         运营端业务包（按业务域一个包）
```

业务包声明自己支持的端（`targets`）、权限码（`permissions`）与视图映射（`views`）；构建期插件扫描依赖，把匹配当前端的视图按权限码挂进动态菜单。**在 `package.json` 里加一行依赖，重新构建即生效。**
