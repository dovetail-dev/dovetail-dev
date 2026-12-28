---
'@dovetail-dev/shared-logs': minor
---

First shared cross-target domain package: operation/access/error log views implemented once and mounted into both portal (`system:operation:list`, `system:access:list`) and ops (`ops:log:list`, `ops:access-log:list`, `ops:error-log:list`) hosts via manifest permission mapping; hosts adopt it by adding the dependency only
