# @dovetail-dev/portal-logs

## 1.1.0

### Minor Changes

- [`2ba227c`](https://github.com/dovetail-dev/dovetail-dev/commit/2ba227cd65150b75c55fe0ef59cc95db6a799cfb) - Portal and ops log domains split into fully separate packages per end (replacing the shared-logs package which is removed): portal-logs ships operation/access views for portal, ops-logs ships operation/access/error views for ops; each package owns its implementation copy so the two ends can evolve independently
