/** 轻量日期输入（原生实现，避免额外依赖） */
export function DateInput({
  value,
  onChange,
  width = 140,
  placeholder,
}: {
  value: string
  onChange: (value: string) => void
  width?: number | string
  placeholder?: string
}) {
  return (
    <input
      type="date"
      className="dt-task-date-input"
      style={{ width: typeof width === 'number' ? `${width}px` : width }}
      value={value || ''}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
    />
  )
}
