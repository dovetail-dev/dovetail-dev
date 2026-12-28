---
'@dovetail-dev/core': minor
---

Shell capability parity with the legacy Vue apps:

- **Multi-tab bar**: antd Tabs editable-card bar above the content area — menu navigation accumulates tabs, close redirects to the adjacent tab, extra refresh button force-remounts the current page
- **Tenant switching (portal)**: `AuthStrategy` gains optional `loadTenantOptions`/`switchTenant`; header tenant tag becomes a switch dropdown, switching re-issues tokens via `/auth/switch-tenant`, reloads profile, clears the query cache and navigates to the first menu path
- **Profile drawer**: user dropdown gains a profile entry showing account detail from `/auth/me` (name/roles/dept/position/data scope/email/phone)
- **Error pages**: boot/403/404/uninstalled-permission/empty views now use antd `Result`
- auth store persists tenant options and survives login/init/switch/logout transitions
