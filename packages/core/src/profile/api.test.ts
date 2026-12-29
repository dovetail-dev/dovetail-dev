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

  it('列出并吊销登录会话', async () => {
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
          data:
            req.method === 'GET'
              ? [{ jti: 'jti-1', client_id: 'web', status: 'active', is_current: false }]
              : { revoked: 1 },
        })
      }),
    )
    await expect(profileApi.listSessions(api)).resolves.toMatchObject([{ jti: 'jti-1' }])
    await expect(profileApi.revokeSession(api, 'jti-1')).resolves.toEqual({ revoked: 1 })
    await expect(profileApi.revokeOtherSessions(api)).resolves.toEqual({ revoked: 1 })
    expect(calls[0].url).toBe('http://api.test/api/v1/auth/sessions')
    expect(calls[1].url).toBe('http://api.test/api/v1/auth/sessions/revoke')
    expect(JSON.parse(calls[1].body || '{}')).toEqual({ jti: 'jti-1' })
    expect(calls[2].url).toBe('http://api.test/api/v1/auth/sessions/revoke-others')
  })

  it('查询 MFA 状态、生成密钥并凭动态口令开关', async () => {
    const calls: Array<{ url: string; method: string; body?: string }> = []
    const api = makeClient(
      vi.fn(async (input: RequestInfo | URL) => {
        const req = input as Request
        calls.push({
          url: req.url,
          method: req.method,
          body: req.method === 'GET' ? undefined : await req.clone().text(),
        })
        if (req.url.endsWith('/auth/mfa/setup')) {
          return okJson({
            code: 0,
            data: { enabled: false, secret: 'JBSWY3DPEHPK3PXP', otpauth_uri: 'otpauth://totp/demo' },
          })
        }
        return okJson({ code: 0, data: { enabled: !req.url.endsWith('/disable') } })
      }),
    )
    await expect(profileApi.mfaStatus(api)).resolves.toEqual({ enabled: true })
    await expect(profileApi.mfaSetup(api)).resolves.toMatchObject({ secret: 'JBSWY3DPEHPK3PXP' })
    await profileApi.mfaEnable(api, '123456')
    await profileApi.mfaDisable(api, '654321')
    expect(calls.map((c) => c.url)).toEqual([
      'http://api.test/api/v1/auth/mfa',
      'http://api.test/api/v1/auth/mfa/setup',
      'http://api.test/api/v1/auth/mfa/enable',
      'http://api.test/api/v1/auth/mfa/disable',
    ])
    expect(JSON.parse(calls[2].body || '{}')).toEqual({ code: '123456' })
    expect(JSON.parse(calls[3].body || '{}')).toEqual({ code: '654321' })
  })

  it('查询与解绑三方账号、发起绑定并交换回调授权码', async () => {
    const calls: Array<{ url: string; method: string; body?: string }> = []
    const api = makeClient(
      vi.fn(async (input: RequestInfo | URL) => {
        const req = input as Request
        calls.push({
          url: req.url,
          method: req.method,
          body: req.method === 'GET' ? undefined : await req.clone().text(),
        })
        if (req.url.includes('/social/accounts')) {
          return okJson({
            code: 0,
            data: req.method === 'GET' ? { items: [{ provider: 'github' }] } : { message: '已解绑' },
          })
        }
        if (req.url.includes('/social/providers')) {
          return okJson({ code: 0, data: { items: [{ provider: 'gitee', name: 'Gitee' }] } })
        }
        if (req.url.includes('/bind/')) {
          return okJson({ code: 0, data: { authorization_url: 'https://github.com/login/oauth/authorize' } })
        }
        return okJson({
          code: 0,
          data: {
            bound: true,
            provider: 'github',
            access_token: null,
            refresh_token: null,
            expires_in: null,
            token_type: 'Bearer',
            message: '绑定成功',
          },
        })
      }),
    )
    await expect(profileApi.listSocialAccounts(api)).resolves.toMatchObject({
      items: [{ provider: 'github' }],
    })
    await profileApi.unbindSocialAccount(api, 'github')
    await expect(profileApi.listSocialProviders(api, 'demo')).resolves.toMatchObject({
      items: [{ provider: 'gitee' }],
    })
    await expect(profileApi.socialBindAuthorize(api, 'gitee')).resolves.toMatchObject({
      authorization_url: 'https://github.com/login/oauth/authorize',
    })
    await expect(profileApi.socialExchange(api, 'code-1', 'state-1')).resolves.toMatchObject({
      bound: true,
    })
    expect(calls[0].url).toBe('http://api.test/api/v1/social/accounts')
    expect(calls[1].url).toBe('http://api.test/api/v1/social/accounts/github')
    expect(calls[1].method).toBe('DELETE')
    expect(calls[2].url).toBe('http://api.test/api/v1/social/providers?tenant_code=demo')
    expect(calls[3].url).toBe('http://api.test/api/v1/social/bind/gitee/authorize')
    expect(calls[4].url).toBe('http://api.test/api/v1/social/exchange')
    expect(JSON.parse(calls[4].body || '{}')).toEqual({ code: 'code-1', state: 'state-1' })
  })

  it('列出已授权应用并移除记忆/取消授权', async () => {
    const calls: Array<{ url: string; method: string }> = []
    const api = makeClient(
      vi.fn(async (input: RequestInfo | URL) => {
        const req = input as Request
        calls.push({ url: req.url, method: req.method })
        return okJson({
          code: 0,
          data:
            req.method === 'GET'
              ? { items: [{ id: 'grant-1', clientId: 'mcp', clientName: 'MCP' }] }
              : req.url.endsWith('/revoke')
                ? { id: 'grant-1', revoked: 2 }
                : { id: 'grant-1' },
        })
      }),
    )
    await expect(profileApi.listOAuthGrants(api)).resolves.toMatchObject({
      items: [{ id: 'grant-1' }],
    })
    await profileApi.removeOAuthGrant(api, 'grant-1')
    await expect(profileApi.revokeOAuthGrant(api, 'grant-1')).resolves.toEqual({
      id: 'grant-1',
      revoked: 2,
    })
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      'GET http://api.test/api/v1/oauth-grants',
      'DELETE http://api.test/api/v1/oauth-grants/grant-1',
      'POST http://api.test/api/v1/oauth-grants/grant-1/revoke',
    ])
  })
})
