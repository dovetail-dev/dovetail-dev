import type { ApiClient } from '@dovetail-dev/core'

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export async function downloadBlobById(
  api: ApiClient,
  path: string,
  fileName: string,
  params?: Record<string, string | number | undefined>,
): Promise<void> {
  const blob = await api.getBlob(path, params)
  downloadBlob(blob, fileName)
}
