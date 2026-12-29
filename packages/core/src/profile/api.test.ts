import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiClient, tokenStore } from '../api/client'
import type { AuthStrategy, MenuNode, UserInfo } from '../auth/strategy'
import { profileApi } from './api'

const okJson = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })

class StubStrategy implements AuthStrategy {
  readonly name = 'portal' as const
  async login(): Promise<void> {}
  async refreshToken(): Promise<string> {
    return ''
  }
  async loadProfile(): Promise<{ userInfo: UserInfo; menus: MenuNode[] }> {
    return { userInfo: { username: 'demo', permissions: [] }, menus: [] }
  }
  async logout(): Promise<void> {}
}

function makeClient(fetchImpl: typeof fetch): ApiClient {
  vi.stubGlobal('fetch', fetchImpl)
  return new ApiClient({ baseUrl: 'http://api.test', clientId: 'web', strategy: new StubStrategy() })
}

beforeEach(() => tokenStore.clear())
afterEach(() => vi.unstubAllGlobals())

describe('profileApi', () => {
  it('读取并更新全局资料', async () => {
    const calls: Array<{ url: string; method: string; body?: string }> = []
    const api = makeClient(
      vi.fn(async (input: RequestInfo | URL) => {
        const req = input as Request
        calls.push({
          url: req.url,
          method: req.method,
          body: req.method === 'GET' ? undefined : await req.clone().text(),
        })
        return okJson({
          code: 0,
          message: 'ok',
          data: { id: 'u1', username: 'admin', real_name: '管理员', phone: null, email: null },
        })
      }),
    )
    await expect(profileApi.get(api)).resolves.toMatchObject({ username: 'admin' })
    await expect(
      profileApi.update(api, { real_name: '新名字', phone: '13800000000', email: null }),
    ).resolves.toMatchObject({ real_name: '管理员' })
    expect(calls[0].url).toBe('http://api.test/api/v1/auth/profile')
    expect(calls[1].method).toBe('PUT')
    expect(JSON.parse(calls[1].body || '{}')).toEqual({
      real_name: '新名字',
      phone: '13800000000',
      email: null,
    })
  })

  it('提交旧密码与新密码修改', async () => {
    const calls: Array<{ url: string; body?: string }> = []
    const api = makeClient(
      vi.fn(async (input: RequestInfo | URL) => {
        const req = input as Request
        calls.push({ url: req.url, body: await req.clone().text() })
        return okJson({ code: 0, message: '密码已修改', data: null })
      }),
    )
    await profileApi.changePassword(api, { old_password: 'old-pass', new_password: 'new-pass' })
    expect(calls[0].url).toBe('http://api.test/api/v1/auth/change-password')
    expect(JSON.parse(calls[0].body || '{}')).toEqual({
      old_password: 'old-pass',
      new_password: 'new-pass',
    })
  })
})
