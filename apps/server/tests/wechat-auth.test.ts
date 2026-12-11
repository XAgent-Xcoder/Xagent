import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRemoteServer } from '../src/server.js'
import { WechatOpenProvider, parseWechatConfig } from '../src/wechat-auth.js'
import { secret } from '../src/store.js'
import type { IdentityProvider } from '../src/xcodex-auth.js'

const cleanups: Array<() => Promise<void>> = []
afterEach(async () => { for (const cleanup of cleanups.splice(0)) await cleanup() })

function parseCookies(response: Response): Record<string, string> {
  const out: Record<string, string> = {}
  const setCookies = response.headers.getSetCookie?.() ?? []
  for (const header of setCookies) {
    const pair = header.split(';')[0] ?? ''
    const idx = pair.indexOf('=')
    if (idx > 0) out[pair.slice(0, idx).trim()] = pair.slice(idx + 1).trim()
  }
  return out
}

async function startServer(options: {
  authMode?: 'local' | 'xcodex'
  wechat?: boolean
  wechatFetch?: typeof fetch
} = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'wechat-server-'))
  const wechatFetch = options.wechatFetch ?? vi.fn<typeof fetch>(async input => {
    const url = new URL(String(input))
    if (url.pathname === '/sns/oauth2/access_token') {
      const code = url.searchParams.get('code')
      if (code === 'expired-code') return Response.json({ errcode: 40029, errmsg: 'invalid code' })
      if (code === 'second-device-code') {
        return Response.json({ access_token: 'wx-tok-2', openid: 'openid-alt', unionid: 'union-shared-1' })
      }
      return Response.json({ access_token: 'wx-tok-1', openid: 'openid-1', unionid: 'union-shared-1' })
    }
    if (url.pathname === '/sns/userinfo') {
      const tok = url.searchParams.get('access_token')
      return Response.json({ nickname: tok === 'wx-tok-2' ? '小明同学' : '小明', unionid: 'union-shared-1' })
    }
    return new Response('not found', { status: 404 })
  })
  const wechatProvider = options.wechat === false ? undefined : new WechatOpenProvider({
    appId: 'wx_test_appid',
    appSecret: 'wx_test_secret_never_leak',
  }, wechatFetch)
  const stubIdentityProvider: IdentityProvider = {
    login: async () => { throw new Error('unused') },
    verify: async () => { throw new Error('should never verify wechat user against xcodex') },
    oauthUrl: async () => 'https://example.invalid/google',
    sendOtp: async () => {},
  }
  // Bind first with a placeholder, then restart? No — createRemoteServer needs exact publicUrl matching Origin.
  // Pick a free ephemeral port cleanly by starting a probe, or start on 0 and pass exact origin in a helper.
  const probe = createRemoteServer({
    account: 'admin@example.com',
    password: 'super-secret-password-123',
    dataFile: join(dir, 'probe.json'),
    publicUrl: 'http://127.0.0.1:8080',
  })
  await new Promise<void>(resolve => probe.server.listen(0, '127.0.0.1', resolve))
  const port = (probe.server.address() as AddressInfo).port
  await probe.close()

  const origin = `http://127.0.0.1:${port}`
  const app = createRemoteServer({
    account: 'admin@example.com',
    password: 'super-secret-password-123',
    dataFile: join(dir, 'state.json'),
    publicUrl: origin,
    authMode: options.authMode ?? 'local',
    ...(options.authMode === 'xcodex' ? {
      xcodexCredentialKey: randomBytes(32).toString('hex'),
      identityProvider: stubIdentityProvider,
    } : {}),
    ...(wechatProvider ? { wechatProvider } : {}),
  })
  await new Promise<void>(resolve => app.server.listen(port, '127.0.0.1', resolve))
  cleanups.push(async () => {
    await app.close()
    rmSync(dir, { recursive: true, force: true })
  })
  return { origin, app, wechatFetch }
}

describe('WeChat Open Platform login (1A + 2A)', () => {
  it('parses env config safely and disables WeChat when credentials are incomplete', () => {
    expect(parseWechatConfig({})).toBeUndefined()
    expect(parseWechatConfig({ DSH_SERVER_WECHAT_APP_ID: 'wx123' })).toBeUndefined()
    expect(parseWechatConfig({ DSH_SERVER_WECHAT_APP_ID: 'wx123', DSH_SERVER_WECHAT_APP_SECRET: 'sec' }))
      .toEqual({ appId: 'wx123', appSecret: 'sec' })
  })

  it('advertises wechat in /auth/methods and /auth/oauth/providers only when configured', async () => {
    const off = await startServer({ wechat: false })
    expect(await (await fetch(`${off.origin}/api/v1/auth/methods`)).json()).toMatchObject({ wechat: false })
    expect(await (await fetch(`${off.origin}/api/v1/auth/oauth/providers`)).json()).toEqual({ items: [] })
    const startOff = await fetch(`${off.origin}/api/v1/auth/wechat/start`, {
      method: 'POST', headers: { Origin: off.origin, 'Content-Type': 'application/json' }, body: '{}',
    })
    expect(startOff.status).toBe(404)

    const on = await startServer({ wechat: true })
    expect(await (await fetch(`${on.origin}/api/v1/auth/methods`)).json()).toMatchObject({ wechat: true })
    expect(await (await fetch(`${on.origin}/api/v1/auth/oauth/providers`)).json()).toEqual({
      items: [{
        id: 'wechat',
        displayName: '微信',
        startUrl: '/api/v1/auth/wechat/start',
        qrStartUrl: '/api/v1/auth/oauth/qr/start?provider=wechat',
      }],
    })
  })

  it('completes browser WeChat OAuth, enforces CSRF state cookie, and keeps unionid identity stable', async () => {
    const { origin } = await startServer({ wechat: true })

    // Missing Origin is rejected by BFF CSRF check
    const noOrigin = await fetch(`${origin}/api/v1/auth/wechat/start`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
    })
    expect(noOrigin.status).toBe(403)

    // Valid start returns WeChat qrconnect URL and sets HttpOnly state cookie
    const started = await fetch(`${origin}/api/v1/auth/wechat/start`, {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: '{}',
    })
    expect(started.status).toBe(200)
    const { url } = await started.json() as { url: string }
    const wxUrl = new URL(url)
    expect(wxUrl.origin).toBe('https://open.weixin.qq.com')
    expect(wxUrl.pathname).toBe('/connect/qrconnect')
    expect(wxUrl.searchParams.get('appid')).toBe('wx_test_appid')
    expect(wxUrl.searchParams.get('scope')).toBe('snsapi_login')
    expect(wxUrl.searchParams.get('redirect_uri')).toBe(`${origin}/api/v1/auth/wechat/callback`)
    expect(wxUrl.hash).toBe('#wechat_redirect')
    const state = wxUrl.searchParams.get('state')!
    const cookies = parseCookies(started)
    expect(cookies.dsh_wechat_oauth).toBe(state)

    // Callback without matching cookie fails with AUTH_FLOW_EXPIRED
    const noCookie = await fetch(`${origin}/api/v1/auth/wechat/callback?code=good&state=${encodeURIComponent(state)}`, { redirect: 'manual' })
    expect(noCookie.status).toBe(303)
    expect(noCookie.headers.get('location')).toBe('/app/login?auth_error=AUTH_FLOW_EXPIRED')

    // Valid callback creates independent wechat user and sets session cookie
    const callback = await fetch(`${origin}/api/v1/auth/wechat/callback?code=good&state=${encodeURIComponent(state)}`, {
      redirect: 'manual',
      headers: { Cookie: `dsh_wechat_oauth=${state}` },
    })
    expect(callback.status).toBe(303)
    expect(callback.headers.get('location')).toBe('/app/remote')
    const sessionToken = parseCookies(callback).dsh_session!
    expect(sessionToken.length).toBeGreaterThan(20)

    const me1 = await (await fetch(`${origin}/api/v1/auth/me`, { headers: { Authorization: `Bearer ${sessionToken}` } })).json() as { userId: string; account: string; isAdmin: boolean }
    expect(me1.userId.startsWith('wechat:')).toBe(true)
    expect(me1.account).toBe('小明')
    expect(me1.isAdmin).toBe(false)

    // Replaying the same state is rejected (single-use)
    const replay = await fetch(`${origin}/api/v1/auth/wechat/callback?code=good&state=${encodeURIComponent(state)}`, {
      redirect: 'manual',
      headers: { Cookie: `dsh_wechat_oauth=${state}` },
    })
    expect(replay.headers.get('location')).toBe('/app/login?auth_error=AUTH_FLOW_EXPIRED')

    // Second login with same unionid (different openid + updated nickname) keeps the exact same userId
    const started2 = await fetch(`${origin}/api/v1/auth/wechat/start`, {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: '{}',
    })
    const state2 = new URL((await started2.json() as { url: string }).url).searchParams.get('state')!
    const cb2 = await fetch(`${origin}/api/v1/auth/wechat/callback?code=second-device-code&state=${encodeURIComponent(state2)}`, {
      redirect: 'manual',
      headers: { Cookie: `dsh_wechat_oauth=${state2}` },
    })
    const tok2 = parseCookies(cb2).dsh_session!
    const me2 = await (await fetch(`${origin}/api/v1/auth/me`, { headers: { Authorization: `Bearer ${tok2}` } })).json() as { userId: string; account: string }
    expect(me2.userId).toBe(me1.userId)
    expect(me2.account).toBe('小明同学')
  })

  it('completes device_login with WeChat under authMode=xcodex without touching xcodex upstream verify', async () => {
    const { origin } = await startServer({ authMode: 'xcodex', wechat: true })

    // 1. Client starts browser device login
    const codeVerifier = secret()
    const deviceState = secret()
    const device = { deviceId: randomUUID(), role: 'host', identityKey: secret(), name: 'MacBook', platform: 'macos', clientVersion: '0.7.1-xagent.16' }
    const devStart = await (await fetch(`${origin}/api/v1/auth/device/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        device,
        codeChallenge: createHash('sha256').update(codeVerifier).digest('base64url'),
        state: deviceState,
      }),
    })).json() as { requestId: string; pickupToken: string; loginUrl: string }
    const browserToken = new URLSearchParams(new URL(devStart.loginUrl).hash.slice(1)).get('device_login')!

    // 2. Browser starts WeChat login bound to deviceLogin
    const wxStart = await fetch(`${origin}/api/v1/auth/wechat/start`, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceLogin: browserToken }),
    })
    const wxState = new URL((await wxStart.json() as { url: string }).url).searchParams.get('state')!

    // 3. WeChat callback redirects back to /app/login#device_login=... with session cookie
    const cb = await fetch(`${origin}/api/v1/auth/wechat/callback?code=good&state=${encodeURIComponent(wxState)}`, {
      redirect: 'manual',
      headers: { Cookie: `dsh_wechat_oauth=${wxState}` },
    })
    expect(cb.status).toBe(303)
    expect(cb.headers.get('location')).toBe(`/app/login#device_login=${encodeURIComponent(browserToken)}`)
    const sessionToken = parseCookies(cb).dsh_session!

    // 4. Browser completes device login
    const complete = await fetch(`${origin}/api/v1/auth/device/complete`, {
      method: 'POST',
      headers: { Origin: origin, Cookie: `dsh_session=${sessionToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ browserToken }),
    })
    expect(complete.status).toBe(200)

    // 5. Client polls + exchanges for device token (calls identities.ensure -> must succeed for wechat user!)
    const poll = await (await fetch(`${origin}/api/v1/auth/device/poll`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: devStart.requestId, pickupToken: devStart.pickupToken }),
    })).json() as { status: string; code: string }
    expect(poll.status).toBe('ready')

    const exchanged = await (await fetch(`${origin}/api/v1/auth/device/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: devStart.requestId, pickupToken: devStart.pickupToken, code: poll.code, codeVerifier }),
    })).json() as { accessToken: string }
    expect(exchanged.accessToken.length).toBeGreaterThan(20)

    // 6. Device can list its owner's devices with the WeChat-backed token
    const devicesRes = await fetch(`${origin}/api/v1/account/devices`, {
      headers: { Authorization: `Bearer ${exchanged.accessToken}` },
    })
    expect(devicesRes.status).toBe(200)
    const devices = await devicesRes.json() as { items: Array<{ deviceId: string }> }
    expect(devices.items.map(d => d.deviceId)).toEqual([device.deviceId])
  })

  it('supports plugin/CLI QR OAuth flow with single-use token pickup', async () => {
    const { origin } = await startServer({ wechat: true })

    // 1. Start QR session
    const qrRes = await fetch(`${origin}/api/v1/auth/oauth/qr/start?provider=wechat`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
    })
    expect(qrRes.status).toBe(200)
    const qr = await qrRes.json() as { qrId: string; provider: string; scanUrl: string; expiresIn: number }
    expect(qr.qrId.length).toBeGreaterThanOrEqual(20)
    expect(qr.provider).toBe('wechat')
    expect(qr.scanUrl.startsWith(`${origin}/api/v1/auth/oauth/qr/open/`)).toBe(true)

    // 2. Poll before scan -> pending
    const p1 = await (await fetch(`${origin}/api/v1/auth/oauth/qr/${encodeURIComponent(qr.qrId)}`)).json()
    expect(p1).toEqual({ status: 'pending' })

    // 3. Open scanUrl -> 302 to WeChat qrconnect + state cookie
    const open = await fetch(qr.scanUrl, { redirect: 'manual' })
    expect(open.status).toBe(302)
    const wxState = new URL(open.headers.get('location')!).searchParams.get('state')!
    expect(parseCookies(open).dsh_wechat_oauth).toBe(wxState)

    // 4. WeChat callback completes QR session and returns HTML confirmation
    const cb = await fetch(`${origin}/api/v1/auth/wechat/callback?code=good&state=${encodeURIComponent(wxState)}`, {
      redirect: 'manual',
      headers: { Cookie: `dsh_wechat_oauth=${wxState}` },
    })
    expect(cb.status).toBe(200)
    expect(await cb.text()).toContain('微信登录成功')

    // 5. Poll returns complete + token, second poll is expired (single-use)
    const p2 = await (await fetch(`${origin}/api/v1/auth/oauth/qr/${encodeURIComponent(qr.qrId)}`)).json() as { status: string; token: string }
    expect(p2.status).toBe('complete')
    expect(p2.token.length).toBeGreaterThanOrEqual(16)
    const p3 = await (await fetch(`${origin}/api/v1/auth/oauth/qr/${encodeURIComponent(qr.qrId)}`)).json()
    expect(p3).toEqual({ status: 'expired' })

    // 6. Token authenticates /api/v1/auth/me
    const me = await (await fetch(`${origin}/api/v1/auth/me`, { headers: { Authorization: `Bearer ${p2.token}` } })).json() as { account: string; isAdmin: boolean }
    expect(me.account).toBe('小明')
    expect(me.isAdmin).toBe(false)
  })

  it('falls back cleanly when userinfo fails and maps expired WeChat code to AUTH_FLOW_EXPIRED', async () => {
    const flakyFetch = vi.fn<typeof fetch>(async input => {
      const url = new URL(String(input))
      if (url.pathname === '/sns/oauth2/access_token') {
        if (url.searchParams.get('code') === 'bad') return Response.json({ errcode: 40029, errmsg: 'invalid code' })
        return Response.json({ access_token: 'tok', openid: 'openid_abcdef123456' })
      }
      return new Response('boom', { status: 502 })
    })
    const { origin } = await startServer({ wechat: true, wechatFetch: flakyFetch })

    // Expired code -> AUTH_FLOW_EXPIRED
    const s1 = await fetch(`${origin}/api/v1/auth/wechat/start`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: '{}' })
    const st1 = new URL((await s1.json() as { url: string }).url).searchParams.get('state')!
    const cb1 = await fetch(`${origin}/api/v1/auth/wechat/callback?code=bad&state=${encodeURIComponent(st1)}`, { redirect: 'manual', headers: { Cookie: `dsh_wechat_oauth=${st1}` } })
    expect(cb1.headers.get('location')).toBe('/app/login?auth_error=AUTH_FLOW_EXPIRED')

    // Userinfo failure -> still logs in with fallback account label
    const s2 = await fetch(`${origin}/api/v1/auth/wechat/start`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: '{}' })
    const st2 = new URL((await s2.json() as { url: string }).url).searchParams.get('state')!
    const cb2 = await fetch(`${origin}/api/v1/auth/wechat/callback?code=ok&state=${encodeURIComponent(st2)}`, { redirect: 'manual', headers: { Cookie: `dsh_wechat_oauth=${st2}` } })
    expect(cb2.status).toBe(303)
    expect(cb2.headers.get('location')).toBe('/app/remote')
    const tok = parseCookies(cb2).dsh_session!
    const me = await (await fetch(`${origin}/api/v1/auth/me`, { headers: { Authorization: `Bearer ${tok}` } })).json() as { account: string }
    expect(me.account).toBe('微信用户_123456')
  })
})
