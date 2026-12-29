# 门户前端 · 文件管理包（portal-file）

> 代码位置：`dovetail-dev/packages/portal-file/`

## 这个包解决什么问题

门户端「文件管理」与「文件存储配置」两个页面，对应后端 [文件管理域](/domains/portal/backend/file)。员工在此上传、下载、筛选、批量删除文件；租户管理员在此配置本地磁盘或 S3 兼容对象存储并指定主配置。

## 模块清单

| 文件 | 职责 |
|---|---|
| `manifest.ts` | `views` 映射 `file:list:view → FileListPage`、`file:config:view → FileConfigPage`；`pages` 登记「文件列表/文件配置 · 文件管理」 |
| `views.tsx` / `index.ts` | 导出两个页面组件与类型定义 |
| `types.ts` | `FileItem`、`FilePage`、`FileQuery`、`FileUploadResult`、`FileS3Config`、`FileConfigItem`、`FileConfigPayload` 等契约类型 |
| `components/`、`utils/`、`api/` | 复用组件与工具：`Pager`（基于 `@dovetail-dev/ui` 的 `Pagination`）、`TotalHint`、`errorMessage`、`downloadBlob`、`readBase64`、`uploadFile`（base64 上传） |
| `pages/file-list/FileListPage.tsx` | 文件列表页：筛选、分页、拖拽/选择上传、下载、单删与批量删除 |
| `pages/file-config/FileConfigPage.tsx` | 存储配置页：本地/S3 表单、关键字与存储类型筛选、主配置切换、内置保护 |
| `styles/file.css` | `dt-file-` 前缀样式，视觉值用 `var(--dovetail-*)` |

## 权限控制（按钮级）

所有按钮均通过 `auth.hasPermission(...)` 控制渲染，权限码与后端菜单/权限点一致：

| 权限码 | 控制的动作 |
|---|---|
| `file:upload` | 打开上传弹窗、拖拽上传 |
| `file:download` | 行内下载按钮 |
| `file:delete` | 行内删除与批量删除按钮 |
| `file:config:view` | 加载配置下拉供筛选 |
| `file:config:create` / `update` / `delete` / `master` | 配置页新建、编辑、删除、设为主配置 |

此外 `FileListPage` 的 `canDeleteRow` 在前端做二次判断：**拥有 `file:delete` 且（`data_scope === 'tenant'` 租户管理员 或 文件 `uploader_id === 当前用户 sub`）** 才显示行删除，与后端 `can_delete` 保持一致。

## 关键交互流程

### 1. 上传

```text
选择或拖拽文件 → readBase64(FileReader.readAsDataURL，去掉 data:...;base64, 前缀)
  → api.post('api/v1/files/upload', { name, mime, data, directory })
  → 成功通知并刷新列表
```

单文件上限 20MB（后端 `MAX_FILE_SIZE`）；base64 会放大约 4/3，后端 Axum `DefaultBodyLimit` 为 32MB。上传时可选择业务目录，后端清洗目录与文件名并按时间生成相对路径。

### 2. 查询与下载

`GET api/v1/files` 传 `page`、`size`、`keyword`、`config_id`、`storage`、`suffix`、`date_from`、`date_to`、`include_deleted`，返回 `{items,total}`；筛选行提供「重置」。下载用 `api.getBlob('api/v1/files/{id}/download')` 获取鉴权流，再由 `downloadBlob` 通过临时 `<a download>` 触发浏览器保存。

### 3. 存储配置

`GET api/v1/file-configs` 返回配置列表，`configSummary` 摘要展示本地 `base_path` 或 S3 `endpoint/bucket`。新建/编辑表单按 `storage`（10 本地 / 20 S3）切换字段；编辑时 `secret_key` 留空（后端不回显密钥）；`POST /file-configs/{id}/master` 设主配置，`DELETE /file-configs/{id}` 软删（内置或有活跃文件的配置由后端拒绝）。

## 与后端的对应

| 前端调用 | 后端域与表 |
|---|---|
| `/files`、`/files/upload`、`/files/{id}/download`、`/files/{id}`、`/files/batch-delete` | [文件管理域](/domains/portal/backend/file) `portal_file_files` |
| `/file-configs`、`/file-configs/{id}`、`/file-configs/{id}/master` | `portal_file_configs` |
| `data_scope`、`auth.hasPermission` | [认证与会话域](/domains/portal/backend/auth)、[身份与权限域](/domains/portal/backend/identity) |

## 常见坑与扩展指引

1. 网络一律走 `useDovetail().api`（含 token 注入与 401 刷新重放）；错误文案用 `errorMessage(err)` 后 `notify(..., 'error')`，不要吞异常。
2. 批量按钮有权限即常驻并显示「已选 N」，选中状态由 `selectedKeys` / `selectedRows` 维护，操作后清空。
3. 前端权限判断只决定按钮显隐，后端仍会独立校验上传者/租户管理员身份与租户配额，不可省略后端校验。
