# 门户前端 · 日志审计包（portal-logs）

> 代码位置：`dovetail-dev/packages/portal-logs/`

## 这个包解决什么问题

提供门户端「操作日志 / 访问日志 / 错误日志」三个查询页面，对应后端 [日志审计域](/domains/portal/backend/log)。三个页面共用一套查询与表格交互范式，检索条件与结果列按日志类型配置化定义。

## 模块清单

| 文件 | 职责 |
|---|---|
| `manifest.ts` | `permissions` 与 `views` 映射：`system:operation:list → PortalOperationLogs`、`system:access:list → PortalAccessLogs`、`system:error:list → PortalErrorLogs`；`pages` 登记「操作/访问/错误日志 · 系统管理」 |
| `pages/logs/configs.tsx` | 三种日志的数据类型 `OperationLogItem` / `AccessLogItem` / `ErrorLogItem` / `ErrorLogDetail`、`PageData<T>`、标签色工具 `ToneTag`、`statusTone`（2xx 绿 / 4xx 橙 / 5xx 红）、`methodTone`、`levelTone`、筛选下拉 `STATUS_OPTIONS` / `METHOD_OPTIONS` |
| `pages/logs/LogsView.tsx` | 三个页面组件：`PortalOperationLogs`、`PortalAccessLogs`、`PortalErrorLogs`；封装查询状态、筛选行、表格列与详情抽屉 |
| `views.tsx` / `index.ts` | 导出页面组件 |
| `pages/logs/logs.css` | `dt-logs-` 前缀样式，引用 `var(--dovetail-*)` |

## 实现原理与使用场景

### 1. 数据获取

三个页面均通过 `useDovetail().api` 与 TanStack Query `useQuery` 获取数据，`queryKey` 包含页面、尺寸与已应用的筛选条件（如 `['portal-logs', 'operations', page, size, applied]`）；翻页或点击「搜索」时更新 `applied` 触发刷新。筛选行统一用 `SearchRow`（带「重置」按钮，`reset()` 清空关键字、状态、方法、时间范围并回到第 1 页）。

**分页参数命名**：后端日志域 `LogQuery` 读取 `page_no` / `page_size`（Axum 会忽略未声明的查询字段，传 `page` / `size` 不会报错，但会静默退回第 1 页 20 条，表现为「翻页发了请求但表格不变」）。因此本包请求时须把组件状态 `page`、`size` 映射为 `page_no: page`、`page_size: size`。

### 2. 三类页面的差异

| 页面 | 接口 | 特色交互 |
|---|---|---|
| 操作日志 | `GET api/v1/logs/operations`、`GET api/v1/logs/operations/modules`（模块下拉） | 展示操作人、模块、动作、目标 ID、状态、耗时；详情抽屉展示 `before_state` / `after_state` 变更快照与错误信息 |
| 访问日志 | `GET api/v1/logs/access` | 展示账号、方法、路径、摘要、状态码、耗时、IP、UA；`statusTone`/`methodTone` 着色 |
| 错误日志 | `GET api/v1/logs/errors`、`GET api/v1/logs/errors/{id}` | 按 `levelTone` 区分 `ERROR`/`WARN`；点击行打开详情抽屉按需加载 `stack_trace` 堆栈 |

### 3. 权限与视觉

三个页面的可见性由后端菜单权限码控制，`manifest.permissions` 与后端 `system:*:list` 一一对应；页面内不重复做按钮级鉴权（只读查询）。状态标签颜色通过 `TagBox` 与 `var(--dovetail-*)` 语义色实现，暗色模式自动适配。

## 与后端的对应

| 前端调用 | 后端来源 |
|---|---|
| `/logs/operations`、`/logs/operations/modules` | [日志审计域](/domains/portal/backend/log) `portal_log_operation_logs` |
| `/logs/access` | `portal_log_access_logs` |
| `/logs/errors`、`/logs/errors/{id}` | `portal_log_error_logs` |

后端按当前租户 `tenant_id` 隔离并按套餐 `log_retention_days` 截断留存期，前端无需传 `tenant_id`。

## 常见坑与扩展指引

1. 日志筛选条件较多，注意区分「编辑中的筛选状态」与「已应用筛选 `applied`」，避免每次输入都发请求。
2. 状态码区间选项（`2xx`/`4xx`/`5xx`）与后端 `status_code_matches` 对齐；新增筛选维度时同步更新后端 `LogQuery` 与前端 `SearchRow`。
3. 错误堆栈详情走独立 `useQuery`，仅在抽屉打开时按需请求，不要在列表接口返回全量 `stack_trace`。
