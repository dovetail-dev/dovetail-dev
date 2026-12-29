# 门户后端 · 日志审计域（log）

> 代码位置：`rust-backends/portal-api/src/app/log/`

## 这个域解决什么问题

日志域提供门户端「谁在什么时候做了什么、请求耗时多少、哪里报错了」的可追溯查询能力。使用场景：

- 租户管理员在「操作日志」按模块、动作、操作人、结果、时间范围审计业务写操作，查看变更前后状态；
- 在「访问日志」按状态码、HTTP 方法、路径、IP 排查接口调用量与耗时；
- 在「错误日志」按级别（`ERROR` 系统异常 / `WARN` 业务错误）查看错误摘要与堆栈详情；
- 不同套餐的租户看到的日志保留天数不同，超出保留期的数据自动在查询层屏蔽。

**写入与查询分离**：日志落库由 `portal-api/src/middleware/` 的横切中间件在请求结束时完成，本域只负责鉴权、留存期过滤与分页查询。

## 核心原理

### 1. 三类日志的分工

| 类型 | 表 | 记录内容 |
|---|---|---|
| 操作日志 | `portal_log_operation_logs` | 业务写操作的 `actor_name`、`module`、`action`、`target_type/target_id`、`before_state/after_state`（JSON 快照）、`status`、`error_message`、`duration_ms` |
| 访问日志 | `portal_log_access_logs` | 每个 HTTP 请求的 `method`、`path`、`summary`、`status_code`、`duration_ms`、`ip`、`user_agent` |
| 错误日志 | `portal_log_error_logs` | `level`、`error_type`、`message`、`stack_trace` 与请求上下文 |

操作人名称与登录账号以**快照**形式写入日志表，即使之后用户改名或软删，历史审计记录仍可辨认。未登录请求的 `tenant_id`/`user_id` 可为空。

### 2. 套餐留存期与过滤链

`repository.rs::retention_days` 从 `common_tenant_tenants` 关联 `common_tenant_plans` 读取 `log_retention_days`；`service.rs::retention_floor(now, days)` 算出最早可见时间（0 表示不限）。查询流程：

```text
按 tenant_id + deleted_at IS NULL 从库取记录
  → retention_floor 截断过期日志
  → keyword_match（匹配操作人/动作/路径/目标 ID）
  → 模块 / 状态 / HTTP 方法 / 状态码区间 status_code_matches / 时间范围 in_time_range
  → 内存分页 { items, total, page, size }
```

`status_code_matches` 支持按状态字符串（如 2xx/4xx/5xx 或 success/failed）匹配 HTTP 状态码；`/logs/operations/modules` 返回当前租户可选模块列表供筛选下拉使用。

### 3. 鉴权与隔离

每个查询入口先经 `guard(state, headers, "<权限码>")`：`system:operation:list`、`system:access:list`、`system:error:list`。查询强制带 `tenant_id = 当前 JWT 租户`，不存在跨租户查看日志的入口。

## 模块清单

| 文件 | 职责 |
|---|---|
| `mod.rs` | 域声明与导出 |
| `routes.rs` | 5 条路由：操作日志、操作模块、访问日志、错误日志、错误详情 |
| `handler.rs` | 查询编排：读取留存期、组装筛选条件、内存过滤分页、统一响应 |
| `repository.rs` | `retention_days`：按租户套餐读取日志保留天数 |
| `service.rs` | 纯逻辑：`guard`、`resp`、`parse_dt`、`status_code_matches`、`retention_floor`、`in_time_range`、`keyword_match` |
| `model.rs` / `dto.rs` | 日志输出结构与 `LogQuery` 查询参数 |
| `tests.rs` | 状态码区间、留存期下界、时间范围与关键字匹配单测 |

## 数据库表设计

### `portal_log_operation_logs` — 门户操作日志表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `tenant_id` | varchar(36) | UUID、操作所属租户 |
| `actor_id` / `actor_name` | varchar(36) / varchar(100) | 操作人 ID 与名称快照 |
| `action` / `module` | varchar(100) | 操作动作与所属业务模块 |
| `target_type` / `target_id` | varchar(50) / varchar(36) | 目标对象类型与 ID |
| `before_state` / `after_state` | text NULL | 变更前后状态 JSON 快照 |
| `status` / `status_code` / `error_message` | varchar / int / varchar(500) | `success/failed`、HTTP 状态码、失败原因 |
| `method` / `path` / `duration_ms` / `ip` / `user_agent` | — | HTTP 请求上下文与耗时 |
| `created_at` / `updated_at` / `deleted_at` / `vk_id` | — | 时间戳、软删与虚拟唯一键 |

索引：`ix_system_operation_logs_{tenant_created,tenant_status,action,actor_id,target_id,tenant_id,vk_id}`。

### `portal_log_access_logs` — 门户访问日志表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `tenant_id` / `user_id` / `username` | varchar | UUID、租户、用户与账号快照（均可空，兼容未登录请求） |
| `method` / `path` / `summary` / `status_code` / `duration_ms` | — | 请求方法、路径、摘要、状态码、耗时 |
| `ip` / `user_agent` | varchar | 客户端来源 |
| `created_at` / `updated_at` / `deleted_at` | datetime | 时间戳与软删 |

索引：`ix_system_access_logs_tenant_created(tenant_id,created_at)`、`ix_system_access_logs_{status_code,tenant_id,user_id}`。

### `portal_log_error_logs` — 门户错误日志表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `tenant_id` / `user_id` / `username` | varchar | UUID、租户、用户与账号快照 |
| `level` | varchar(20) | `ERROR` 系统异常 / `WARN` 业务错误 |
| `error_type` / `message` / `stack_trace` | varchar / text | 错误类型、摘要与堆栈 |
| `method` / `path` / `status_code` / `ip` / `user_agent` | — | 请求上下文 |
| `created_at` / `updated_at` / `deleted_at` | datetime | 时间戳与软删 |

索引：`ix_portal_log_error_{tenant_id,level,status_code,path,created_at,user_id}`。

## 接口清单

| 方法与路径 | 权限码 | 说明 |
|---|---|---|
| `GET /logs/operations` | `system:operation:list` | 操作日志分页（支持 page_no/page_size、keyword/module/status/method/start_time/end_time） |
| `GET /logs/operations/modules` | `system:operation:list` | 可选模块列表 |
| `GET /logs/access` | `system:access:list` | 访问日志分页（page_no/page_size + keyword/method/status/start_time/end_time） |
| `GET /logs/errors` | `system:error:list` | 错误日志分页（page_no/page_size + keyword/level/status/start_time/end_time） |
| `GET /logs/errors/{error_id}` | `system:error:list` | 错误详情（含堆栈） |

## 与前端和其他域的协作

- 门户前端 `portal-logs` 包通过 `pages/logs/LogsView.tsx` + `pages/logs/configs.tsx` 复用同一套表格视图渲染三类日志；
- 日志写入由中间件与各业务域的写操作触发；`log_retention_days` 由运营端套餐管理维护（见运营后端 `plan` 域）。

## 常见坑与扩展指引

1. 日志查询强制按 `tenant_id` 过滤，**不要为排障临时开放跨租户日志查询**。
2. 留存期过滤在查询层实现，超出保留期的记录不会返回；若需要真正清理物理数据，应另设归档/清理任务，避免直接删业务表。
3. 新增日志筛选维度时，优先复用 `service.rs` 中的纯函数并在 `tests.rs` 补单测；用户/操作人名称使用写入时快照，不要改成实时 JOIN 用户表。
4. 本域分页参数名为 `page_no` / `page_size`（与绝大多数 Axum 迁移域一致，区别于门户 `task`/`file` 的 `page`/`size`）。Axum `Query` 会静默忽略未声明字段，调用方若传 `page`/`size` 不会报错，但分页会恒定退回第 1 页前 20 条。
