# 架构设计

## 分层

| 层 | 包 | 职责 |
|---|---|---|
| 底座 | `@dovetail-dev/core` | 契约、Vite 发现插件、动态路由与权限门、AuthStrategy、ApiClient（ky） |
| 底座 | `@dovetail-dev/ui` | tokens、基础组件、Radix 行为组件、领域通用件 |
| 业务域 | `@dovetail-dev/portal-*` / `@dovetail-dev/ops-*` | 一份 UI + 仓库协议 + 能力开关，按端分域、按业务域拆包 |
| 宿主 | `apps/portal` / `apps/ops` | 选认证策略、装配包、dev proxy；不写业务页面 |
| 文档 | `apps/docs` | 项目介绍与开发文档（VitePress） |

## 装配机制

构建期 Vite 插件扫描 `node_modules/@dovetail-dev` 中声明 `tessera.package: true` 的包，
按宿主 target 过滤后装配 `views`（权限码 → 组件），并输出 `tessera-permissions.<target>.json`
与后端权限表对齐。路由 path 由后端菜单下发，包内不写死 URL。

## 铁律

- 业务包内禁止 `if (target === 'ops')`，差异只允许通过 capability 开关表达；
- 包间禁止直接 import 实现，跨包协作只走 core 扩展点或 ui；
- 权限清单由插件按 target 汇总，与后端菜单权限做构建期 diff。
