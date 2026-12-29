# @dovetail-dev/core

## 0.6.0

### Minor Changes

- [`1a8727b`](https://github.com/dovetail-dev/dovetail-dev/commit/1a8727b8fabb70d989b9ddfa8264155d6a33ce32) - 对齐旧版宿主与设计系统能力：新增非菜单子页挂载（mounts）与页面元信息（pages）契约，宿主壳按菜单权限解析子页路由与页签标题；设计系统补齐表单、对话框、面板等基础组件及日期、文件大小格式化工具，DataTable 支持行点击、行类名与树形逐行勾选；统一请求成功信封解包与登录用户字段归一化，抽屉改用 antd 新属性消除废弃警告。

- [`43262ab`](https://github.com/dovetail-dev/dovetail-dev/commit/43262abe0c3c0e1b1f303bd74de7ee71093d7c7b) - 页签条补齐旧版能力：页签可固定/取消固定（工作台页签始终固定且不可关闭）；右键菜单（刷新当前、关闭当前、关闭左侧、关闭右侧、关闭其他、关闭全部、固定/取消固定）；右侧「更多」操作下拉；左右滚动按钮按溢出状态显隐；刷新改为按页签独立版本号重挂载，不影响其他页签。页签条从 antd Tabs 切换为自研实现，视觉规范不变。

### Patch Changes

- Updated dependencies [[`1a8727b`](https://github.com/dovetail-dev/dovetail-dev/commit/1a8727b8fabb70d989b9ddfa8264155d6a33ce32)]:
  - @dovetail-dev/ui@2.2.0

## 0.5.1

### Patch Changes

- [`104677d`](https://github.com/dovetail-dev/dovetail-dev/commit/104677d5e61a456a6d800cae8f060c24af8da11b) - **ui**: 表体滚动条美化——8px 细条、圆角、贴边留白、悬停加深。

  **core**: 侧栏菜单与内容区滚动条美化——侧栏用半透明白细条（对齐旧版），内容区浅灰细条，Firefox 同步 `scrollbar-width/color`。

- Updated dependencies [[`104677d`](https://github.com/dovetail-dev/dovetail-dev/commit/104677d5e61a456a6d800cae8f060c24af8da11b)]:
  - @dovetail-dev/ui@2.1.1

## 0.5.0

### Minor Changes

- [`53fdffa`](https://github.com/dovetail-dev/dovetail-dev/commit/53fdffa434266b32a7c525035d30c36a658772a1) - **ui**: 一屏式布局体系对齐旧版——新增 `.dt-page` 白色面板容器（flex 纵向铺满）；`DataTable` 支持自动高度：工具栏/页脚固定，表体在面板内部滚动、表头吸顶；新增 `Pagination` 转出。

  **core**: 壳布局改为一屏式（`html/body/#root` 100%、Layout 100vh、内容区 flex 铺满、body 永不出现整页滚动）；页签栏对齐旧版标签式样式（40px 高、激活项主色下划线 + 浅底、关闭按钮常显、右侧刷新区分隔）；侧栏菜单圆角胶囊化（对齐设计稿「侧边栏圆润化」）。

  **portal-logs / ops-logs**: 日志视图迁移到 `.dt-page` 面板骨架，页脚换用 `Pagination`（右下角、含总数）。

### Patch Changes

- Updated dependencies [[`53fdffa`](https://github.com/dovetail-dev/dovetail-dev/commit/53fdffa434266b32a7c525035d30c36a658772a1)]:
  - @dovetail-dev/ui@2.1.0

## 0.4.0

### Minor Changes

- [`147c235`](https://github.com/dovetail-dev/dovetail-dev/commit/147c23563730beaa3ed0888aa3b38393ca1b618b) - Shell capability parity with the legacy Vue apps:

  - **Multi-tab bar**: antd Tabs editable-card bar above the content area — menu navigation accumulates tabs, close redirects to the adjacent tab, extra refresh button force-remounts the current page
  - **Tenant switching (portal)**: `AuthStrategy` gains optional `loadTenantOptions`/`switchTenant`; header tenant tag becomes a switch dropdown, switching re-issues tokens via `/auth/switch-tenant`, reloads profile, clears the query cache and navigates to the first menu path
  - **Profile drawer**: user dropdown gains a profile entry showing account detail from `/auth/me` (name/roles/dept/position/data scope/email/phone)
  - **Error pages**: boot/403/404/uninstalled-permission/empty views now use antd `Result`
  - auth store persists tenant options and survives login/init/switch/logout transitions

## 0.3.0

### Minor Changes

- [`d8b0f27`](https://github.com/dovetail-dev/dovetail-dev/commit/d8b0f2726b8051998af2c53073eab8dbc4ed45bd) - **ui**: migrate the component library to Ant Design 6. Radix primitives removed; all component APIs stay compatible but DOM structure and CSS class names now come from antd. New `DovetailProvider` supplies per-target antd theming (portal `#3a55c6`, ops `#1f5fbf`, dark sider) and the antd `App` context for `message`.

  **core**: app shell rebuilt on antd Layout — collapsible dark sider with grouped Menu, header with collapse toggle / tenant tag / user dropdown, split-screen login page aligned with the legacy Vue design (brand pane + form pane + demo account quick-fill). Default `notify` now bridges to antd message. Theme tokens aligned to legacy palette.

### Patch Changes

- Updated dependencies [[`d8b0f27`](https://github.com/dovetail-dev/dovetail-dev/commit/d8b0f2726b8051998af2c53073eab8dbc4ed45bd)]:
  - @dovetail-dev/ui@2.0.0

## 0.2.4

### Patch Changes

- [`c712e12`](https://github.com/dovetail-dev/dovetail-dev/commit/c712e12c34bcc1459a85311dd6628fac0f980cdf) - Fix conditional hook crash in AppShell: the login useCallback ran after the `if (!ready)` early return, so transitioning from boot to ready changed hook count and crashed the tree ("Rendered more hooks than during the previous render") right after login

## 0.2.3

### Patch Changes

- [`8d62819`](https://github.com/dovetail-dev/dovetail-dev/commit/8d62819373f572aa7e92db4474cdfd0ff35a8b66) - core: declare @vitejs/plugin-react as a real dependency so the dovetailPreset works outside the monorepo (was masked by workspace hoisting); create-app: stop writing an authToken line into project .npmrc (pnpm refuses to expand env-var credentials in project-level files) and document user-level `pnpm config set` instead

## 0.2.2

### Patch Changes

- [`fd85964`](https://github.com/dovetail-dev/dovetail-dev/commit/fd85964072e339b90f98e101002c339566f1a058) - docs site content complete: getting started, architecture, package catalog, package authoring guide, release flow

## 0.2.1

### Patch Changes

- [`fb21bda`](https://github.com/dovetail-dev/dovetail-dev/commit/fb21bda04f3aa508a9de1936a78befbd90ba7997) - ops host app (`apps/ops`) with ops-dashboard business package; core fixes: normalize `{items}` menu envelopes and resolve empty apiBase against window.location.origin so deep links keep working after SPA navigation

## 0.2.0

### Minor Changes

- [`30e1246`](https://github.com/dovetail-dev/dovetail-dev/commit/30e1246cafc4e3d7f890895293aae9cff719657e) - 首次发布：宿主底座（契约、双认证策略、ky 传输、包发现插件）、设计系统（tokens/基础组件/Radix 行为组件）、首个业务包（门户概览）。
