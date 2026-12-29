# @dovetail-dev/ui

## 2.2.0

### Minor Changes

- [`1a8727b`](https://github.com/dovetail-dev/dovetail-dev/commit/1a8727b8fabb70d989b9ddfa8264155d6a33ce32) - 对齐旧版宿主与设计系统能力：新增非菜单子页挂载（mounts）与页面元信息（pages）契约，宿主壳按菜单权限解析子页路由与页签标题；设计系统补齐表单、对话框、面板等基础组件及日期、文件大小格式化工具，DataTable 支持行点击、行类名与树形逐行勾选；统一请求成功信封解包与登录用户字段归一化，抽屉改用 antd 新属性消除废弃警告。

## 2.1.1

### Patch Changes

- [`104677d`](https://github.com/dovetail-dev/dovetail-dev/commit/104677d5e61a456a6d800cae8f060c24af8da11b) - **ui**: 表体滚动条美化——8px 细条、圆角、贴边留白、悬停加深。

  **core**: 侧栏菜单与内容区滚动条美化——侧栏用半透明白细条（对齐旧版），内容区浅灰细条，Firefox 同步 `scrollbar-width/color`。

## 2.1.0

### Minor Changes

- [`53fdffa`](https://github.com/dovetail-dev/dovetail-dev/commit/53fdffa434266b32a7c525035d30c36a658772a1) - **ui**: 一屏式布局体系对齐旧版——新增 `.dt-page` 白色面板容器（flex 纵向铺满）；`DataTable` 支持自动高度：工具栏/页脚固定，表体在面板内部滚动、表头吸顶；新增 `Pagination` 转出。

  **core**: 壳布局改为一屏式（`html/body/#root` 100%、Layout 100vh、内容区 flex 铺满、body 永不出现整页滚动）；页签栏对齐旧版标签式样式（40px 高、激活项主色下划线 + 浅底、关闭按钮常显、右侧刷新区分隔）；侧栏菜单圆角胶囊化（对齐设计稿「侧边栏圆润化」）。

  **portal-logs / ops-logs**: 日志视图迁移到 `.dt-page` 面板骨架，页脚换用 `Pagination`（右下角、含总数）。

## 2.0.0

### Major Changes

- [`d8b0f27`](https://github.com/dovetail-dev/dovetail-dev/commit/d8b0f2726b8051998af2c53073eab8dbc4ed45bd) - **ui**: migrate the component library to Ant Design 6. Radix primitives removed; all component APIs stay compatible but DOM structure and CSS class names now come from antd. New `DovetailProvider` supplies per-target antd theming (portal `#3a55c6`, ops `#1f5fbf`, dark sider) and the antd `App` context for `message`.

  **core**: app shell rebuilt on antd Layout — collapsible dark sider with grouped Menu, header with collapse toggle / tenant tag / user dropdown, split-screen login page aligned with the legacy Vue design (brand pane + form pane + demo account quick-fill). Default `notify` now bridges to antd message. Theme tokens aligned to legacy palette.

## 1.0.0

### Minor Changes

- [`30e1246`](https://github.com/dovetail-dev/dovetail-dev/commit/30e1246cafc4e3d7f890895293aae9cff719657e) - 首次发布：宿主底座（契约、双认证策略、ky 传输、包发现插件）、设计系统（tokens/基础组件/Radix 行为组件）、首个业务包（门户概览）。

### Patch Changes

- Updated dependencies [[`30e1246`](https://github.com/dovetail-dev/dovetail-dev/commit/30e1246cafc4e3d7f890895293aae9cff719657e)]:
  - @dovetail-dev/core@0.2.0
