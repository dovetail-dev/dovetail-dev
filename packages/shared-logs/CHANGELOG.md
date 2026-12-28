# @dovetail-dev/shared-logs

## 1.1.0

### Minor Changes

- [`7f31607`](https://github.com/dovetail-dev/dovetail-dev/commit/7f31607133d7ace9d2f91dc853b3a3facf2f817e) - First shared cross-target domain package: operation/access/error log views implemented once and mounted into both portal (`system:operation:list`, `system:access:list`) and ops (`ops:log:list`, `ops:access-log:list`, `ops:error-log:list`) hosts via manifest permission mapping; hosts adopt it by adding the dependency only
