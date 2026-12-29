# 门户后端 · 文件管理域（file）

> 代码位置：`rust-backends/portal-api/src/app/file/`（含自实现 S3 SigV4 客户端 `s3.rs`）

## 这个域解决什么问题

文件域为租户提供统一的「上传—存储—下载—删除」能力，同时支持本地磁盘与 S3 兼容对象存储。使用场景：

- 租户管理员在「文件存储配置」里添加本地路径或 S3 存储桶，并把其中一个设为主配置；
- 员工在「文件管理」页上传/下载文件，按目录、类型、上传时间筛选；
- 任务详情上传附件时复用本域（`portal_task_attachments.file_id` 指向 `portal_file_files.id`），报告导出也可落库；
- 租户通过 `max_storage_mb` 配额控制本地磁盘占用，而自建 S3 存储不受此配额限制。

## 核心原理

### 1. 存储配置（storage 10 / 20）

`portal_file_configs.config` 是 JSON 配置串：`storage = 10` 为本地磁盘（`base_path`、`domain`），`storage = 20` 为 S3 对象存储（`endpoint`、`bucket`、`region`、`access_key`、`secret_key`、`path_style` 等）。

- 每个租户只能有一条 `is_master = 1` 主配置；`POST /file-configs/{id}/master` 先把同租户其余配置的主标记清零再置位；
- `built_in = 1` 的内置配置不可删除；`has_active_files` 检查配置下仍有未软删文件时也不允许删除；
- S3 的 `secret_key` 用由 `SECRET_KEY` 派生的 Fernet 密钥**加密后落库**（`file_fernet_key`），读取时解密；`validate_s3_config` 要求 endpoint 以 http(s) 开头且必填四项参数。

### 2. 上传链路与大小/配额约束

```text
POST /files/upload（base64 JSON）
  ├─ DefaultBodyLimit = 32MB（base64 放大约 4/3，覆盖 20MB 单文件）
  ├─ decode_base64 → 单文件 > 20MB 拒绝（MAX_FILE_SIZE）
  ├─ sanitize_directory + sanitize_name + build_path（目录/文件名清洗、按时间生成相对路径）
  ├─ 取主配置：
  │   ├─ LOCAL：检查租户 max_storage_mb 配额（local_used_bytes + incoming > 配额则拒绝），写入本地 base_path
  │   └─ S3：不校验本地配额，s3::put_object 上传（对象键加租户前缀 s3_key）
  └─ 写 portal_file_files 元数据，url 指向鉴权下载接口 /api/v1/files/{id}/download
```

注意：**配额只约束 LOCAL 存储**，租户自带 S3 不受 `max_storage_mb` 限制；本地路径解析经 `resolve_local_path` 做目录穿越防护。

### 3. 自实现 S3 SigV4（`s3.rs`）

不引入 AWS SDK，直接用 `ring` 的 HMAC-SHA256 实现 AWS Signature Version 4：规范化 URI、规范请求头（含 `host`）、规范化查询串、派生签名密钥 `signing_key(secret, date, region, "s3")`，生成 `Authorization` 头与 `x-amz-date`；支持 path-style 与 virtual-hosted 两种 URL 形式（`encoded_path` / `object_url` / `host_header`），封装 `put_object`、`get_object`、`delete_object`。

### 4. 下载与删除权限

- `/files/{file_id}/download` 必须带有效 JWT，按 `tenant_id` 校验文件归属，再从对应配置读取字节流；`safe_download_name` 清洗响应文件名；
- 删除走软删（`deleted_at`），且 `can_delete` 仅允许**上传者本人或租户管理员**；批量删除逐个校验；
- 所有查询与写操作先经 `guard` 校验权限码（`file:list:view`、`file:config:view/create/update/delete/master`）。

## 模块清单

| 文件 | 职责 |
|---|---|
| `mod.rs` | 域声明与导出 |
| `routes.rs` | 9 条路由（静态路径在前），统一 `DefaultBodyLimit::max(32MB)` |
| `model.rs` | `ConfigRow` / `FileRow` 数据库行与 `ConfigJson` 解析结构 |
| `dto.rs` | 上传、配置创建/更新、列表查询 DTO |
| `service.rs` | 常量与纯逻辑：`validate_config`、`validate_s3_config`、配额判断 `storage_quota_exceeded`、路径安全 `sanitize_directory`/`resolve_local_path`、`build_path`、`decode_base64`、`file_out`/`config_out` |
| `s3.rs` | S3 配置构建、URL 与 SigV4 签名、put/get/delete 与单测 |
| `repository.rs` | SQLx 查询：配置与文件 CRUD、主配置切换、`tenant_storage_limit_mb`、`local_used_bytes`（按 LOCAL 配置统计已用字节） |
| `handler.rs` | `store_bytes`/`read_bytes`/`remove_bytes` 抽象、上传/下载/删除/批量删除、配置管理与供任务域复用的 `read_file_bytes_for_task`、`file_meta_for_task` |
| `tests.rs` | 配置校验、路径清洗、base64 解码、SigV4 签名单测 |

## 数据库表设计

### `portal_file_configs` — 文件存储配置表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `tenant_id` | varchar(36) PK | 配置 UUID、所属租户 |
| `name` / `code` | varchar(63) | 配置名称、租户内唯一编码（`vk_code`） |
| `storage` | smallint | `10` 本地磁盘、`20` S3 对象存储，默认 `10` |
| `config` | text | 存储器配置 JSON（S3 密钥为 Fernet 密文） |
| `is_master` / `built_in` | tinyint(1) | 是否主配置（同租户仅一条）、是否内置不可删 |
| `remark` | varchar(255) NULL | 备注 |
| `created_at` / `updated_at` / `deleted_at` / `vk_id` / `vk_code` | — | 时间戳、软删与虚拟唯一键 |

索引：`uq_file_config_vk_code(vk_code) UNIQUE`、`ix_portal_file_configs_tenant_id`。设计要点：虚拟唯一键 `vk_code = tenant_id + code`（软删置 NULL），支持软删后重建同名编码。

### `portal_file_files` — 统一文件元数据表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `tenant_id` / `config_id` | varchar(36) | 文件 UUID、租户、上传时使用的配置 ID |
| `name` / `path` / `url` | varchar | 原始文件名、相对存储路径、鉴权下载接口地址 |
| `type` / `suffix` / `size` | varchar / int | MIME、小写扩展名、字节数 |
| `directory` | varchar(128) | 上传时指定的业务目录 |
| `uploader_id` | varchar(36) | 上传人（全局用户 ID） |
| `created_at` / `updated_at` / `deleted_at` / `vk_id` | — | 时间戳、软删与虚拟唯一键 |

索引：`ix_file_tenant_created(tenant_id,created_at)`、`ix_file_config(config_id,deleted_at)`、`ix_portal_file_files_{config_id,tenant_id,uploader_id}`。设计要点：元数据与存储解耦，切换配置不影响历史文件的 `config_id` 定位。

## 接口清单

| 方法与路径 | 权限码 / 说明 |
|---|---|
| `GET /files` | `file:list:view`；按目录/类型/时间分页 |
| `POST /files/upload` | base64 JSON 上传，≤20MB，自动选主配置 |
| `GET /files/{file_id}/download` | 鉴权下载（租户隔离） |
| `DELETE /files/{file_id}`、`POST /files/batch-delete` | 上传者或租户管理员可软删 |
| `GET/POST /file-configs` | `file:config:view` / `file:config:create` |
| `PUT/DELETE /file-configs/{id}` | `file:config:update` / `file:config:delete` |
| `POST /file-configs/{id}/master` | `file:config:master`；设为主配置 |

## 与前端和其他域的协作

- 前端 `portal-file` 包提供 `FileListPage.tsx` 与 `FileConfigPage.tsx`；任务域通过 `read_file_bytes_for_task` / `file_meta_for_task` 复用统一文件读取。
- 租户配额 `max_storage_mb` 来自 `common_tenant_tenants`，由运营端套餐/租户管理维护。

## 常见坑与扩展指引

1. 上传是 base64 JSON，**网关与 Axum body limit 必须 ≥ 32MB**，否则 20MB 文件在解码前就被拒。
2. 本地配额只统计 `storage = 10` 的文件，S3 文件不计入；新增存储类型时要明确是否纳入配额。
3. S3 密钥绝不能明文落库，必须走 `validate_s3_config` + Fernet 加密；对象键统一加租户前缀防止跨租户覆盖。
4. 删除配置前必须检查 `built_in` 与 `has_active_files`；所有本地路径必须经过 `resolve_local_path` 防穿越。
