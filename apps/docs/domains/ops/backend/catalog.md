# 运营后端 · 门户权限目录域（catalog）

> 代码位置：`rust-backends/ops-api/src/app/catalog/`

## 这个域解决什么问题

运营端配置功能模板时，需要知道**门户前端到底声明了哪些权限点**，才能避免给功能模板填入门户端不存在的权限码（否则租户开通后该菜单永远无法渲染）。`catalog` 域对外提供一份「门户权限目录快照」，供运营前端功能编辑页做权限点下拉与对账。

使用场景：

1. 运营打开功能字典页（`ops-system` 的 `FeaturesPage.tsx`），页面自动 `GET /portal-catalog` 拉取权限点列表，作为菜单模板节点的可选权限点；
2. 运营新增了门户权限点并重新构建前端后，点击「同步门户权限点目录」触发 `POST /portal-catalog/refresh`，刷新快照与版本号；
3. 保存功能模板时，`ops:feature:create/update` 校验模板结构（见 [功能字典域](/domains/ops/backend/feature)），确保模板引用的权限点合法。

## 核心原理

### 快照生成

`repository.rs` 的 `build_portal_catalog(s)` 是唯一的数据组装入口：

```text
SELECT permission_codes FROM common_tenant_features
WHERE deleted_at IS NULL AND status='active'
  → 逐行 parse_json_array 解析 JSON 数组
  → 收集字符串权限点并去重
  → 字典序排序
  → 生成 { permissions: { items, total }, version, synced_at, stale: false }
```

- 每条权限点项固定为 `{ "code": code, "group": "portal", "summary": code, "apis": [] }`；
- `version` 由 `catalog_version(&codes)` 生成：对排序后的权限码以逗号拼接，做 FNV-1a 64 位哈希，取低 48 位输出 12 位十六进制；排序保证同一集合无论来自哪一行、何顺序，都得到相同版本号；
- `synced_at` 为当前 UTC 时间（`%Y-%m-%dT%H:%M:%S%z`）；
- `stale` 固定 `false`，保留契约字段以兼容旧前端；
- 查询或解析失败时 `unwrap_or_default()` 降级为空目录，**绝不 panic**（注释明确：Rust 端无法调用 Python `/internal/catalog`，因此从本地功能表组装契约兼容快照）。

### 鉴权

| 接口 | 权限码 | 语义 |
|---|---|---|
| `GET /portal-catalog` | `ops:feature:list` | 读取快照（接受 `force: bool` 查询参数，当前实现忽略该参数，始终实时组装） |
| `POST /portal-catalog/refresh` | `ops:feature:update` | 手动触发刷新，返回同样的快照结构 |

## 模块清单

| 文件 | 职责 |
|---|---|
| `routes.rs` | 注册 `GET /portal-catalog` 与 `POST /portal-catalog/refresh` 两条路由 |
| `handler.rs` | `portal_catalog_view`、`portal_catalog_refresh`：权限校验并调用 `build_portal_catalog` |
| `repository.rs` | `build_portal_catalog`：从 `common_tenant_features` 聚合权限点并生成版本化快照 |
| `service.rs` | 复用 `feature` 域的 `parse_json_array`、`catalog_version` 等纯逻辑（本域无独立业务函数） |
| `model.rs` / `dto.rs` | 复用 `ForceQuery` 等通用查询结构 |
| `tests.rs` | 单元测试占位 |

## 数据库表设计

本域**不新建表**，只读 `common_tenant_features`：

| 字段 | 用途 |
|---|---|
| `status` | 仅取 `active` 功能的权限点，草稿与已下架功能不计入目录 |
| `permission_codes` | JSON 数组，由功能字典在保存时基于 `default_menu` 派生 |
| `deleted_at` | 过滤软删记录 |

完整表结构见 [功能字典域](/domains/ops/backend/feature)。目录中所有权限点均来自「已发布功能」，因此它反映的是**可售卖能力集合**，而非前端构建期扫描出的完整权限清单。

## 接口清单

业务响应统一为 `{"code":0,"message":"ok","data":...}`。

| 方法与路径 | 权限码 | 响应 `data` |
|---|---|---|
| `GET /portal-catalog?force=` | `ops:feature:list` | `{ permissions: { items: [{code,group,summary,apis}], total }, version, synced_at, stale }` |
| `POST /portal-catalog/refresh` | `ops:feature:update` | 同上 |

## 使用场景

- **功能模板编辑器**：从 `permissions.items` 取 `code` 构造权限点下拉/树选择，避免运营手打权限码拼错。
- **目录同步提示**：`version` 可用于前端缓存失效判断；运营点击刷新后重新拉取即可看到最新权限点集合。
- **契约对账**：在前端构建期，`dovetail-dev` 插件会扫描 `packages/*` 生成 `dist/dovetail-permissions-<target>.json`；将该清单与本目录的 `permissions.items` 对比即可发现「前端已声明但未打包进功能」或「功能引用了前端不存在的权限码」。

## 与前端和其他域的协作

- `packages/ops-system/src/pages/features/FeaturesPage.tsx` 加载 `api/v1/portal-catalog` 作为权限点数据来源，并在 `syncCatalog()` 中调用 `POST /portal-catalog/refresh`；
- [功能字典域](/domains/ops/backend/feature) 写入 `common_tenant_features.permission_codes`，本域负责聚合对外；
- 门户端 `internal` 域在租户 bootstrap 时把功能模板落地为菜单与角色权限；门户前端 `views` 映射的键正是这些权限码（见 [门户前端总览](/domains/portal/frontend/index)）。

## 常见坑与扩展指引

1. **目录来源的边界**：当前 Rust 实现不调用门户 `/internal/catalog`，所以 `apis` 恒为空、`summary` 等于 `code`、`group` 恒为 `portal`。若后续需要接口级对账信息，应在本域引入门户前端构建产物或内部目录接口，并保留降级为空目录的策略。
2. 只有 `active` 功能会进入目录；新建功能若停留在 `draft`，其权限点不会出现在下拉选项中，需先发布。
3. `force` 参数目前是兼容占位，没有缓存层；若未来引入缓存，需要让 `/refresh` 主动失效缓存并使 `stale` 字段反映真实状态。
4. `version` 只对权限码集合敏感，模板结构或权限点描述变化不会改变版本号。
