# 项目介绍

Dovetail 是一套面向多租户 SaaS 的前端可插拔架构：宿主（portal / ops）只提供壳与装配，业务能力全部来自独立发布的功能包。

## 目标

- **主框架 + 可选包**：用户安装 `@dovetail-dev/core`、`@dovetail-dev/ui` 加所需业务包即可运行；
- **增量添加功能**：新功能以新包发布，宿主安装后重新构建即生效；
- **两端分开维护**：门户端与运营端互不牵制，共用底座、各自演进；
- **统一 UI 规范**：所有业务包基于同一套 tokens 与通用组件，第三方开发者可按规范开发新包。

## 技术栈

React 19 · TypeScript · Vite 8 · pnpm workspaces + Turborepo · ky · TanStack Query · zustand · nuqs · react-hook-form + zod · Radix Primitives · react-router v7 · Vitest · Changesets + GitHub Packages。
