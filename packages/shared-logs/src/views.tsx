import { LogsView } from './LogsView'
import {
  opsAccessLogs,
  opsErrorLogs,
  opsOperationLogs,
  portalAccessLogs,
  portalOperationLogs,
} from './configs'

/** 各端具体页面：薄封装，由 manifest 按权限码挂载到对应宿主。 */
export function PortalOperationLogs() {
  return <LogsView config={portalOperationLogs} />
}
export function PortalAccessLogs() {
  return <LogsView config={portalAccessLogs} />
}
export function OpsOperationLogs() {
  return <LogsView config={opsOperationLogs} />
}
export function OpsAccessLogs() {
  return <LogsView config={opsAccessLogs} />
}
export function OpsErrorLogs() {
  return <LogsView config={opsErrorLogs} />
}
