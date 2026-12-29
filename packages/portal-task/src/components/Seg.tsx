/** 轻量分段控件（原生实现，避免额外依赖） */
export function Seg<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T
  options: Array<{ label: string; value: T }>
  onChange: (value: T) => void
}) {
  return (
    <div className="dt-task-seg">
      {options.map((item) => (
        <button
          key={item.value}
          type="button"
          className={item.value === value ? 'on' : ''}
          onClick={() => onChange(item.value)}
        >
          {item.label}
        </button>
      ))}
    </div>
  )
}
