# 运营后端 · 功能字典域（feature）

> 代码位置：`rust-backends/ops-api/src/app/feature/`

## 这个域解决什么问题

功能字典把「一个可售卖的业务功能」抽象成 **`default_menu`（默认菜单模板）** 和 **`permission_codes`（权限点清单）**，供运营人员定义套餐包含哪些能力，新租户开通或变更套餐时由门户端据此生成租户菜单与角色权限。

典型使用场景：

1. 运营定义「任务管理」「文件管理」「报告生成」等功能，配置其默认菜单树与权限点，先以 `draft` 草稿保存，校验通过后发布为 `active`；
2. 在套餐编辑页勾选已发布功能，形成 `common_tenant_plan_features` 关联（见 [套餐管理域](/domains/ops/backend/plan)）；
3. 门户端租户开通/变更套餐时读取功能字典，把菜单模板落地为 `portal_system_menus` 与 `portal_system_role_menus`（见 [门户内部域](/domains/portal/backend/internal)）；
4. 运营端查看门户权限契约快照（见 [门户目录域](/domains/ops/backend/catalog)），确认前端声明的权限点与功能字典一致。

## 核心原理

### 权限码

| 权限码 | 用途 |
|---|---|
| `ops:feature:list` | 查看功能列表与详情 |
| `ops:feature:create` | 新建功能 |
| `ops:feature:update` | 编辑功能信息、默认菜单模板 |
| `ops:feature:publish` | 单个/批量发布、下架功能（改 `status`） |
| `ops:feature:delete` | 批量删除功能 |

另有 `GET /features/options` 使用 **`ops:plan:list`** 鉴权，因为该接口服务于套餐编辑页的下拉选项，运营人员只要能编辑套餐就应能读取已发布功能选项。

### 菜单模板与权限点的派生关系

`default_menu` 是一棵 JSON 菜单树，节点含 `name`、`type`（`catalog` / `menu` / `button`）、`path`、`permission`、`children`。后端在 `service.rs` 中提供两个纯函数：

- `validate_menu_template(nodes, allowed)`：递归校验模板结构。
  - `type == "menu"` 的节点必须同时配置 `path` 与 `permission`（页面节点不能无路由或无权限点）；
  - 任何节点都**禁止使用 `ops:` 前缀权限点**，避免运营端权限混入门户菜单；
  - 当传入 `allowed`（门户端声明的权限点集合）时，还会核对每个权限点是否已在门户端声明；Rust 侧调用时传 `None`，跳过跨端比对以避免本地目录为空导致误拦截。
- `derive_permission_codes(nodes)`：先序递归遍历整棵菜单树，收集所有非空 `permission` 并去重，保持出现顺序，得到 `permission_codes`。

**关键约束：权限点始终以 `default_menu` 为准，不接受客户端提交的展示快照。** 编辑时：
- 若传了 `default_menu`，重新校验并重新派生 `permission_codes`；
- 若只传了 `permission_codes`，后端会读取数据库中现有的 `default_menu` 再派生一次——即忽略客户端传来的权限点列表。

### 编码与状态校验

- `valid_dict_code(code, 64)`：功能编码 1–64 位，必须**小写字母开头**，仅允许小写字母、数字、下划线、连字符；
- `valid_name(name, 100)`：名称 1–100 字符；
- `status` 只允许 `draft`（草稿）/ `active`（已发布）/ `disabled`（已下架），仅 `active` 功能进入 `/features/options` 与门户目录快照；
- 新建功能固定为 `draft`，需显式调用发布接口才能生效。

### 删除保护

`batch_feature_delete` 逐项检查 `common_tenant_plan_features` 引用：
- 被任意未删除套餐引用 → 跳过，并在响应 `skipped` 中给出「被套餐 X, Y 引用」原因；
- 无引用 → 先清理残留关联行，再软删 `deleted_at`。

若请求中存在不存在或已删除的 ID，整个请求返回 404（先全量校验，再执行删除）。

## 模块清单

| 文件 | 职责 |
|---|---|
| `routes.rs` | 注册 6 条路由：`/features`、`/features/options`、`/features/batch-status`、`/features/batch-delete`、`/features/{id}`、`/features/{id}/status` |
| `handler.rs` | `list_features`、`feature_options`、`create_feature`、`update_feature`、`publish_feature`、`batch_feature_status`、`batch_feature_delete`；包含过滤、编码/模板校验、引用保护与响应组装 |
| `service.rs` | 通用纯逻辑：`dedupe`、`valid_dict_code`、`valid_name`、`valid_status`、`parse_dt`、`parse_json_array`、`parse_json_object`、`derive_permission_codes`、`validate_menu_template`、`catalog_version`；这些函数被 `plan`、`tenant`、`catalog` 等域共用 |
| `repository.rs` | `feature_out`：按 ID 读取未删除功能并输出含 `default_menu`、`permission_codes` 的 JSON |
| `model.rs` | `FeatureRow` 等 SQLx 元组行类型 |
| `dto.rs` | `FilterQuery`、`StatusQuery`、`IdsBody`、`BatchStatusBody`、`FeatureCreate`、`FeatureUpdate` 及共用 `TenantCreate`、`PlanCreate` 等结构 |
| `tests.rs` | 单元测试占位（`#![allow(dead_code)]` 迁移骨架） |

## 数据库表设计

### `common_tenant_features` — 功能字典表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | varchar(36) | UUID 主键 |
| `code` | varchar(64) | 功能编码，唯一（`vk_code`） |
| `name` | varchar(100) | 功能名称 |
| `category` | varchar(50) NULL | 功能分类，列表按 `category,code` 排序 |
| `description` | text NULL | 描述说明 |
| `default_menu` | json NOT NULL | 默认菜单模板（JSON 数组） |
| `permission_codes` | json NOT NULL | 由模板派生的门户权限点清单（JSON 数组） |
| `status` | varchar(20) | `draft` / `active` / `disabled`，默认 `draft` |
| `created_at` / `updated_at` | datetime | 创建、更新时间 |
| `deleted_at` | datetime NULL | 软删除时间 |
| `vk_id` / `vk_code` | varchar GENERATED VIRTUAL | 虚拟唯一键，软删后自动变 NULL |

索引：`PRIMARY KEY(id)`、`UNIQUE KEY uq_system_features_vk_code(vk_code)`、`KEY ix_system_features_vk_id(vk_id)`。表字符集 `utf8mb4 / utf8mb4_unicode_ci`。

### `common_tenant_plan_features` — 套餐-功能关联表

| 字段 | 类型 | 说明 |
|---|---|---|
| `plan_id` | varchar(36) | 套餐 ID，外键关联 `common_tenant_plans(id)` ON DELETE CASCADE |
| `feature_id` | varchar(36) | 功能 ID，外键关联 `common_tenant_features(id)` ON DELETE CASCADE |

联合主键 `(plan_id, feature_id)`，另有 `feature_id` 普通索引。功能软删不会触发外键级联，因此删除前必须由应用层检查引用。

## 接口清单

业务响应统一为 `{"code":0,"message":"ok","data":...}`。

| 方法与路径 | 权限码 | 请求/说明 |
|---|---|---|
| `GET /features` | `ops:feature:list` | 查询参数 `keyword`、`status`；内存过滤后返回功能数组（含 `default_menu`、`permission_codes`） |
| `GET /features/options` | `ops:plan:list` | 返回所有 `status='active'` 功能的 `{id,code,name,category}` 供套餐编辑勾选 |
| `POST /features` | `ops:feature:create` | `FeatureCreate`：编码、名称、分类、描述、`default_menu`；创建为 `draft` |
| `PUT /features/{id}` | `ops:feature:update` | `FeatureUpdate`：动态拼 UPDATE 字段，模板变更时重算权限点 |
| `PATCH /features/{id}/status?status=` | `ops:feature:publish` | 单个发布/下架，返回最新功能对象 |
| `POST /features/batch-status` | `ops:feature:publish` | `{ids,status}` 批量改状态，返回 `{"updated": n}` |
| `POST /features/batch-delete` | `ops:feature:delete` | `{ids}` 批量软删，返回 `{"deleted": n, "skipped": [...]}` |

## 使用场景

- **上线新能力**：先创建 `draft` 功能 → 配置菜单模板 → 发布为 `active` → 挂到目标套餐 → 租户升级套餐后自动获得新菜单与权限点。
- **灰度与下架**：把功能改为 `disabled` 后，它不再出现在 `/features/options` 与门户目录快照中，但已订阅套餐的关联记录仍在，恢复 `active` 即可重新可用。
- **清理无效功能**：批量删除时，被引用的功能会被跳过并说明被哪些套餐引用，避免误删线上租户能力。

## 与前端和其他域的协作

- 前端 `ops-system` 的 `FeaturesPage.tsx` 与 `PlansPage.tsx` 分别维护功能字典、套餐功能勾选；
- [套餐管理域](/domains/ops/backend/plan) 通过 `common_tenant_plan_features` 把功能挂到套餐；
- [门户目录域](/domains/ops/backend/catalog) 汇总所有 `active` 功能的 `permission_codes`，生成版本化的门户权限契约快照；
- 门户端 `internal` 域在租户 bootstrap 时按套餐功能落地菜单与权限，`identity` 域再据此计算用户可访问菜单与权限码。

## 常见坑与扩展指引

1. `default_menu` 必须严格遵守门户菜单节点结构，否则 `validate_menu_template` 会拒绝保存；页面（`type=menu`）忘记填 `path` 或 `permission` 是最常见错误。
2. 不要在模板里写 `ops:` 权限点，也不要试图通过 `permission_codes` 字段绕过模板直接注入权限——后端会以模板重算覆盖。
3. Rust 侧 `validate_menu_template(..., None)` 跳过了「门户端是否声明」的校验；如需恢复强校验，应先确保 `catalog` 域能提供完整的 `allowed` 集合，再传入 `Some(&allowed)`。
4. 删除功能前务必检查套餐引用，且注意软删表的外键不会级联，代码中必须显式清理 `common_tenant_plan_features` 残留行。
5. `catalog_version` 使用排序后权限码的 FNV-1a 哈希（12 位十六进制），仅反映权限码集合变化，不包含菜单展示名称或排序变化。
