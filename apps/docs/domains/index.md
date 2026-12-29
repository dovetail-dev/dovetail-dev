# 功能域文档

本区按 **端（门户 / 运营）× 层（后端 / 前端）** 组织任务工作台的全部业务功能域，每篇文档面向新读者扫盲：先讲「这个功能是什么、给谁用、解决什么问题」，再讲实现原理、逐模块职责、数据库表设计、接口契约与使用场景。

## 四象限导航

| | 后端（Rust / Axum / SQLx） | 前端（React / Dovetail 业务包） |
|---|---|---|
| **门户端 portal** | [门户后端功能域](/domains/portal/backend/index) | [门户前端功能包](/domains/portal/frontend/index) |
| **运营端 ops** | [运营后端功能域](/domains/ops/backend/index) | [运营前端功能包](/domains/ops/frontend/index) |

## 阅读顺序建议

1. 第一次接触项目：先看 [架构设计](/guide/architecture) 与 [开发一个业务包](/guide/authoring-a-package)，理解「后端下发菜单权限 → 前端构建期自动装配」的主线。
2. 要理解一条业务链路（例如「给员工派任务」）：先从门户后端的认证域 → 身份与权限域 → 任务域看数据模型与状态机，再看门户前端的任务包看页面如何调用。
3. 要新增或改造某个功能：直接定位对应域文档，按其中的「模块职责」「数据库表设计」「接口清单」「扩展指引」逐项核对，避免遗漏权限码、软删、虚拟唯一键或 MCP 同步。

## 统一约定速记

- 后端仓库在 `rust-backends/`，前端仓库在 `dovetail-dev/`，两者独立 git 提交；共享 MySQL 容器 `mysql`（库 `task_workbench`）。
- 后端响应信封 `{"code":0,"message":"ok","data":...}`，OAuth 端点遵循 RFC 6749 不套信封；分页返回 `{items,total,page,size}`。
- 前端权限码与后端菜单/权限点一一对应；新增适合暴露为 MCP 工具的接口时，需同步 `task-workbench-mcp`。
