export function errorMessage(err: unknown): string {
  return err instanceof Error && err.message ? err.message : '请求失败，请稍后重试'
}

/** 勾选行名称预览（前 n 个 + 等） */
export function previewLabels(
  items: Array<{ name?: string | null; username?: string | null; code?: string | null }>,
  length = 3,
): string {
  const labels = items.slice(0, length).map((item) => item.name || item.username || item.code || '')
  return `${labels.join('、')}${items.length > length ? ' 等' : ''}`
}

/** 跳过项摘要（去重，前 n 个 + 等） */
export function skippedText(
  skipped: Array<{ name?: string | null; username?: string | null; code?: string | null }>,
  length = 3,
): string {
  const labels = [...new Set(skipped.map((item) => item.name || item.username || item.code || ''))].slice(
    0,
    length,
  )
  return `${labels.join('、')}${skipped.length > length ? ' 等' : ''}`
}
