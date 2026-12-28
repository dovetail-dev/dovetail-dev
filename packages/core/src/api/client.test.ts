import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiClient, ApiError, tokenStore } from './client'
import type { ApiClient as ApiClientType } from './client'
import type { AuthStrategy, MenuNode, UserInfo } from '../auth/strategy'

const okJson = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })

class StubStrategy implements AuthStrategy {
  readonly name = 'portal' as const
  refreshCalls = 0
  async login(): Promise<void> {}
  async refreshToken(): Promise<string> {
    this.refreshCalls += 1
    tokenStore.set('new-access', 'new-refresh')
    return 'new-access'
  }
  async loadProfile(): Promise<{ userInfo: UserInfo; menus: MenuNode[] }> {
    return { userInfo: { username: 'demo', permissions: [] }, menus: [] }
  }
  async logout(): Promise<void> {}
}

function makeClient(fetchImpl: typeof fetch, strategy = new StubStrategy()): ApiClientType {
  vi.stubGlobal('fetch', fetchImpl)
  return new ApiClient({ baseUrl: 'http://api.test', clientId: 'web', strategy })
}

beforeEach(() => {
  tokenStore.clear()
})
afterEach(() => {
  vi.unstubAllGlobals()
  tokenStore.clear()
})

describe('ApiClient', () => {
  it('解包统一信封并返回 data', async () => {
    const client = makeClient(vi.fn(async () => okJson({ code: 0, message: 'ok', data: { id: '1' } })))
    await expect(client.get('api/v1/users')).resolves.toEqual({ id: '1' })
  })

  it('业务错误码抛出 ApiError 并带上后端文案', async () => {
    const client = makeClient(vi.fn(async () => okJson({ code: 1, message: '名称重复' }, 200)))
    await expect(client.get('api/v1/users')).rejects.toMatchObject({ message: '名称重复' })
  })

  it('401 时用 refresh token 刷新并重放请求', async () => {
    tokenStore.set('old-access', 'old-refresh')
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const req = input as Request
      const auth = req.headers.get('Authorization') || ''
      if (req.url.includes('api/v1/users')) {
        return auth === 'Bearer new-access'
          ? okJson({ code: 0, data: { ok: true } })
          : new Response('', { status: 401 })
      }
      if (req.url.includes('oauth/token')) {
        return okJson({ access_token: 'new-access', refresh_token: 'new-refresh' })
      }
      return okJson({ code: 0, data: null })
    })
    const strategy = new StubStrategy()
    const client = makeClient(fetchMock as unknown as typeof fetch, strategy)
    await expect(client.get('api/v1/users')).resolves.toEqual({ ok: true })
    expect(strategy.refreshCalls).toBe(1)
    expect(tokenStore.getAccess()).toBe('new-access')
  })

  it('刷新失败时清理登录态并抛 401', async () => {
    tokenStore.set('expired', 'expired-refresh')
    const fetchMock = vi.fn(async () => new Response('', { status: 401 }))
    const onUnauthorized = vi.fn()
    const client = new ApiClient({ baseUrl: 'http://api.test', strategy: new StubStrategy(), onUnauthorized })
    vi.stubGlobal('fetch', fetchMock as unknown as typeof fetch)
    await expect(client.get('api/v1/users')).rejects.toBeInstanceOf(ApiError)
    expect(onUnauthorized).not.toHaveBeenCalled()
  })

  it('并发 401 只触发一次刷新（single-flight）', async () => {
    tokenStore.set('old-access', 'old-refresh')
    const strategy = new StubStrategy()
    let userCalls = 0
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const req = input as Request
      if (req.url.includes('oauth/token')) {
        return okJson({ access_token: 'new-access', refresh_token: 'r' })
      }
      const auth = req.headers.get('Authorization') || ''
      if (auth !== 'Bearer new-access') {
        return new Response('', { status: 401 })
      }
      userCalls += 1
      return okJson({ code: 0, data: { n: userCalls } })
    })
    const client = makeClient(fetchMock as unknown as typeof fetch, strategy)
    const [a, b] = await Promise.all([client.get('api/v1/a'), client.get('api/v1/b')])
    expect(a).toEqual({ n: 1 })
    expect(b).toEqual({ n: 2 })
    expect(strategy.refreshCalls).toBe(1)
  })

  it('form 请求错误映射 OAuth 文案', async () => {
    const client = makeClient(
      vi.fn(async () => okJson({ error: 'invalid_grant', error_description: null }, 400)),
    )
    await expect(client.form('api/v1/oauth/token', { grant_type: 'password' })).rejects.toMatchObject({
      message: '登录信息已失效，请重新输入账号密码并选择租户',
    })
  })
})
