import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { get as httpGet, type IncomingHttpHeaders } from 'node:http'
import { createRemoteServer } from '../src/server.js'
import { externalUserId, type IdentityGrant, type IdentityProvider } from '../src/xcodex-auth.js'
const origin = 'https://remote.example'
const grant: IdentityGrant = { issuer: 'https://xcodex.example', subject: randomUUID(), subjectSource: 'supabase', email: 'alice@example.com', provider: 'supabase', token: 'private-upstream-access', refreshToken: 'private-upstream-refresh', expiresAt: Date.now() + 3600000 }
let app: ReturnType<typeof createRemoteServer>, base: string, dir: string
const provider: IdentityProvider = {
  login: vi.fn(async () => grant), verify: async value => value,
  oauthUrl: vi.fn(async (redirect, challenge) => `https://identity.example/authorize?redirect_to=${encodeURIComponent(redirect)}&code_challenge=${challenge}`),
  oauthExchange: vi.fn(async () => grant), sendOtp: vi.fn(async () => {}), verifyOtp: vi.fn(async () => grant), passwordLogin: vi.fn(async () => grant),
}
beforeEach(async () => {
  vi.clearAllMocks()
  dir = mkdtempSync(join(tmpdir(), 'remote-browser-'))
  await listen(true)
})
async function listen(appleLoginEnabled?: boolean) {
  app = createRemoteServer({ account: 'admin@example.com', password: 'legacy-password', dataFile: join(dir, 'state.json'), publicUrl: origin, authMode: 'xcodex', xcodexCredentialKey: 'a'.repeat(64), identityProvider: provider, appleLoginEnabled, logLevel: 'silent' })
  app.server.listen(0, '127.0.0.1'); await once(app.server, 'listening')
  base = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`
}
afterEach(async () => { vi.restoreAllMocks(); await app.close(); rmSync(dir, { recursive: true, force: true }) })
function post(path: string, body: unknown, headers: Record<string, string> = { Origin: origin }) {
  return fetch(base + '/api/v1/auth/supabase/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), redirect: 'manual' })
}
async function begin(method: 'google' | 'apple' = 'google') {
  const r = await post(method, { return_to: 'https://attacker.example', provider: 'untrusted' }); expect(r.status).toBe(200)
  const url = new URL((await r.json()).url), callback = new URL(url.searchParams.get('redirect_to')!)
  expect(provider.oauthUrl).toHaveBeenLastCalledWith(callback.href, url.searchParams.get('code_challenge'), method)
  return { callback, url, cookie: r.headers.get('set-cookie')!.split(';')[0]! }
}
it('keeps Apple opt-in and does not accept arbitrary OAuth providers', async () => {
  const methods = async () => (await fetch(base + '/api/v1/auth/methods')).json()
  expect(await methods()).toMatchObject({ google: true, apple: true, emailCode: true })
  expect((await post('unknown', {})).status).toBe(404)
  await app.close()
  await listen()
  expect(await methods()).toMatchObject({ google: true, apple: false, emailCode: true })
  expect((await post('apple', {})).status).toBe(404)
  expect(provider.oauthUrl).not.toHaveBeenCalled()
  await begin()
})
it.each(['google', 'apple'] as const)('binds %s PKCE to the browser, consumes the code once and issues only Remote credentials', async method => {
  const { callback, url, cookie } = await begin(method)
  expect(callback.origin).toBe(origin)
  expect(callback.pathname).toBe('/api/v1/auth/supabase/callback')
  const path = callback.pathname + callback.search + '&code=opaque-auth-code'
  const missing = await fetch(base + path, { redirect: 'manual' })
  expect(missing.headers.get('location')).toContain('AUTH_FLOW_EXPIRED')
  expect(provider.oauthExchange).not.toHaveBeenCalled()
  const r = await fetch(base + path, { headers: { Cookie: cookie, 'Sec-Fetch-Site': 'cross-site' }, redirect: 'manual' })
  expect(r.status).toBe(303); expect(r.headers.get('location')).toBe('/app/remote')
  const document = await fetch(base + '/app/remote', { headers: { 'Sec-Fetch-Site': 'cross-site', 'Sec-Fetch-Mode': 'navigate' } })
  expect(document.status).toBe(200); expect(document.headers.get('content-type')).toContain('text/html')
  const [code, verifier] = vi.mocked(provider.oauthExchange!).mock.calls[0]!
  expect(code).toBe('opaque-auth-code')
  expect(createHash('sha256').update(verifier).digest('base64url')).toBe(url.searchParams.get('code_challenge'))
  const sessionCookie = r.headers.getSetCookie().find(value => value.startsWith('dsh_session='))!
  expect(sessionCookie).toContain('HttpOnly'); expect(sessionCookie).toContain('Secure')
  expect(sessionCookie).not.toContain(grant.token)
  const me = await fetch(base + '/api/v1/auth/me', { headers: { Cookie: sessionCookie.split(';')[0]! } })
  expect(me.status).toBe(200); expect((await me.json()).account).toBe(grant.email)
  const replay = await fetch(base + path, { headers: { Cookie: cookie }, redirect: 'manual' })
  expect(replay.headers.get('location')).toContain('AUTH_FLOW_EXPIRED'); expect(provider.oauthExchange).toHaveBeenCalledTimes(1)
})
it.each(['google', 'apple'] as const)('rejects expired and cancelled %s flows without trusting error text or redirect targets', async method => {
  const { callback, cookie } = await begin(method)
  const r = await fetch(base + callback.pathname + callback.search + '&error=denied&error_description=secret', { headers: { Cookie: cookie }, redirect: 'manual' })
  expect(r.headers.get('location')).toBe('/app/login?auth_error=AUTH_CANCELLED')
  expect(provider.oauthExchange).not.toHaveBeenCalled()
  const next = await begin(method), now = Date.now()
  vi.spyOn(Date, 'now').mockReturnValue(now + 601000)
  const expired = await fetch(base + next.callback.pathname + next.callback.search + '&code=unused', { headers: { Cookie: next.cookie }, redirect: 'manual' })
  expect(expired.headers.get('location')).toContain('AUTH_FLOW_EXPIRED')
})
it('keeps concurrent Apple flows isolated and binds each callback to a separate browser proof', async () => {
  const a = await begin('apple'), b = await begin('apple')
  const cookies = a.cookie + '; ' + b.cookie
  const redeem = (callback: URL, cookie: string, code: string) => fetch(base + callback.pathname + callback.search + '&code=' + code, {
    headers: { Cookie: cookie }, redirect: 'manual',
  })
  const proofs = [a, b].map(({ callback, cookie }) => {
    const state = callback.searchParams.get('remote_state')!
    const [name, proof] = cookie.split('=')
    expect(name).toBe('dsh_oauth_' + createHash('sha256').update(state).digest('hex').slice(0, 24))
    expect(proof).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(proof).not.toBe(state)
    return { name, proof, state }
  })
  const [first, second] = proofs
  expect(first!.name).not.toBe(second!.name)
  expect(first!.proof).not.toBe(second!.proof)
  for (const badCookie of [b.cookie, first!.name + '=' + first!.state, first!.name + '=' + second!.proof]) {
    const denied = await redeem(a.callback, badCookie, 'not-authorized')
    expect(denied.status).toBe(303)
    expect(denied.headers.get('location')).toBe('/app/login?auth_error=AUTH_FLOW_EXPIRED')
    expect(denied.headers.has('set-cookie')).toBe(false)
  }
  expect(provider.oauthExchange).not.toHaveBeenCalled()
  for (const [flow, code] of [[a, 'code-a'], [b, 'code-b']] as const) {
    const result = await redeem(flow.callback, cookies, code)
    expect(result.status).toBe(303)
    expect(result.headers.get('location')).toBe('/app/remote')
    const cleared = result.headers.getSetCookie().filter(value => value.startsWith('dsh_oauth_'))
    expect(cleared).toHaveLength(1)
    expect(cleared[0]).toMatch(/^dsh_oauth_[0-9a-f]{24}=;.*Max-Age=0/)
    expect(cleared[0]!.split('=')[0]).toBe(flow.cookie.split('=')[0])
    const replay = await redeem(flow.callback, cookies, code)
    expect(replay.headers.get('location')).toBe('/app/login?auth_error=AUTH_FLOW_EXPIRED')
    expect(replay.headers.has('set-cookie')).toBe(false)
  }
  expect(vi.mocked(provider.oauthExchange!).mock.calls.map(([code]) => code)).toEqual(['code-a', 'code-b'])
})

// Node fetch rewrites Sec-Fetch-Mode, so send an actual navigation header via http.
function appleNavigation(path: string, cookie?: string) {
  return new Promise<{ status?: number; headers: IncomingHttpHeaders; body: string }>((resolve, reject) => {
    const headers = { 'Sec-Fetch-Site': 'cross-site', 'Sec-Fetch-Mode': 'navigate', ...(cookie ? { Cookie: cookie } : {}) }
    httpGet(base + path, { headers }, response => {
      let body = ''
      response.setEncoding('utf8')
      response.on('data', chunk => { body += chunk })
      response.on('error', reject)
      response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, body }))
    }).on('error', reject)
  })
}
it('offers a single navigation retry for a missing Apple cookie without disclosing or consuming the device flow', async () => {
  const device = { deviceId: randomUUID(), role: 'host', name: 'computer', platform: 'linux', clientVersion: '0.6.4', identityKey: Buffer.alloc(32, 1).toString('base64url') }
  const start = await fetch(base + '/api/v1/auth/device/start', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ device, state: 's'.repeat(43), codeChallenge: 'v'.repeat(43) }),
  })
  expect(start.status).toBe(200)
  const deviceFlow = await start.json()
  const deviceLogin = new URLSearchParams(new URL(deviceFlow.loginUrl).hash.slice(1)).get('device_login')!
  const auth = await post('apple', { deviceLogin })
  const callback = new URL(new URL((await auth.json()).url).searchParams.get('redirect_to')!)
  const cookie = auth.headers.get('set-cookie')!.split(';')[0]!
  const code = 'private-apple-authorization-code'
  const path = callback.pathname + callback.search + '&code=' + code
  const first = await appleNavigation(path)
  expect(first.status).toBe(200)
  expect(first.headers['content-type']).toContain('text/html')
  expect(first.headers['set-cookie']).toBeUndefined()
  expect(first.body).toContain('oauth_retry')
  for (const secret of [code, callback.searchParams.get('remote_state')!, deviceLogin, deviceFlow.requestId, deviceFlow.pickupToken, device.deviceId]) {
    expect(first.body).not.toContain(secret)
  }
  const retry = path + '&oauth_retry=1'
  const denied = await appleNavigation(retry)
  expect(denied.status).toBe(303)
  expect(denied.headers.location).toBe('/app/login?auth_error=AUTH_FLOW_EXPIRED')
  expect(denied.headers['set-cookie']).toBeUndefined()
  expect(provider.oauthExchange).not.toHaveBeenCalled()
  const success = await appleNavigation(retry, cookie)
  expect(success.status).toBe(303)
  expect(success.headers.location).toBe('/app/login#device_login=' + deviceLogin)
  expect(provider.oauthExchange).toHaveBeenCalledTimes(1)
  expect(provider.oauthExchange).toHaveBeenCalledWith(code, expect.any(String))
  const replay = await appleNavigation(path)
  expect(replay.status).toBe(303)
  expect(replay.headers.location).toBe('/app/login?auth_error=AUTH_FLOW_EXPIRED')
  expect(provider.oauthExchange).toHaveBeenCalledTimes(1)
})
it('does not report an Apple upstream failure as a user cancellation', async () => {
  const { callback, cookie } = await begin('apple')
  const fail = await fetch(base + callback.pathname + callback.search + '&error=server_error&error_description=sensitive', {
    headers: { Cookie: cookie }, redirect: 'manual',
  })
  expect(fail.headers.get('location')).toBe('/app/login?auth_error=AUTH_SERVICE_UNAVAILABLE')
  expect(provider.oauthExchange).not.toHaveBeenCalled()
})
it('rejects browser login CSRF and rate limits email delivery without calling the provider', async () => {
  for (const path of ['google', 'apple', 'otp/send', 'otp/verify', 'password']) {
    expect((await post(path, {}, {})).status).toBe(403)
    expect((await post(path, {}, { Origin: 'https://attacker.example' })).status).toBe(403)
  }
  expect(provider.oauthUrl).not.toHaveBeenCalled(); expect(provider.sendOtp).not.toHaveBeenCalled()
  expect((await post('otp/send', { email: 'alice@example.com' })).status).toBe(200)
  expect((await post('otp/send', { email: 'ALICE@example.com' })).status).toBe(429)
  expect(provider.sendOtp).toHaveBeenCalledTimes(1)
})
it.each(['otp/verify', 'password'])('exchanges %s through verified provider identity and never returns upstream credentials', async path => {
  const r = await post(path, { email: 'alice@example.com', ...(path === 'password' ? { password: 'test-password' } : { code: '123456' }) })
  expect(r.status).toBe(200)
  const body = await r.json(); expect(body.account).toBe(grant.email); expect(body.userId).toMatch(/^xcodex:/)
  expect(JSON.stringify(body)).not.toContain(grant.token); expect(JSON.stringify(body)).not.toContain(grant.refreshToken!)
  const me = await fetch(base + '/api/v1/auth/me', { headers: { Authorization: 'Bearer ' + body.token } })
  expect(me.status).toBe(200)
})

it('allows public documents across OAuth redirects but retains cross-site API and login CSRF rejection', async () => {
  const headers = { Origin: 'https://accounts.google.com', 'Sec-Fetch-Site': 'cross-site' }
  for (const path of ['/app/login?auth_error=AUTH_CANCELLED', '/app/remote']) {
    expect((await fetch(base + path, { headers })).status).toBe(200)
  }
  for (const path of ['/api/v1/auth/me', '/api/v1/account/devices', '/api/v1/devices']) {
    expect((await fetch(base + path, { headers })).status).toBe(403)
  }
  expect((await post('google', {}, headers)).status).toBe(403)
  expect((await post('apple', {}, headers)).status).toBe(403)
  expect((await post('apple', {}, {})).status).toBe(403)
  const callback = await fetch(base + '/api/v1/auth/supabase/callback?remote_state=forged&code=forged', { headers, redirect: 'manual' })
  expect(callback.headers.get('location')).toContain('AUTH_FLOW_EXPIRED')
  expect(provider.oauthExchange).not.toHaveBeenCalled()
})

it.each([
  ['google', undefined], ['apple', undefined],
  ['apple', 'mainland'], ['apple', 'international'], ['apple', 'unknown'],
] as const)('preserves the device request through %s (storefront %s) and requires explicit completion', async (method, storefrontGroup) => {
  const device = { deviceId: randomUUID(), role: storefrontGroup ? 'client' : 'host', name: 'device', platform: storefrontGroup ? 'ios' : 'linux', clientVersion: '0.6.4', identityKey: Buffer.alloc(32, 1).toString('base64url') }
  const owner = externalUserId(grant), hostId = randomUUID()
  if (storefrontGroup) {
    const existing = await (await post('password', { email: grant.email, password: 'test-password' })).json()
    expect(existing.userId).toBe(owner)
    app.store.register({ ...device, deviceId: hostId, role: 'host', name: 'DSH', platform: 'linux', identityKey: Buffer.alloc(32, 2).toString('base64url') }, owner)
  }
  const codeVerifier = 'v'.repeat(43)
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url')
  const devicePost = (action: string, data: unknown) => fetch(base + '/api/v1/auth/device/' + action, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  })
  const r = await devicePost('start', { device, state: 's'.repeat(43), codeChallenge, storefrontGroup })
  expect(r.status).toBe(200)
  const flow = await r.json(), browserToken = new URLSearchParams(new URL(flow.loginUrl).hash.slice(1)).get('device_login')
  const begin = await post(method, { deviceLogin: browserToken })
  const redirect = new URL(new URL((await begin.json()).url).searchParams.get('redirect_to')!)
  const mismatch = await fetch(base + redirect.pathname + redirect.search + '&code=unused', { redirect: 'manual' })
  expect(mismatch.headers.get('location')).toBe('/app/login?auth_error=AUTH_FLOW_EXPIRED')
  expect(provider.oauthExchange).not.toHaveBeenCalled()
  const callback = await fetch(base + redirect.pathname + redirect.search + '&code=test-code', { headers: { Cookie: begin.headers.get('set-cookie')!.split(';')[0]!, 'Sec-Fetch-Site': 'cross-site' }, redirect: 'manual' })
  expect(callback.headers.get('location')).toBe('/app/login#device_login=' + browserToken)
  const cookie = callback.headers.getSetCookie().find(v => v.startsWith('dsh_session='))!.split(';')[0]!
  const { requestId, pickupToken } = flow
  expect(await (await devicePost('poll', { requestId, pickupToken })).json()).toEqual({ status: 'pending' })
  for (const headers of [{}, { Origin: 'https://attacker.example', Cookie: cookie }, { Origin: origin }, { Origin: origin, Cookie: cookie }]) {
    const completion = await fetch(base + '/api/v1/auth/device/complete', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ browserToken }) })
    expect(completion.status).toBe(!('Origin' in headers) || headers.Origin !== origin ? 403 : !('Cookie' in headers) ? 401 : 200)
  }
  expect(app.store.list(owner).map(d => d.descriptor.deviceId)).toEqual(storefrontGroup ? [hostId] : [])
  const poll = await (await devicePost('poll', { requestId, pickupToken })).json()
  expect(poll).toMatchObject({ status: 'ready', state: 's'.repeat(43) })
  const result = await (await devicePost('exchange', { requestId, pickupToken, code: poll.code, codeVerifier })).json()
  expect(result).toMatchObject({ account: grant.email, deviceId: device.deviceId })
  expect(JSON.stringify(result)).not.toContain(grant.token)
  expect(app.store.authenticate(result.accessToken).descriptor.deviceId).toBe(device.deviceId)
  if (storefrontGroup) {
    const hosts = await fetch(base + '/api/v1/devices', { headers: { Authorization: 'Bearer ' + result.accessToken } })
    expect(await hosts.json()).toMatchObject({ items: [{ deviceId: hostId, name: 'DSH' }] })
  }
})

it('rejects unsupported storefront values and unknown fields at device start', async () => {
  const device = { deviceId: randomUUID(), role: 'client', name: 'iPhone', platform: 'ios', clientVersion: '0.6.4', identityKey: Buffer.alloc(32, 1).toString('base64url') }
  for (const extra of [{ storefrontGroup: 'other' }, { storefrontGroup: null }, { storefrontGroup: 'mainland', ownerId: 'untrusted' }]) {
    const response = await fetch(base + '/api/v1/auth/device/start', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ device, state: 's'.repeat(43), codeChallenge: 'v'.repeat(43), ...extra }),
    })
    expect(response.status).toBe(400)
  }
})

it('keeps devices separate on Apple login when a different Supabase UUID has the same email', async () => {
  const existing = await (await post('password', { email: grant.email, password: 'test-password' })).json()
  const device = { deviceId: randomUUID(), role: 'host' as const, name: 'computer', platform: 'linux', clientVersion: '0.6.4', identityKey: Buffer.alloc(32, 1).toString('base64url') }
  app.store.register(device, existing.userId)
  vi.mocked(provider.oauthExchange!).mockResolvedValueOnce({ ...grant, subject: randomUUID() })
  const { callback, cookie } = await begin('apple')
  const r = await fetch(base + callback.pathname + callback.search + '&code=ok', { headers: { Cookie: cookie }, redirect: 'manual' })
  expect(r.headers.get('location')).toBe('/app/remote')
  expect(app.store.list(existing.userId).map(d => d.descriptor.deviceId)).toEqual([device.deviceId])
  const again = await post('password', { email: grant.email, password: 'test-password' })
  expect(again.status).toBe(200)
  expect(app.store.users().filter(([, u]) => u.provider === 'xcodex')).toHaveLength(2)
})

it('rejects a non-UUID Apple identity even when it has a valid email', async () => {
  vi.mocked(provider.oauthExchange!).mockResolvedValueOnce({ ...grant, subject: grant.email })
  const { callback, cookie } = await begin('apple')
  const r = await fetch(base + callback.pathname + callback.search + '&code=bad', { headers: { Cookie: cookie }, redirect: 'manual' })
  expect(r.headers.get('location')).toBe('/app/login?auth_error=ACCOUNT_IDENTITY_CONFLICT')
  expect(r.headers.get('set-cookie')).not.toContain('dsh_session=')
})

it('native password login uses the same provider as web and rejects cross-origin callers', async () => {
  const request = (headers: Record<string, string> = {}) => fetch(base + '/api/v1/auth/account/password', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ email: 'ALICE@example.com', password: 'test-password' }),
  })
  expect((await request({ Origin: 'https://attacker.example' })).status).toBe(403)
  expect(provider.passwordLogin).not.toHaveBeenCalled()
  const response = await request()
  expect(response.status).toBe(200)
  const value = await response.json()
  expect(value.account).toBe(grant.email)
  expect(value.userId).toMatch(/^xcodex:/)
  expect(provider.passwordLogin).toHaveBeenCalledWith('alice@example.com', 'test-password')
  expect(provider.login).not.toHaveBeenCalled()
  expect(JSON.stringify(value)).not.toContain(grant.token)
  expect(JSON.stringify(value)).not.toContain(grant.refreshToken!)
})

it('returns safe exchange validation details with the same request id as its diagnostic event', async () => {
  const { Logger } = await import('../src/logger.js')
  const warning = vi.spyOn(Logger.prototype, 'warn')
  const privateVerifier = 's'.repeat(64)
  const response = await fetch(base + '/api/v1/auth/device/exchange', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestId: 'r'.repeat(43), pickupToken: 'p'.repeat(43), code: 'c'.repeat(43), codeVerifier: privateVerifier, state: 'private-state' }),
  })
  expect(response.status).toBe(400)
  const result = await response.json()
  expect(result.error.code).toBe('INVALID_MESSAGE')
  expect(result.error.details.failures).toEqual([
    { field: 'codeVerifier', actualType: 'string', length: 64, reason: 'invalid_length' },
    { field: 'state', actualType: 'string', length: 13, reason: 'unrecognized_field' },
  ])
  expect(warning).toHaveBeenCalledWith('device_exchange_rejected', expect.objectContaining({
    requestId: result.error.requestId, errorCode: 'INVALID_MESSAGE', stage: 'request_schema', failures: result.error.details.failures,
  }))
  expect(JSON.stringify(result)).not.toContain(privateVerifier)
  expect(JSON.stringify(warning.mock.calls)).not.toContain(privateVerifier)
  expect(JSON.stringify(warning.mock.calls)).not.toContain('private-state')
})
