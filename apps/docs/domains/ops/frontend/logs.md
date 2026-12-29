# 运营前端 · 日志审计包（ops-logs）

> 代码位置：`dovetail-dev/packages/ops-logs/`

## 这个包解决什么问题

为运营人员提供三类平台级日志的查询界面：操作日志（写操作审计）、访问日志（HTTP 请求概要）、错误日志（业务错误与系统异常），支持筛选、分页、按需加载详情抽屉与差异/堆栈展示。对应后端 [运营日志审计域](/domains/ops/backend/log)。

## 模块清单

| 文件 | 职责 |
|---|---|
| `manifest.ts` | `targets: ['ops']`、`permissions: ['ops:log:list','ops:access-log:list','ops:error-log:list']`，`views` 把三个权限码分别映射到 `OpsOperationLogs` / `OpsAccessLogs` / `OpsErrorLogs`，`pages` 登记权限点下拉选项 |
| `views.tsx` / `index.ts` | 统一导出三个视图组件 |
| `pages/logs/LogsView.tsx` | 三个页面组件共用 `SearchRow`、`Pager` 与 `pretty()` 工具；TanStack Query 管理列表与详情请求 |
| `pages/logs/configs.tsx` | 数据类型 `OpsLog` / `OpsLogDetail` / `OpsAccessLog` / `OpsErrorLog` / `OpsErrorLogDetail` / `PageData<T>`，以及 `ToneTag`、`statusTone`、`methodTone`、`levelTone`、`STATUS_OPTIONS`、`METHOD_OPTIONS` |
| `pages/logs/logs.css` | 页面样式（等宽字体、diff 卡片、堆栈框，引用 `var(--dovetail-*)`） |

## 实现原理与使用场景

### 共同查询范式

- 三个页面均使用 `useQuery` 调用 `useDovetail().api.get`，`placeholderData: (prev) => prev` 让翻页/筛选时保留上一页数据避免闪烁；
- 筛选条件集中在 `applied` 状态，点击「查询」或回车后重置 `page = 1` 并更新 `applied`，触发 `queryKey` 变化；「重置」清空所有条件并回到第一页；
- 统一分页参数 `page_no`、`page_size`（操作日志 10/20/50，访问与错误日志 20/50/100），响应按 `PageData<T>` 解析。

### 操作日志 `OpsOperationLogs`

- 筛选：关键字（操作人 / 目标）、`TOTAL` 计数；
- 列表列：时间、操作人、动作、模块、目标、IP、详情按钮；
- 点击「详情」打开 `Drawer`，并**按需**发起 `GET /logs/{id}`（`enabled: Boolean(detailRow?.id)`），展示 `detail` 中的 `method/path/status/duration_ms/changes`；
- `changes` 以「变更前 / 变更后」双代码块展示，用 `pretty()` 格式化 JSON 字符串，非 JSON 文本原样显示；`detail.raw` 显示补充说明。

### 访问日志 `OpsAccessLogs`

- 筛选：关键字（用户 / 路径 / 接口）、方法下拉（`METHOD_OPTIONS`）、状态码段（`STATUS_OPTIONS`：`2xx/4xx/5xx`）、时间范围 `DateRangeInput`，另有「刷新」按钮；
- `methodTone` 按 HTTP 方法着色（GET 蓝、POST 绿、PUT/PATCH 橙、DELETE 红），`statusTone` 按状态码段着色（<300 绿、<400 蓝、<500 橙、≥500 红）；
- 详情抽屉直接复用行数据，展示 IP、UA、耗时等，不额外请求接口。

### 错误日志 `OpsErrorLogs`

- 筛选：关键字（用户 / 类型 / 消息 / 路径）、级别（`ERROR`/`WARN`）、状态码段（`4xx/5xx`）、时间范围；
- `levelTone` 为 `ERROR` 红、`WARN` 橙；列表不含堆栈，点击「详情」才按需请求 `GET /error-logs/{id}` 获取 `stack_trace` 并以 `<pre>` 展示。

## 与后端的对应

| 前端调用 | 后端接口 | 权限码 |
|---|---|---|
| `GET api/v1/logs`、`GET api/v1/logs/{id}` | `/logs`、`/logs/{id}` | `ops:log:list` |
| `GET api/v1/access-logs` | `/access-logs` | `ops:access-log:list` |
| `GET api/v1/error-logs`、`GET api/v1/error-logs/{id}` | `/error-logs`、`/error-logs/{id}` | `ops:error-log:list` |

详见 [运营日志审计域](/domains/ops/backend/log)。

## 常见坑与扩展指引

1. **查询参数必须与后端 DTO 同名**：Axum 的 `Query` 提取器默认忽略未声明的查询字段，传错名字不会报错，只会静默失效。本包统一使用 `page_no`/`page_size`（后端 `LogQuery` 兼容 `page`/`size` 别名），访问/错误日志的 `start_time`/`end_time` 由后端 `LogQuery` + `handler.rs` 的时间过滤实现（格式 `YYYY-MM-DDTHH:mm:ss`）。新增筛选条件时须前后端同提交对齐。
2. 操作日志后端支持 `action` 过滤，但前端筛选行未暴露该条件；需要按动作排查时可在 `OpsOperationLogs` 的 `applied` 中追加 `action`。
3. 详情请求用 `enabled: Boolean(detailRow?.id)` 控制，只有在选中行后才触发；不要改成列表预加载所有详情，否则 `detail` 与 `stack_trace` 会显著放大请求体积。
4. 所有色调封装在 `configs.tsx` 的 `ToneTag` 与 `*Tone` 函数中，新增日志级别或状态码段时只需扩展这些纯函数，业务组件不硬编码颜色。
