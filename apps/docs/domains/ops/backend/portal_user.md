# 运营后端 · 门户用户域（portal_user）

> 代码位置：`rust-backends/ops-api/src/app/portal_user/`

## 这个域解决什么问题

运营人员维护**全局门户用户**（`portal_system_users`）及其租户绑定关系。使用场景：查看全局账号与绑定租户数、新建/编辑/停用/软删门户用户、重置密码、批量创建与 CSV 导入导出、为账号添加或解除租户绑定。

## 核心原理

- 权限码包括 `ops:portal-user:list/create/update/delete/reset-pwd/batch-create/import/export/bind/unbind`；
- 用户名全局唯一（`vk_username`），密码用 bcrypt 哈希落库；`GET /portal-users/binding-options` 返回可绑定的租户、角色、部门、岗位选项；
- **CSV 导入导出**：
  - `GET /portal-users/import-template` 返回带 BOM 的 UTF-8 CSV 模板（兼容 Excel 中文，示例含 `batch_user_01,Pass@12345,张三`）；
  - `parse_import_csv` 支持中文列别名并逐行解析，`POST /portal-users/import` 复用 `batch_create_items` 批量创建；
  - `GET /portal-users/export` 与 `POST /portal-users/export` 导出 CSV，表头为 `登录账号,姓名,手机号,邮箱,绑定租户数,状态,创建时间`，**刻意不包含密码列**；
- **租户绑定**：`POST /portal-users/{id}/bindings` 添加成员关系（写 `portal_system_user_tenants` + `portal_system_user_roles`），`PUT .../bindings/{membership_id}` 修改角色/部门/岗位/状态，`DELETE .../bindings/{membership_id}` 软删成员关系（不删全局账号）。

## 模块清单

| 文件 | 职责 |
|---|---|
| `routes.rs` | 11 条路由：用户 CRUD、批量创建、CSV 导入导出、密码重置、租户绑定增改删 |
| `handler.rs` | 1597 行：列表、详情、绑定选项、模板、导出、创建/批量创建、导入、绑定维护与 `batch_create_items` |
| `service.rs` | `IMPORT_TEMPLATE_CSV`、`EXPORT_HEADER`、`csv_resp`、`parse_import_csv`、`csv` 工具 |
| `repository.rs` | `user_out`（含绑定租户数）、导出 CSV 行组装 |
| `model.rs` / `dto.rs` / `tests.rs` | DTO 与 CSV 模板/解析/中文字段别名单测 |

## 数据库表设计

### `portal_system_users` — 全局门户用户表

`id`、`username`（`vk_username` 全局唯一）、`password_hash`（bcrypt）、`real_name`、`phone`、`email`、`last_login_at`、`created_at/updated_at/deleted_at/vk_id`。详见 [门户身份与权限域](/domains/portal/backend/identity)。

### `portal_system_user_tenants` 与 `portal_system_user_roles`

成员关系与租户内角色授权，由本域绑定接口与 [租户成员域](/domains/ops/backend/tenant_user) 共同维护；`vk_membership` 保证「租户+用户」在软删后仍可重建。

## 接口清单

| 方法与路径 | 说明 |
|---|---|
| `GET/POST /portal-users` | 分页列表（含绑定租户数）与创建 |
| `GET/PUT/DELETE /portal-users/{id}` | 详情、更新、软删 |
| `GET /portal-users/binding-options` | 可绑定租户/角色/部门/岗位 |
| `POST /portal-users/batch`、`POST /portal-users/import` | 批量创建与 CSV 导入 |
| `GET /portal-users/import-template`、`GET/POST /portal-users/export` | 下载模板与导出 CSV（全部/选中） |
| `POST /portal-users/{id}/reset-password` | 重置密码 |
| `POST /portal-users/{id}/bindings`、`PUT/DELETE /portal-users/{id}/bindings/{membership_id}` | 租户绑定增改删 |

## 与前端和其他域的协作

- 前端 `ops-system` 包的 `PortalUsersPage.tsx` 与 `PortalUserImportDialog.tsx` 提供列表、导入弹窗与绑定维护；
- 门户端 [身份与权限域](/domains/portal/backend/identity)、[认证与会话域](/domains/portal/backend/auth) 消费全局用户与成员关系。

## 常见坑与扩展指引

1. 导出的 CSV 绝不能包含密码或密码哈希；导入模板带 UTF-8 BOM 以兼容 Excel 打开中文。
2. 解绑是软删 `portal_system_user_tenants` 成员关系，全局账号仍保留；如需彻底删除账号另走 `/portal-users/{id}`。
3. 批量导入应复用 `batch_create_items` 的逐行校验与重复账号处理，避免绕过 `vk_username` 唯一约束。
