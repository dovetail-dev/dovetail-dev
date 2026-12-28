declare module 'virtual:dovetail-packages' {
  import type { TesseraPackage } from './contracts'

  export const packages: TesseraPackage[]
  export const declaredPermissions: string[]
}
