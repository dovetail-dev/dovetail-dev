# @dovetail-dev/portal-logs

## 3.0.0

### Patch Changes

- Updated dependencies [[`147c235`](https://github.com/dovetail-dev/dovetail-dev/commit/147c23563730beaa3ed0888aa3b38393ca1b618b)]:
  - @dovetail-dev/core@0.4.0

## 2.0.0

### Patch Changes

- Updated dependencies [[`d8b0f27`](https://github.com/dovetail-dev/dovetail-dev/commit/d8b0f2726b8051998af2c53073eab8dbc4ed45bd)]:
  - @dovetail-dev/ui@2.0.0
  - @dovetail-dev/core@0.3.0

## 1.1.0

### Minor Changes

- [`2ba227c`](https://github.com/dovetail-dev/dovetail-dev/commit/2ba227cd65150b75c55fe0ef59cc95db6a799cfb) - Portal and ops log domains split into fully separate packages per end (replacing the shared-logs package which is removed): portal-logs ships operation/access views for portal, ops-logs ships operation/access/error views for ops; each package owns its implementation copy so the two ends can evolve independently
