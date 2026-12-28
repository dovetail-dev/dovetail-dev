import { LogsView } from './LogsView'
import { opsAccessLogs, opsErrorLogs, opsOperationLogs } from './configs'

export function OpsOperationLogs() {
  return <LogsView config={opsOperationLogs} />
}
export function OpsAccessLogs() {
  return <LogsView config={opsAccessLogs} />
}
export function OpsErrorLogs() {
  return <LogsView config={opsErrorLogs} />
}
