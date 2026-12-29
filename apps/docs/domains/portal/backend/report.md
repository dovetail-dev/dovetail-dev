# 门户后端 · 报告生成域（report）

> 代码位置：`rust-backends/portal-api/src/app/report/`

## 这个域解决什么问题

报告域把一段时间内真实的任务与进展数据交给 LLM，按模板生成结构化工作报告。使用场景：

- 员工一键生成个人周报 / 月报 / 季报 / 年报，或在选择「脱敏明细」时把姓名、联系方式匿名化后再交给模型；
- 部门主管按部门子树统计、租户管理员按全租户统计；
- 租户自定义报告模板（Markdown / HTML / Word 文档），支持租户级与个人级模板、变量预览；
- 配置 OpenAI 兼容模型（可设主模型 + 备用模型、默认模型、调用测试），生成结果可导出 md / html / docx，PDF 由浏览器打印。

## 核心原理

### 1. 三段式异步生成链路

```text
POST /reports（返回 queued 记录）
   └─ tokio::spawn(run_generation)
        ├─ set_status(running)
        ├─ 解析模型配置（指定/默认/备用）与模板（预置/自定义）
        ├─ 校验模板变量白名单（is_allowed_variable）
        ├─ 按 scope（self/dept/tenant）+ 周期时间窗查询任务、日志、执行人、姓名与部门名
        ├─ 按 input_mode（summary/detail/masked）组装 LLM 数据（masked 走匿名化）
        ├─ build_prompt(system, user) → llm::chat_with_fallback（主模型失败自动切备用）
        ├─ parse_llm_values（解析模型返回的模板变量 JSON，兼容代码块围栏）
        └─ set_success(values_json, task_count, tokens_used, model_name) + 站内通知
             失败时 set_failed(error_message) + report_failed 通知
```

前端在存在 `queued` / `running` 记录时每 4 秒轮询列表，状态终态后展示与下载。生成不阻塞 HTTP 请求；`run_generation` 内部错误统一落库并通知，不会留下永久 `running` 记录。

### 2. 模型配置与降级

`portal_system_model_configs` 复用自租户 LLM 配置表：`provider = openai_compatible`，`base_url`、`model_name`、`temperature`、`max_tokens`、`timeout_seconds`；**`api_key_enc` 用 Fernet 加密落库**（`llm_key` 派生密钥）。`resolve_model` 支持按 ID 指定、否则取租户默认模型；`llm::chat_with_fallback` 在主模型失败时自动使用 `backup_model_id` 指向的备用模型，并记录实际使用的模型名与消耗 token。`POST /model-configs/{id}/test` 做连通性测试。

### 3. 模板与变量机制

- 预置模板在 `service.rs::preset_templates()`（周报、月报等），`template_key` 标记预置标识，`template_scope = preset`；
- 自定义模板来自 `portal_task_report_templates`（`scope = tenant/personal`），正文可以是 md/html 文本，或上传 docx 后由 `extract_docx_text` 从 `word/document.xml` 提取纯文本并保留变量占位符；
- `parse_variables` 识别 `{{变量名}}` 与敏感标记；`is_allowed_variable` 强制白名单，未知变量直接拒绝；
- `preview_template` 高亮占位符，`render_template_preview` / `render_html_document` / `render_docx_from_text` / `render_docx` 负责按 `format` 渲染预览与导出。

### 4. 匿名化（masked 输入模式）

`input_mode` 有三档：`summary`（汇总摘要）、`detail`（完整明细）、`masked`（脱敏明细）。`mask_data` / `mask_data_by_variables` 仅对模板声明为敏感的字段做处理：

- `name_aliases` 为涉及的用户生成稳定别名（如「人员 A」），在任务标题、日志内容与联系人里一致替换；
- `mask_contacts` 遮罩手机号、邮箱等联系方式；
- 姓名别名映射只在生成本次请求内使用，不落库明文替换。

这样既能让 LLM 分析「谁做了什么」，又不把真实姓名与联系方式送出租户。

### 5. 统计范围与周期

`scope = self / dept / tenant`：`dept` 时先用 `descendant_ids` 取部门子树并锁定 `scope_dept_id`（生成时固定，避免后续组织调整影响历史报告）；`period = week/month/quarter/year/custom` 由 `period_range` 换算 `date_from`、`date_to`（含端点）。`validate_scope` 校验当前用户是否有权生成该范围报告。

## 模块清单

| 文件 | 职责 |
|---|---|
| `mod.rs` | 域声明与导出 |
| `routes.rs` | 13 条路由：模型配置、模板、报告生成与下载 |
| `model.rs` | `ModelConfigRow`、`TemplateRow`、`ReportRow` 及聚合上下文结构 |
| `dto.rs` | 请求/响应 DTO 与 `fmt_time` |
| `service.rs` | 1008 行纯逻辑：预置模板、变量解析与白名单、周期换算、匿名化 `mask_data*`、占位符替换、md/html/docx 渲染、Prompt 构造、`ReportAggregate::to_llm_data` |
| `llm.rs` | OpenAI 兼容 `/chat/completions` 请求、`chat_with_fallback`、`test_connection` |
| `repository.rs` | 模型配置/模板/报告 CRUD、状态更新、任务与日志统计查询 |
| `handler.rs` | 1104 行：权限与可见性判断、模板 docx 文本提取、`run_generation` 异步编排、生成与重新生成、下载导出 |

## 数据库表设计

### `portal_system_model_configs` — 租户 LLM 模型配置表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `tenant_id` | varchar(36) PK | 配置 UUID、所属租户 |
| `name` / `provider` | varchar | 配置名、`openai_compatible` |
| `base_url` / `model_name` | varchar | 接口根地址与模型名 |
| `api_key_enc` | text | API Key（Fernet 密文） |
| `enabled` / `is_default` | tinyint(1) | 启用与租户默认（默认唯一） |
| `temperature` / `max_tokens` / `timeout_seconds` | double / int | 生成参数与超时 |
| `backup_model_id` | varchar(36) NULL | 备用模型配置 ID |
| `sort` / `created_at` / `updated_at` / `deleted_at` / `vk_id` / `vk_tenant_name` | — | 排序、时间戳、软删与「租户+名称」虚拟唯一键 |

索引：`uk_model_config_tenant_name(vk_tenant_name) UNIQUE`、`ix_model_config_tenant`。

### `portal_task_report_templates` — 报告模板表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `tenant_id` | varchar(36) PK | 模板 UUID、租户 |
| `scope` / `owner_id` | varchar | `tenant` 租户模板 / `personal` 个人模板；个人模板填 `owner_id` |
| `name` / `format` | varchar | 模板名、`md/docx/html` |
| `file_id` / `file_name` | varchar | 统一文件模块 ID 与原始文件名 |
| `content` | text | 模板正文（md/html 文本，docx 为提取文本） |
| `variables` | text | 模板变量清单 JSON 数组 |
| `created_at` / `updated_at` / `deleted_at` / `vk_id` / `vk_scope_name` | — | 时间戳、软删与「租户+范围+归属人+名称」虚拟唯一键 |

索引：`uk_report_template_scope_name(vk_scope_name) UNIQUE`、`ix_report_template_{scope,owner,file}`。

### `portal_task_report_reports` — 报告生成记录表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `tenant_id` / `creator_id` | varchar(36) PK | 报告 UUID、租户、生成人 |
| `title` | varchar(200) | 报告标题 |
| `scope` / `scope_dept_id` | varchar | `self/dept/tenant` 与生成时锁定的部门 ID |
| `period` / `date_from` / `date_to` | varchar / datetime | 周期快捷项与时间窗 |
| `template_id` / `template_key` / `template_scope` | varchar NULL | 自定义模板 ID 或预置模板标识与来源 |
| `format` | varchar(10) | `md/docx/html` |
| `model_config_id` / `model_name` | varchar | 使用的模型配置与生成时模型名快照 |
| `input_mode` | varchar(10) | `summary/detail/masked` |
| `status` | varchar(15) | `queued/running/success/failed` |
| `values_json` / `error_message` | text | LLM 输出的模板变量值 JSON / 失败原因 |
| `task_count` / `tokens_used` | int | 纳入统计的任务数、消耗 token |
| `created_at` / `updated_at` / `deleted_at` / `vk_id` | — | 时间戳与软删 |

索引：`ix_report_creator_status(tenant_id,creator_id,status)`、`ix_report_created(tenant_id,created_at)`。设计要点：报告保存的是**变量值 JSON 与模板引用**，导出时按模板与格式现渲染，支持同一份报告不同格式下载。

## 接口清单

| 分组 | 路径 | 说明 |
|---|---|---|
| 模型 | `GET/POST /model-configs`、`GET /model-configs/available`、`PUT/DELETE /model-configs/{id}`、`POST /model-configs/{id}/test` | 租户模型配置与连通性测试 |
| 模板 | `GET/POST /report-templates`、`GET /report-templates/{id}/preview`、`PUT/DELETE /report-templates/{id}` | 模板 CRUD 与变量高亮预览 |
| 报告 | `GET/POST /reports`、`GET/DELETE /reports/{id}`、`POST /reports/{id}/regenerate`、`GET /reports/{id}/download` | 异步生成、列表、详情、重生成、导出 |

## 与前端和其他域的协作

- 门户前端 `portal-task` 包的 `ReportPage.tsx`、`ReportTemplatePage.tsx` 调用本域；`portal-system` 的 `ModelConfigPage.tsx` 管理模型配置；LLM 配置表同时被两个页面复用。
- 统计数据源来自任务域的任务、进展日志、执行人关联与身份域的用户/部门名；模板文件与导出文件复用文件域。

## 常见坑与扩展指引

1. API Key 与 S3 密钥一样必须密文落库，绝不回显明文；`mask_api_key()` 用于输出脱敏。
2. 新增模板变量必须同步加入 `is_allowed_variable` 白名单与 `ReportAggregate::to_llm_data`，否则生成会因未知变量失败。
3. 异步生成所有错误必须写 `set_failed` 并发通知，防止前端轮询永远停在 `running`。
4. masked 只匿名化模板声明的敏感字段，新增敏感字段时要同步 `mask_data_by_variables` 的变量别名逻辑。
