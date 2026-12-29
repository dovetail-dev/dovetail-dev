import type { ApiClient } from '@dovetail-dev/core'
import type { FileUploadResult } from '../types'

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
