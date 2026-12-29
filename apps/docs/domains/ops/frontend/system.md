# 运营前端 · 平台管理域包（ops-system）

> 代码位置：`dovetail-dev/packages/ops-system/`

## 这个包解决什么问题

运营端平台管理的主业务包，承载 11 个菜单页面与 2 个专用对话框/编辑器：租户开通与订阅变更、套餐与功能字典、租户部门/岗位/成员、门户全局用户与绑定关系、运营账号/角色/菜单、OAuth 客户端。它把后端 `ops-api` 的 14 个业务域编排成可操作的表格、树、抽屉与弹窗界面。

所有页面遵循统一约定：
- 网络请求一律使用 `useDovetail().api`（自动注入 `Authorization`、解包 `{"code":0,...}` 信封、处理 401 刷新重放）；
- 按钮级权限一律 `auth.hasPermission('<权限码>')` 控制渲染，批量按钮有权限即常驻并展示「已选 N」；
- 筛选行均提供「重置」，错误文案统一走 `errorMessage(err)` + `notify(..., 'error')`；
- 跨租户页面通过 `api.get` 第三个参数传递 `tenant_id`（如 `{ tenant_id: tenantId }`），或由 `TenantSelect` 选择；
- 样式集中在 `system.css`，仅引用 `var(--dovetail-*)` token。

## 模块清单

### 装配与公共模块

| 文件 | 职责 |
|---|---|
| `manifest.ts` | `targets: ['ops']`；声明 11 个菜单权限码，`views` 把权限码映射到 11 个页面组件，`pages` 以「平台管理」「运营权限」两组登记菜单权限点下拉选项 |
| `views.tsx` / `index.ts` | 集中导出 11 个页面组件 |
| `components/`、`hooks/`、`utils/` | 公共组件与工具：`Pager`、`TotalHint`、`SearchTail`、`errorMessage`、`previewLabels`、`skippedText`、`STATUS_OPTIONS`、`USER_STATUS_OPTIONS`；树工具 `toTreeNodes`、`filterTree`、`countTree`、`excludeSubtree`；租户 `useTenants` / `TenantSelect`；部门树 `DeptTree`；`downloadBlob`、`collectDeptIds`、`useRowSelection` |
| `types.ts` | 全包 TypeScript 类型：分页、批量结果、租户、套餐/功能/订阅、租户用户与组织、运营用户/角色/菜单、门户用户与绑定、OAuth 客户端 |
| `styles/system.css` | 页面样式与 `dt-ops-*` 前缀 |

### 11 个页面组件

| 文件 | 权限码 | 主要后端接口与功能 |
|---|---|---|
| `pages/tenants/TenantsPage.tsx` | `ops:tenant:list` | `/tenants` 列表/创建/编辑、`/tenants/{id}/status` 启停、`/tenants/batch-status`、`/tenants/batch-delete`、`/tenants/{id}/subscription` 套餐变更、`/tenants/{id}/subscriptions` 订阅历史；按钮权限 `ops:tenant:create/toggle/plan/delete` |
| `pages/plans/PlansPage.tsx` | `ops:plan:list` | `/plans` CRUD、`/plans/{id}/status`、`/plans/batch-status`、`/plans/batch-delete`、`/features/options` 功能勾选；配额字段与 `log_retention_days`；按钮权限 `ops:plan:create/update/toggle/delete` |
| `pages/features/FeaturesPage.tsx` | `ops:feature:list` | `/features` CRUD、`/features/{id}/status`、`/features/batch-status`、`/features/batch-delete`、`/portal-catalog` 与 `/portal-catalog/refresh` 权限点目录；集成 `FeatureMenuEditor` |
| `pages/tenant-depts/TenantDeptsPage.tsx` | `ops:tenant-dept:list` | `/tenant-departments` 树形 CRUD 与批量操作（Query `tenant_id`）；`excludeSubtree` 防止父级选到自己或子节点 |
| `pages/tenant-positions/TenantPositionsPage.tsx` | `ops:tenant-position:list` | `/tenant-positions` CRUD 与批量操作（Query `tenant_id`），可按部门筛选 |
| `pages/tenant-users/TenantUsersPage.tsx` | `ops:tenant-user:list` | `/tenant-users` 成员 CRUD/启停/批量操作、`/tenant-users/dept-tree` 左侧部门树、`/tenant-users/position-options` 岗位下拉、`collectDeptIds` 按部门子树联动筛选 |
| `pages/portal-users/PortalUsersPage.tsx` | `ops:portal-user:list` | `/portal-users` 全局用户 CRUD、重置密码、批量删除、CSV 导入导出、`/portal-users/{id}` 详情与 `/portal-users/binding-options` 绑定选项；按钮权限 `create/update/delete/reset-pwd/import/export/bind/unbind` |
| `pages/ops-users/OpsUsersPage.tsx` | `ops:user:list` | `/users` 运营账号 CRUD、重置密码、启停、批量操作；按钮权限 `ops:user:create/update/delete/reset-pwd/toggle` |
| `pages/ops-roles/OpsRolesPage.tsx` | `ops:role:list` | `/roles` 角色 CRUD、`/roles/{id}` 详情（含 `menu_ids`）、启停、批量操作；内置角色不可删由后端返回 `skipped` |
| `pages/ops-menus/OpsMenusPage.tsx` | `ops:menu:list` | `/menus` 扁平列表前端 `buildTree` 组树、CRUD/启停/删除、`/menus/permissions` 按钮权限点清单；页面权限下拉直接来自 `useDovetail().pages` |
| `pages/ops-oauth-clients/OpsOAuthClientsPage.tsx` | `ops:oauth-client:list` | `/oauth-clients` 按租户列表/创建/更新/软删/启停、`/oauth-clients/defaults` 全局 TTL 预填；按钮权限 `ops:oauth-client:create/update/delete/toggle` |

### 专用编辑器与对话框

| 文件 | 职责 |
|---|---|
| `pages/features/FeatureMenuEditor.tsx` | 功能默认菜单模板可视化编辑器：支持 `directory/menu/button/link` 四种节点、增删子节点、`move` 上下排序并重算 `sort`、`fullRoute` 按父路径拼接路由、`stripEmptyTemplate` 清理空字段、`collectPermissions` 从全树汇总权限点、`validateMenuTemplate` 前端校验（最多 5 层、key 唯一、页面必填 path/permission、外链必填 URL）；权限点下拉来源于门户目录，模板中已填但未在目录声明的历史权限点会标注「代码清单中未声明，建议核对」 |
| `pages/portal-users/PortalUserImportDialog.tsx` | CSV 批量导入弹窗：仅接受 `.csv` 且 ≤2MB，读取文本并去除 BOM（`\uFEFF`），`POST /portal-users/import` 提交 `{content}`；展示 `total/created/skipped/failed` 与 `duplicates`/`failures` 明细表；「下载模板」调 `getBlob('api/v1/portal-users/import-template')` 并用 `downloadBlob` 触发浏览器下载 |

## 实现原理与关键流程

### 1. 菜单驱动路由与权限点下拉

`manifest.ts` 的 `views` 键是权限码（不是路由路径），路由由 `/auth/menus` 下发。`pages` 列出所有菜单权限点及分组，供 `OpsMenusPage` 在选择「页面」类型节点时做权限点下拉；「按钮」类型节点则使用 `GET /menus/permissions` 返回的接口权限点清单。两处都把当前表单中已填但清单里没有的权限点临时插入到选项首位并标注「未登记」，避免编辑历史数据时选项丢失。

### 2. 租户上下文的两种传递方式

- 跨租户资源（租户部门、岗位、成员、OAuth 客户端）顶部放 `TenantSelect`，数据来自 `useTenants()`（一次 `GET /tenants?page_no=1&page_size=200`，默认选中第一个 `status === 'active'` 的租户），所有读写通过 `api.get/post/put/delete` 第三参传 `{ tenant_id }`；
- 租户本体、套餐、功能、门户用户为平台级资源，不带 `tenant_id`。

### 3. 功能 → 套餐 → 租户的闭环

```text
FeaturesPage + FeatureMenuEditor
  └─ default_menu 模板 → 派生 permission_codes → 发布 active
       └─ /portal-catalog 汇总权限点供模板下拉对账
            └─ PlansPage 勾选 active 功能 → 套餐
                 └─ TenantsPage 变更套餐 (/subscription)
                      └─ 后端自动对账租户菜单与角色权限
```

### 4. 部门树与成员联动

`utils/tree.ts` 提供两套树工具：
- `toTreeNodes` / `filterTree` / `countTree` / `excludeSubtree` 用于下拉树与部门父级选择；
- `DeptTree` 组件请求 `/tenant-users/dept-tree`，支持关键字过滤、单个节点展开/收起、全部展开/收起、点击选中及「全部」清空；`TenantUsersPage` 用它 + `collectDeptIds` 实现按部门子树筛选成员，岗位下拉随部门变化刷新。

### 5. 批量操作与跳过项呈现

批量删除/启停响应由后端返回 `{deleted/updated, skipped}`，前端用 `skippedText` 去重并截取前 3 个名称提示「已跳过 X、Y 等」，同时弹窗或通知给出原因（如「被套餐引用」「内置角色不可删」）。`useRowSelection` 统一管理 `selectedKeys` / `selectedRows` / `clear`，选表或重载后清空。

### 6. 门户用户导入与导出

- 导入：CSV 表头需含「登录账号、初始密码、姓名」，手机号/邮箱可选，单次最多 500 条；新建用户默认不绑定租户，需在「绑定关系」中添加租户后才能登录；已存在账号跳过不覆盖；
- 导出：选中行时调 `api.postBlob('api/v1/portal-users/export', { ids })`，未选中时调 `api.getBlob('api/v1/portal-users/export', { keyword })` 导出当前筛选结果，均通过 `downloadBlob` 下载；导出不含密码。

## 与后端的对应

| 前端页面 | 对应后端域文档 |
|---|---|
| `TenantsPage` | [租户管理](/domains/ops/backend/tenant) |
| `PlansPage` | [套餐管理](/domains/ops/backend/plan) |
| `FeaturesPage` / `FeatureMenuEditor` | [功能字典](/domains/ops/backend/feature)、[门户权限目录](/domains/ops/backend/catalog) |
| `TenantDeptsPage` / `TenantPositionsPage` / `TenantUsersPage` | [租户部门](/domains/ops/backend/tenant_department)、[租户岗位](/domains/ops/backend/tenant_position)、[租户成员](/domains/ops/backend/tenant_user) |
| `PortalUsersPage` / `PortalUserImportDialog` | [门户用户](/domains/ops/backend/portal_user) |
| `OpsUsersPage` / `OpsRolesPage` / `OpsMenusPage` | [运营用户](/domains/ops/backend/user)、[运营角色](/domains/ops/backend/role)、[运营菜单](/domains/ops/backend/menu) |
| `OpsOAuthClientsPage` | [OAuth 客户端](/domains/ops/backend/oauth_client) |

## 常见坑与扩展指引

1. **查询参数与请求体大小写**：`tenant_id`、`page_no`、`page_size` 等查询参数是 snake_case，而 OAuth 客户端请求体是 camelCase；两者不要混用。
2. **新增菜单页面要四处同步**：写 `views/<Name>Page.tsx` → `views.tsx` 导出 → `manifest.ts` 的 `permissions`/`views`/`pages` 登记 → 后端 `ops_system_menus` 注册权限点与菜单路径；否则页面会出现「页面未安装」或 403。
3. `FeatureMenuEditor` 的前端校验与后端 `validate_menu_template` 存在细微差异（前端额外校验 `key` 唯一性、最大 5 层与外链 URL），保存仍以后端校验为准；出现「功能模板与门户目录不一致」时，先点「同步门户权限点目录」再检查是否使用了 `ops:` 权限点。
4. 部门编辑用 `excludeSubtree` 排除自身子树；角色/菜单编辑用 `parentCandidates` 排除自身与后代并排除按钮节点，避免形成环。
5. 删除内置角色、被套餐引用的功能、被成员引用的部门等操作会返回 `skipped` 而非直接报错，前端须展示跳过原因，不能只提示「删除成功」。
6. `useTenants()` 一次只取 200 个租户；租户规模超过 200 时需要改为服务端分页或搜索式选择。
