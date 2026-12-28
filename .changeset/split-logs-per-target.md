---
'@dovetail-dev/portal-logs': minor
'@dovetail-dev/ops-logs': minor
---

Portal and ops log domains split into fully separate packages per end (replacing the shared-logs package which is removed): portal-logs ships operation/access views for portal, ops-logs ships operation/access/error views for ops; each package owns its implementation copy so the two ends can evolve independently
