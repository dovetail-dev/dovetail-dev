export interface FileItem {
  id: string
  name: string
  path: string
  url: string
  type: string
  suffix: string | null
  size: number
  directory: string
  config_id: string
  config_name: string | null
  storage: number | null
  uploader_id: string
  uploader_name: string
  deleted_at: string | null
  created_at: string
}

export interface FilePage {
  items: FileItem[]
  total: number
  page: number
  size: number
}

export interface FileQuery {
  page: number
  size: number
  keyword?: string
  config_id?: string
  storage?: number
  uploader_id?: string
  suffix?: string
  date_from?: string
  date_to?: string
  include_deleted?: boolean
}

export interface FileUploadResult {
  id: string
  url: string
  name: string
  size: number
}

export interface FileS3Config {
  endpoint?: string
  region?: string
  bucket?: string
  access_key?: string
  secret_key?: string
  domain?: string
  path_style?: boolean
}

export interface FileConfigItem {
  id: string
  name: string
  code: string
  storage: number
  storage_label: string
  config: { base_path?: string; domain?: string } & FileS3Config & Record<string, unknown>
  is_master: boolean
  built_in: boolean
  remark: string | null
  created_at: string
}

export interface FileConfigPayload {
  name: string
  code: string
  storage: number
  config: string
  remark?: string
}
