import { LogsView } from './LogsView'
import { portalAccessLogs, portalOperationLogs } from './configs'

export function PortalOperationLogs() {
  return <LogsView config={portalOperationLogs} />
}
export function PortalAccessLogs() {
  return <LogsView config={portalAccessLogs} />
}
