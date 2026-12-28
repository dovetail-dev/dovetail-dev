declare module 'virtual:dovetail-packages' {
  import type { TesseraPackage } from '@dovetail-dev/core'
  export const packages: TesseraPackage[]
  export const declaredPermissions: string[]
}
