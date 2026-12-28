---
'@dovetail-dev/ui': minor
'@dovetail-dev/core': minor
'@dovetail-dev/portal-logs': patch
'@dovetail-dev/ops-logs': patch
---

**ui**: 一屏式布局体系对齐旧版——新增 `.dt-page` 白色面板容器（flex 纵向铺满）；`DataTable` 支持自动高度：工具栏/页脚固定，表体在面板内部滚动、表头吸顶；新增 `Pagination` 转出。

**core**: 壳布局改为一屏式（`html/body/#root` 100%、Layout 100vh、内容区 flex 铺满、body 永不出现整页滚动）；页签栏对齐旧版标签式样式（40px 高、激活项主色下划线 + 浅底、关闭按钮常显、右侧刷新区分隔）；侧栏菜单圆角胶囊化（对齐设计稿「侧边栏圆润化」）。

**portal-logs / ops-logs**: 日志视图迁移到 `.dt-page` 面板骨架，页脚换用 `Pagination`（右下角、含总数）。
