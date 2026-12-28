---
'@dovetail-dev/core': patch
---

Fix conditional hook crash in AppShell: the login useCallback ran after the `if (!ready)` early return, so transitioning from boot to ready changed hook count and crashed the tree ("Rendered more hooks than during the previous render") right after login
