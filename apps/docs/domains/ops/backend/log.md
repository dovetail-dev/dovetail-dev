# 运营后端 · 日志审计域（log）

> 代码位置：`rust-backends/ops-api/src/app/log/`

## 这个域解决什么问题

运营端提供三类平台级审计日志的查询能力：谁做了什么写操作（操作日志）、每次 HTTP 请求概要（访问日志）、业务错误与系统异常（错误日志）。用于安全追溯、故障排查与运营仪表盘入口。

使用场景：

1. 运营在「操作日志」页按关键字或动作筛选写操作，点开某条查看 `detail` 中的变更前后 JSON；
2. 在「访问日志」页按方法（`GET/POST/...`）与状态码段（`4xx`、`5xx`）定位异常请求与慢请求；
3. 在「错误日志」页按级别（`ERROR`/`WARN`）、状态码、关键字排查异常，打开详情查看 `stack_trace`；
4. 运营仪表盘以 `ops:log:list` 权限控制「操作日志」快捷入口。

> **重要边界**：Rust 版 `ops-api` 的 `log` 域目前**只读**，写库逻辑尚未迁移到 Rust 中间件；三张表由平台侧写入并在运营端查询。门户端日志（按租户隔离、受 `log_retention_days` 约束）见 [门户日志域](/domains/portal/backend/log)。

## 核心原理

### 三类日志与权限码

| 日志类型 | 表 | 权限码 | 列表 / 详情 |
|---|---|---|---|
| 操作日志 | `ops_log_operation_logs` | `ops:log:list` | `GET /logs` / `GET /logs/{id}` |
| 访问日志 | `ops_log_access_logs` | `ops:access-log:list` | `GET /access-logs`（无详情接口） |
| 错误日志 | `ops_log_error_logs` | `ops:error-log:list` | `GET /error-logs` / `GET /error-logs/{id}` |

### 查询与过滤范式

三个列表接口都遵循同一套「全量读出 → 内存过滤 → 内存分页」流程（`ORDER BY created_at DESC, id DESC`）：

- `contains_any(fields, keyword)`：对指定字段做大小写敏感的子串包含匹配；
  - 操作日志：`user_name`、`target`；
  - 访问日志：`username`、`path`、`summary`；
  - 错误日志：`username`、`path`、`error_type`、`message`。
- `page_args(q)`：`page_no` 默认 1、最小 1；`page_size` 默认 20、钳制在 `1..=200`；
- 返回统一分页结构 `{"items": [...], "total": n, "page": page, "size": size}`。

专项过滤：

| 参数 | 适用接口 | 逻辑 |
|---|---|---|
| `action` | `/logs` | 精确匹配 `action` |
| `method` | `/access-logs` | 转大写后与 `method` 比较 |
| `status` | `/access-logs`、`/error-logs` | `status_match`：支持精确码（如 `403`）与状态码段（如 `2xx`、`4xx`、`5xx`）；非数字/非 `Nxx` 的值**忽略过滤** |
| `level` | `/error-logs` | 转大写后与 `level` 比较（`ERROR` / `WARN`） |

### 详情按需展开

- 操作日志：列表 `operation_out(&r, false)` 把 `detail` 作为原始字符串返回；详情 `operation_out(&r, true)` 调 `parse_detail`：合法 JSON 则解析为对象，否则包成 `{"raw": text}`，避免前端展示大段原始 JSON 字符串。
- 错误日志：列表 `error_out(&r, false)` **不返回 `stack_trace`**，减少传输体积；详情 `error_out(&r, true)` 才附加 `stack_trace`。

### 平台级视角

三张表**不带 `tenant_id`**，运营端按平台全局查看，无 `data_scope` 过滤；权限边界仅由 `ops:log:list` / `ops:access-log:list` / `ops:error-log:list` 控制。这与门户端按 `tenant_id` 隔离的 `portal_log_*` 表不同。

## 模块清单

| 文件 | 职责 |
|---|---|
| `routes.rs` | 注册 5 条路由：`/logs`、`/logs/{id}`、`/access-logs`、`/error-logs`、`/error-logs/{id}` |
| `handler.rs` | `list_logs`、`log_detail`、`access_logs`、`error_logs`、`error_detail`：权限校验、SQL 读取、内存过滤分页、调用输出转换 |
| `service.rs` | 纯逻辑：`status_match`、`contains_any`、`page_args`、`parse_detail`、`operation_out`、`access_out`、`error_out` |
| `model.rs` | `OperationRow`、`AccessRow`、`ErrorRow` 三个 SQLx 元组行类型 |
| `dto.rs` | `LogQuery`（`page_no`、`page_size`、`keyword`、`action`、`method`、`status`、`level`） |
| `repository.rs` | 空模块（SQL 直接写在 `handler.rs`） |
| `tests.rs` | 单元测试占位 |

## 数据库表设计

### `ops_log_operation_logs` — 运营操作日志

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | varchar(36) | UUID 主键 |
| `user_id` / `user_name` | varchar | 运营用户 ID 与用户名快照 |
| `action` | varchar(100) | 操作动作 |
| `module` / `target` | varchar NULL | 所属模块、目标对象描述 |
| `detail` | text NULL | 操作详情（JSON，如变更前后字段） |
| `ip` | varchar(64) NULL | 客户端 IP |
| `created_at` | datetime | 创建时间 |

索引：`PRIMARY KEY(id)`、`ix_ops_operation_logs_operator_id(user_id)`。

### `ops_log_access_logs` — 运营访问日志

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | varchar(36) | UUID 主键 |
| `user_id` / `username` | varchar NULL | 请求用户 ID 与账号快照，未登录为空 |
| `method` / `path` / `summary` | varchar NULL | HTTP 方法、路径、接口摘要 |
| `status_code` / `duration_ms` | int NULL | 响应状态码与耗时（毫秒） |
| `ip` / `user_agent` | varchar NULL | 客户端 IP 与 UA |
| `created_at` | datetime | 请求完成时间 |

索引：`PRIMARY KEY(id)`、`ix_ops_log_access_user_id`、`ix_ops_log_access_username`、`ix_ops_log_access_path`、`ix_ops_log_access_created_at`。

### `ops_log_error_logs` — 运营错误日志

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | varchar(36) | UUID 主键 |
| `user_id` / `username` | varchar NULL | 请求用户 ID 与账号快照 |
| `level` | varchar(20) NOT NULL | `ERROR` 系统异常 / `WARN` 业务错误 |
| `error_type` / `message` | varchar / text NULL | 错误类型或错误码、错误摘要 |
| `stack_trace` | text NULL | 异常堆栈（仅详情接口返回） |
| `method` / `path` / `status_code` | — | 请求上下文 |
| `ip` / `user_agent` / `created_at` | — | 客户端信息与发生时间 |

索引：`PRIMARY KEY(id)`、`ix_ops_log_error_user_id`、`ix_ops_log_error_level`、`ix_ops_log_error_path`、`ix_ops_log_error_status_code`、`ix_ops_log_error_created_at`。

三张表均为 `utf8mb4 / utf8mb4_unicode_ci`，无软删字段、无租户维度。

## 接口清单

业务响应统一为 `{"code":0,"message":"ok","data":...}`。

| 方法与路径 | 权限码 | 说明 |
|---|---|---|
| `GET /logs` | `ops:log:list` | 操作日志分页列表，支持 `keyword`、`action`、`start_time`、`end_time`、`page_no`、`page_size` |
| `GET /logs/{id}` | `ops:log:list` | 操作日志详情，`detail` 解析为 JSON；不存在返回 404 |
| `GET /access-logs` | `ops:access-log:list` | 访问日志分页列表，支持 `keyword`、`method`、`status`、`start_time`、`end_time`、`page_no`、`page_size` |
| `GET /error-logs` | `ops:error-log:list` | 错误日志分页列表，支持 `keyword`、`level`、`status`、`start_time`、`end_time`、`page_no`、`page_size`；不含 `stack_trace` |
| `GET /error-logs/{id}` | `ops:error-log:list` | 错误日志详情，附加 `stack_trace`；不存在返回 404 |

## 使用场景

- **审计追溯**：某租户配置被改动后，按操作对象关键字检索操作日志，查看详情中的 `changes` 字段定位操作人与变更内容；
- **接口排障**：访问日志按 `status=5xx` 找出失败请求，结合 `duration_ms` 与 `path` 判断慢接口；
- **异常定位**：错误日志按 `level=ERROR` 过滤，打开详情获取完整堆栈。

## 与前端和其他域的协作

- 运营前端 `packages/ops-logs` 包提供 `OpsOperationLogs`、`OpsAccessLogs`、`OpsErrorLogs` 三个视图，并在 `manifest.ts` 中通过 `views` 映射到 `ops:log:list`、`ops:access-log:list`、`ops:error-log:list`；
- `packages/ops-dashboard/src/pages/dashboard/OpsDashboardPage.tsx` 用 `ops:log:list` 控制「操作日志」快捷入口；
- 门户端的 `portal_log_*` 三表由 [门户日志域](/domains/portal/backend/log) 维护并按租户 `log_retention_days` 截断，与本域的表和权限完全独立。

## 常见坑与扩展指引

1. **写侧尚未迁移**：Rust 版 `ops-api` 目前没有向三张 `ops_log_*` 表写入的中间件；部署新库时若不从旧版导入或补写日志中间件，运营日志页面会一直为空。
2. **全表读入内存后分页**：三个接口都一次性 `fetch_all` 再内存过滤，日志量增长后会有明显内存与延迟压力；扩展时应改为 SQL `WHERE` + `LIMIT/OFFSET`，并给 `created_at` 加索引。
3. `status` 过滤中无法识别的值会被静默忽略（返回全部），前端下拉应限定为 `2xx/3xx/4xx/5xx` 或精确三位状态码。
4. `keyword` 匹配是大小写敏感的子串匹配，与 `oauth_client` 域的小写包含匹配不同；中文关键字不受影响，英文大小写需留意。
5. 详情接口按需包含 `detail` 解析结果和 `stack_trace`，不要为了省事在列表接口返回堆栈，否则列表响应会显著膨胀。
6. `LogQuery` 的分页字段为 `page_no`/`page_size`（`#[serde(alias = "page")]` / `alias = "size"` 兼容旧调用方）。Axum `Query` 会静默忽略未声明字段，新增筛选条件时必须同步在 `dto.rs` 声明并在 `handler.rs` 实现过滤，否则前端发了请求也不会生效。
