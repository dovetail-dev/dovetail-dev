/** 展示格式化工具（与旧版 utils/format 对齐）。 */

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

/** 时间展示：接口返回 UTC 时间（带 Z/偏移），统一转成浏览器本地时区。 */
export function formatDateTime(value?: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

/** 毫秒数展示：超过 1s 用 s，否则 ms。 */
export function formatDuration(value?: number | null): string {
  if (value === null || value === undefined) return '—'
  return value >= 1000 ? `${(value / 1000).toFixed(2)} s` : `${value} ms`
}

/** 文件字节数展示：按 1024 进制递进，保留 1 位小数。 */
export function formatSize(value?: number | null): string {
  if (value === null || value === undefined) return '—'
  if (value < 1024) return `${value} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let size = value / 1024
  let unit = 0
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024
    unit += 1
  }
  return `${size.toFixed(1)} ${units[unit]}`
}

/** 本地时间转接口使用的 YYYY-MM-DDTHH:mm:ss */
export function toApiDateTime(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}
