# @dovetail-dev/portal-logs

## 4.1.0

### Minor Changes

- [`5e09690`](https://github.com/dovetail-dev/dovetail-dev/commit/5e0969056169821d8cc194ac0c44ef181af2cc47) - 门户审计日志页对齐旧版：操作日志、访问日志与错误日志支持筛选查询、分页、详情抽屉与请求/错误信息查看，并补充页面元信息声明。

### Patch Changes

- Updated dependencies [[`1a8727b`](https://github.com/dovetail-dev/dovetail-dev/commit/1a8727b8fabb70d989b9ddfa8264155d6a33ce32), [`43262ab`](https://github.com/dovetail-dev/dovetail-dev/commit/43262abe0c3c0e1b1f303bd74de7ee71093d7c7b)]:
  - @dovetail-dev/core@0.6.0
  - @dovetail-dev/ui@2.2.0

## 4.0.0

### Patch Changes

- [`53fdffa`](https://github.com/dovetail-dev/dovetail-dev/commit/53fdffa434266b32a7c525035d30c36a658772a1) - **ui**: 一屏式布局体系对齐旧版——新增 `.dt-page` 白色面板容器（flex 纵向铺满）；`DataTable` 支持自动高度：工具栏/页脚固定，表体在面板内部滚动、表头吸顶；新增 `Pagination` 转出。

  **core**: 壳布局改为一屏式（`html/body/#root` 100%、Layout 100vh、内容区 flex 铺满、body 永不出现整页滚动）；页签栏对齐旧版标签式样式（40px 高、激活项主色下划线 + 浅底、关闭按钮常显、右侧刷新区分隔）；侧栏菜单圆角胶囊化（对齐设计稿「侧边栏圆润化」）。

  **portal-logs / ops-logs**: 日志视图迁移到 `.dt-page` 面板骨架，页脚换用 `Pagination`（右下角、含总数）。

- Updated dependencies [[`53fdffa`](https://github.com/dovetail-dev/dovetail-dev/commit/53fdffa434266b32a7c525035d30c36a658772a1)]:
  - @dovetail-dev/ui@2.1.0
  - @dovetail-dev/core@0.5.0

## 3.0.0

### Patch Changes

- Updated dependencies [[`147c235`](https://github.com/dovetail-dev/dovetail-dev/commit/147c23563730beaa3ed0888aa3b38393ca1b618b)]:
  - @dovetail-dev/core@0.4.0

## 2.0.0

### Patch Changes

- Updated dependencies [[`d8b0f27`](https://github.com/dovetail-dev/dovetail-dev/commit/d8b0f2726b8051998af2c53073eab8dbc4ed45bd)]:
  - @dovetail-dev/ui@2.0.0
  - @dovetail-dev/core@0.3.0

## 1.1.0

### Minor Changes

- [`2ba227c`](https://github.com/dovetail-dev/dovetail-dev/commit/2ba227cd65150b75c55fe0ef59cc95db6a799cfb) - Portal and ops log domains split into fully separate packages per end (replacing the shared-logs package which is removed): portal-logs ships operation/access views for portal, ops-logs ships operation/access/error views for ops; each package owns its implementation copy so the two ends can evolve independently
