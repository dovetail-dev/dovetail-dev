declare module 'virtual:dovetail-packages' {
  import type { DovetailPackage } from './contracts'

  export const packages: DovetailPackage[]
  export const declaredPermissions: string[]
}
