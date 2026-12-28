# 包清单

## 底座（必装）

| 包 | 职责 |
|---|---|
| `@dovetail-dev/core` | 契约、装配、认证策略、传输层、Vite 插件 |
| `@dovetail-dev/ui` | tokens、基础组件、Radix 行为组件、通用领域组件 |

## 门户域（`@dovetail-dev/portal-*`）

portal-identity · portal-dashboard · portal-users · portal-rbac · portal-tasks · portal-collab · portal-integration

## 运营域（`@dovetail-dev/ops-*`）

ops-identity · ops-dashboard · ops-tenant · ops-platform · ops-rbac

> 各包按业务域独立版本、独立 changeset，装什么有什么；未安装的菜单页在宿主中显示兜底提示。
