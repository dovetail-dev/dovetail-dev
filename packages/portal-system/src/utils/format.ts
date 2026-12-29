import type { BatchSkipped } from '../types'

export function errorMessage(err: unknown): string {
  return err instanceof Error && err.message ? err.message : '请求失败，请稍后重试'
}

export function summarize(
  items: Array<{ name?: string | null; username?: string | null }>,
  length = 3,
): string {
  const labels = items.slice(0, length).map((item) => item.name || item.username || '')
  return `${labels.join('、')}${items.length > length ? ' 等' : ''}`
}

export function skippedText(skipped: BatchSkipped[]): string {
  const labels = [...new Set(skipped.map((item) => item.name || item.username || ''))].slice(0, 3)
  return `${labels.join('、')}${skipped.length > 3 ? ' 等' : ''}`
}
