# @dovetail-dev/ui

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
