import type { ApiClient } from '@dovetail-dev/core'
import { Pagination } from '@dovetail-dev/ui'
import type { ReactNode } from 'react'
import type { FileUploadResult } from './types'

/** 表格分页器（对齐旧版分页布局） */
export function Pager({
  page,
  size,
  total,
  sizes = [10, 20, 50],
  onChange,
}: {
  page: number
  size: number
  total: number
  sizes?: number[]
  onChange: (page: number, size: number) => void
}) {
  return (
    <Pagination
      size="small"
      current={page}
      pageSize={size}
      total={total}
      showSizeChanger
      pageSizeOptions={sizes.map(String)}
      onChange={(nextPage, nextSize) => {
        if (nextSize !== size) onChange(1, nextSize)
        else onChange(nextPage, nextSize)
      }}
    />
  )
}

export function TotalHint({ children }: { children: ReactNode }) {
  return <span className="dt-total-hint dt-file-total">{children}</span>
}

export function errorMessage(err: unknown): string {
  return err instanceof Error && err.message ? err.message : '请求失败，请稍后重试'
}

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

function readBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = String(reader.result ?? '')
      resolve(result.includes(',') ? result.slice(result.indexOf(',') + 1) : result)
    }
    reader.onerror = () => reject(new Error('文件读取失败'))
    reader.readAsDataURL(file)
  })
}

/** 统一文件模块上传 */
export async function uploadFile(api: ApiClient, file: File, directory: string): Promise<FileUploadResult> {
  return api.post<FileUploadResult>('api/v1/files/upload', {
    name: file.name,
    mime: file.type || 'application/octet-stream',
    data: await readBase64(file),
    directory,
  })
}
