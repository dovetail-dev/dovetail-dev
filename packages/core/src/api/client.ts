import ky, { HTTPError, type AfterResponseHook, type BeforeRequestHook, type KyInstance } from 'ky'
import type { AuthStrategy } from '../auth/strategy'

export const ACCESS_KEY = 'dovetail_access_token'
export const REFRESH_KEY = 'dovetail_refresh_token'

const NOAUTH_HEADER = 'x-dovetail-noauth'
const RETRY_HEADER = 'x-dovetail-retry'

export const tokenStore = {
  getAccess: (): string => localStorage.getItem(ACCESS_KEY) || '',
  getRefresh: (): string => localStorage.getItem(REFRESH_KEY) || '',
  set: (access: string, refresh?: string): void => {
    localStorage.setItem(ACCESS_KEY, access)
    if (refresh !== undefined) localStorage.setItem(REFRESH_KEY, refresh)
  },
  clear: (): void => {
    localStorage.removeItem(ACCESS_KEY)
    localStorage.removeItem(REFRESH_KEY)
  },
}

export type NotifyType = 'info' | 'success' | 'warning' | 'error'

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

const OAUTH_ERROR_TEXT: Record<string, string> = {
  invalid_request: '请求参数无效，请检查后重试',
  invalid_grant: '登录信息已失效，请重新输入账号密码并选择租户',
  invalid_client: '客户端配置无效，请联系管理员',
  unauthorized_client: '客户端未授权，请联系管理员',
  unsupported_grant_type: '不支持的登录方式',
  access_denied: '没有访问权限',
  server_error: '服务异常，请稍后重试',
}

export interface ApiClientOptions {
  baseUrl: string
  clientId?: string
  strategy: AuthStrategy
  onUnauthorized?: () => void
}

interface RequestOptions {
  json?: unknown
  params?: Record<string, string | number | boolean | undefined>
  headers?: Record<string, string>
}

/**
 * 业务传输层：ky 之上叠加 token 注入、401 刷新重放（single-flight）、
 * 统一信封解包与 OAuth 错误文案映射。全应用唯一的网络通道。
 */
export class ApiClient {
  readonly baseUrl: string
  readonly clientId: string
  private strategy: AuthStrategy
  private onUnauthorized?: () => void
  private http: KyInstance
  private refreshPromise: Promise<string | null> | null = null

  constructor(opts: ApiClientOptions) {
    this.baseUrl = opts.baseUrl.replace(/\/$/, '')
    this.clientId = opts.clientId || 'web'
    this.strategy = opts.strategy
    this.onUnauthorized = opts.onUnauthorized
    this.http = ky.create({
      prefixUrl: this.baseUrl,
      timeout: 15000,
      retry: { limit: 0 },
      hooks: {
        beforeRequest: [this.injectToken],
        afterResponse: [this.handleUnauthorized],
      },
    })
  }

  private injectToken: BeforeRequestHook = (request) => {
    if (request.headers.has(NOAUTH_HEADER)) return
    const token = tokenStore.getAccess()
    if (token) request.headers.set('Authorization', `Bearer ${token}`)
  }

  private handleUnauthorized: AfterResponseHook = async (request, _options, response) => {
    if (response.status !== 401) return response
    if (request.headers.has(NOAUTH_HEADER) || request.headers.has(RETRY_HEADER)) {
      tokenStore.clear()
      this.onUnauthorized?.()
      return response
    }
    if (!tokenStore.getRefresh()) return response
    const fresh = await this.refreshOnce()
    if (!fresh) return response
    const headers = new Headers(request.headers)
    headers.set('Authorization', `Bearer ${fresh}`)
    headers.set(RETRY_HEADER, '1')
    return ky(new Request(request, { headers }))
  }

  private refreshOnce(): Promise<string | null> {
    this.refreshPromise ??= this.strategy
      .refreshToken(this)
      .catch(() => null)
      .finally(() => {
        this.refreshPromise = null
      })
    return this.refreshPromise
  }

  get<T>(path: string, params?: RequestOptions['params']): Promise<T> {
    return this.request<T>('GET', path, { params })
  }

  post<T>(path: string, json?: unknown, params?: RequestOptions['params']): Promise<T> {
    return this.request<T>('POST', path, { json, params })
  }

  put<T>(path: string, json?: unknown, params?: RequestOptions['params']): Promise<T> {
    return this.request<T>('PUT', path, { json, params })
  }

  patch<T>(path: string, json?: unknown, params?: RequestOptions['params']): Promise<T> {
    return this.request<T>('PATCH', path, { json, params })
  }

  delete<T>(path: string, params?: RequestOptions['params']): Promise<T> {
    return this.request<T>('DELETE', path, { params })
  }

  /** 下载二进制（带鉴权头），供文件/报告下载使用。 */
  async getBlob(path: string, params?: RequestOptions['params']): Promise<Blob> {
    return this.blobRequest('GET', path, undefined, params)
  }

  async postBlob(path: string, json?: unknown, params?: RequestOptions['params']): Promise<Blob> {
    return this.blobRequest('POST', path, json, params)
  }

  private async blobRequest(
    method: string,
    path: string,
    json?: unknown,
    params?: RequestOptions['params'],
  ): Promise<Blob> {
    const search = params
      ? `?${new URLSearchParams(
          Object.entries(params)
            .filter(([, v]) => v !== undefined)
            .map(([k, v]) => [k, String(v)]),
        ).toString()}`
      : ''
    const token = tokenStore.getAccess()
    const res = await fetch(`${this.baseUrl}/${this.clean(path)}${search}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: json !== undefined ? JSON.stringify(json) : undefined,
    })
    if (!res.ok) throw new ApiError(`请求失败（${res.status}）`, res.status)
    return res.blob()
  }

  /** OAuth 风格裸响应请求（无信封、跳过 401 处理），供认证策略使用。 */
  async form<T>(path: string, form: Record<string, string>): Promise<T> {
    const res = await fetch(`${this.baseUrl}/${this.clean(path)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', [NOAUTH_HEADER]: '1' },
      body: new URLSearchParams(form),
    })
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as {
        error_description?: string
        error?: string
      } | null
      const code = data?.error
      const message =
        (typeof data?.error_description === 'string' && data.error_description.trim()) ||
        (code && OAUTH_ERROR_TEXT[code]) ||
        `请求失败（${res.status}）`
      throw new ApiError(message, res.status, code)
    }
    return (await res.json()) as T
  }

  private clean(path: string): string {
    return path.replace(/^\//, '')
  }

  private async request<T>(method: string, path: string, opts: RequestOptions = {}): Promise<T> {
    const params: Record<string, string> | undefined = opts.params
      ? Object.fromEntries(
          Object.entries(opts.params)
            .filter(([, v]) => v !== undefined)
            .map(([k, v]) => [k, String(v)]),
        )
      : undefined
    let res: Response
    try {
      res = await this.http(this.clean(path), {
        method,
        json: opts.json,
        searchParams: params,
        headers: opts.headers,
      })
    } catch (err) {
      if (err instanceof HTTPError) {
        const body = (await err.response.json().catch(() => null)) as {
          error?: string
          error_description?: string
          message?: string
          detail?: string
        } | null
        const description =
          [body?.error_description, body?.message, body?.detail].find(
            (v) => typeof v === 'string' && v.trim(),
          ) || undefined
        const code = typeof body?.error === 'string' ? body.error : undefined
        const message =
          (description && description.trim()) ||
          (code && OAUTH_ERROR_TEXT[code]) ||
          `请求失败（${err.response.status}）`
        throw new ApiError(message, err.response.status, code)
      }
      throw err
    }
    const payload: unknown = await res.json().catch(() => null)
    if (payload && typeof payload === 'object' && 'code' in payload) {
      const env = payload as { code: number; message?: string; data?: T }
      if (env.code !== 0) throw new ApiError(env.message || '系统错误', res.status)
      return env.data as T
    }
    return payload as T
  }
}
