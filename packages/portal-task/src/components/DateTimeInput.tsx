/** 精确到秒的本地日期时间输入，对外值格式与旧版一致：YYYY-MM-DD HH:mm:ss */
export function DateTimeInput({
  value,
  onChange,
  width = 190,
}: {
  value: string
  onChange: (value: string) => void
  width?: number | string
}) {
  const native = value ? value.slice(0, 19).replace(' ', 'T') : ''
  return (
    <input
      type="datetime-local"
      step={1}
      className="dt-task-date-input"
      style={{ width: typeof width === 'number' ? `${width}px` : width }}
      value={native}
      onChange={(e) => {
        const raw = e.target.value
        if (!raw) {
          onChange('')
          return
        }
        const [datePart, timePart = '00:00'] = raw.split('T')
        const time = timePart.length === 5 ? `${timePart}:00` : timePart.slice(0, 8)
        onChange(`${datePart} ${time}`)
      }}
    />
  )
}
