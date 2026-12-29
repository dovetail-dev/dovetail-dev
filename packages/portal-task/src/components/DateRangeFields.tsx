import { DateInput } from './DateInput'

export function DateRangeFields({
  value,
  onChange,
  width = 140,
}: {
  value: [string, string] | null
  onChange: (value: [string, string] | null) => void
  width?: number
}) {
  const start = value?.[0] ?? ''
  const end = value?.[1] ?? ''
  const update = (nextStart: string, nextEnd: string) => {
    onChange(nextStart || nextEnd ? [nextStart, nextEnd] : null)
  }
  return (
    <span className="dt-task-date-range">
      <DateInput value={start} width={width} onChange={(v) => update(v, end)} />
      <span className="dt-task-muted">至</span>
      <DateInput value={end} width={width} onChange={(v) => update(start, v)} />
    </span>
  )
}
