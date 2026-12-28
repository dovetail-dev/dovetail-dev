---
'@dovetail-dev/ui': major
'@dovetail-dev/core': minor
---

**ui**: migrate the component library to Ant Design 6. Radix primitives removed; all component APIs stay compatible but DOM structure and CSS class names now come from antd. New `DovetailProvider` supplies per-target antd theming (portal `#3a55c6`, ops `#1f5fbf`, dark sider) and the antd `App` context for `message`.

**core**: app shell rebuilt on antd Layout — collapsible dark sider with grouped Menu, header with collapse toggle / tenant tag / user dropdown, split-screen login page aligned with the legacy Vue design (brand pane + form pane + demo account quick-fill). Default `notify` now bridges to antd message. Theme tokens aligned to legacy palette.
