import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { generateKeyPairSync, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createRemoteServer } from '../src/server.js'
import { alertAps, apnsAlertFor, createApnsAlertSender, type ApnsAlert } from '../src/apns.js'
import type { IdentityProvider } from '../src/xcodex-auth.js'
import { ApiError } from '../src/store.js'

let app: ReturnType<typeof createRemoteServer>, base: string, dir: string
const account = 'owner@example.com'
const provider: IdentityProvider = {
  login: async (email, password) => {
    if (password !== 'test-password') throw new ApiError('AUTH_INVALID', 401)
    return { issuer: 'https://xcodex.example', subject: randomUUID(), email, provider: 'local', token: 'upstream-' + email, expiresAt: Date.now() + 3600000 }
  },
  verify: async grant => grant,
}
async function start() {
  app = createRemoteServer({ account, password: 'legacy-password-123', dataFile: join(dir, 'state.json'), publicUrl: 'https://remote.example', authMode: 'xcodex', identityProvider: provider, xcodexCredentialKey: 'a'.repeat(64), logLevel: 'silent' })
  app.server.listen(0, '127.0.0.1'); await once(app.server, 'listening')
  base = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`
}
beforeEach(async () => { dir = mkdtempSync(join(tmpdir(), 'remote-apns-alert-')); await start() })
afterEach(async () => { await app.close(); rmSync(dir, { recursive: true, force: true }) })
async function api(path: string, token?: string, body?: unknown, method = body === undefined ? 'GET' : 'POST') {
  const r = await fetch(base + '/api/v1' + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
  return { status: r.status, data: await r.json() as any }
}
async function login(email = account) {
  const r = await api('/auth/login', undefined, { email, password: 'test-password' })
  expect(r.status).toBe(200)
  return r.data
}
async function device(token: string, role: 'client' | 'host') {
  const d = { deviceId: randomUUID(), identityKey: Buffer.alloc(32, role === 'host' ? 1 : 2).toString('base64url'), name: 'fixture-device', role, platform: 'linux', clientVersion: '0.6.4' }
  const r = await api('/devices/register', token, { v: 1, device: d })
  expect(r.status).toBe(200)
  return { ...d, ...r.data }
}
const registerIos = (ios: Awaited<ReturnType<typeof device>>, apnsToken: string, extra: Record<string, unknown> = {}) =>
  api('/ios/apns/register', ios.accessToken, { apnsToken, environment: 'development', ...extra })
const report = (runRef: string, revision: number, state: string) => ({ runRef, revision, state, occurredAt: 1700000000123 })
/** Let the in-flight push confirmations (promise callbacks scheduled by the report) run. */
const settle = () => new Promise<void>(resolve => { setTimeout(resolve, 0) })

type AlertPush = { deviceToken: string; alert: ApnsAlert }
type Outcome = ApnsResult | undefined
/** Recording sender; `outcomes` are consumed in order, the last one repeating (undefined = accepted). */
function recordingSender(pushes: AlertPush[], outcomes: Outcome[] = []) {
  return (deviceToken: string, alert: ApnsAlert) => {
    pushes.push({ deviceToken, alert })
    const outcome = outcomes[Math.min(pushes.length - 1, outcomes.length - 1)]
    return outcome ?? { outcome: 'accepted' as const }
  }
}

describe('iOS APNs alerts (the device-token channel)', () => {
  it('alerts every iPhone of the Host account on a fresh alert state, without a Live Activity subscription', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const ios1 = await device(accountToken, 'client')
    const ios2 = await device(accountToken, 'client')
    const otherToken = (await login('other@example.com')).token
    const otherHost = await device(otherToken, 'host')
    const otherIos = await device(otherToken, 'client')
    const runRef = randomUUID()

    expect((await registerIos(ios1, 'token-1')).data).toEqual({ registered: true })
    expect((await registerIos(ios2, 'token-2')).data).toEqual({ registered: true })
    expect((await registerIos(otherIos, 'token-other')).data).toEqual({ registered: true })

    const pushes: AlertPush[] = []
    app.store.setIosApnsAlertSender(recordingSender(pushes))

    // running is silent; every later report fans out to the account's iPhones only.
    expect((await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'running'))).data).toEqual({ stored: true })
    expect(pushes).toHaveLength(0)
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 2, 'done'))
    expect(pushes.map(push => push.deviceToken).sort()).toEqual(['token-1', 'token-2'])
    expect(pushes[0]!.alert.title).toBe('Xagent')
    expect(pushes[0]!.alert.body).toBe('任务已完成')
    expect(pushes[0]!.alert.data).toEqual({ hostDeviceId: host.deviceId, runRef, state: 'done', revision: '2', source: 'dsh' })

    // Another account's Host reaches only that account's iPhone.
    await api('/host/liveActivity/state', otherHost.accessToken, report(randomUUID(), 1, 'waiting_approval'))
    expect(pushes).toHaveLength(3)
    expect(pushes[2]!.deviceToken).toBe('token-other')
    expect(pushes[2]!.alert.body).toBe('任务等待你的确认')
  })

  it('does not re-alert the same state, and alerts again after a different state', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const ios = await device(accountToken, 'client')
    const runRef = randomUUID()
    expect((await registerIos(ios, 'token-1')).data).toEqual({ registered: true })

    const pushes: AlertPush[] = []
    app.store.setIosApnsAlertSender(recordingSender(pushes))

    await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'waiting_approval'))
    await settle()
    expect(pushes).toHaveLength(1)
    // A higher revision of the SAME state is not a new transition.
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 2, 'waiting_approval'))
    expect(pushes).toHaveLength(1)
    // running is a silent refresh, but it is remembered as seen …
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 3, 'running'))
    expect(pushes).toHaveLength(1)
    // … so re-entering the alert state alerts again.
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 4, 'waiting_approval'))
    expect(pushes).toHaveLength(2)
  })

  it('a phone that registers while the run is already running is alerted when it finishes', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const ios = await device(accountToken, 'client')
    const runRef = randomUUID()
    const pushes: AlertPush[] = []
    app.store.setIosApnsAlertSender(recordingSender(pushes))

    await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'running'))
    expect((await registerIos(ios, 'token-late')).data).toEqual({ registered: true })
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 2, 'failed'))
    expect(pushes).toHaveLength(1)
    expect(pushes[0]!.alert.body).toBe('任务失败')
  })

  it('respects the phone\'s notification preferences', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const ios = await device(accountToken, 'client')
    const runRef = randomUUID()
    const prefs = { enabled: true, live: true, approval: true, question: true, done: false, failed: true }
    expect((await registerIos(ios, 'token-1', { prefs })).data).toEqual({ registered: true })
    const pushes: AlertPush[] = []
    app.store.setIosApnsAlertSender(recordingSender(pushes))

    await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'done'))
    expect(pushes).toHaveLength(0)
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 2, 'waiting_approval'))
    expect(pushes).toHaveLength(1)
  })

  it('the Host\'s "notify my phone" switch and its event toggles never narrow the account\'s iPhones', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const ios1 = await device(accountToken, 'client')
    const ios2 = await device(accountToken, 'client')
    expect((await registerIos(ios1, 'token-1')).data).toEqual({ registered: true })
    expect((await registerIos(ios2, 'token-2')).data).toEqual({ registered: true })
    const pushes: AlertPush[] = []
    app.store.setIosApnsAlertSender(recordingSender(pushes))

    // The Host names one iPhone only and unticks approvals: both iPhones are still alerted, for
    // a turn the phone did not open and whatever started it.
    expect((await api('/host/notification-preferences', host.accessToken, { enabled: true, deviceIds: [ios1.deviceId], events: { approval: false, question: true, done: true, failed: true } }, 'PUT')).status).toBe(200)
    await api('/host/liveActivity/state', host.accessToken, { ...report(randomUUID(), 1, 'waiting_approval'), initiator: 'local' })
    await api('/host/liveActivity/state', host.accessToken, { ...report(randomUUID(), 1, 'done'), initiator: 'remote' })
    expect(pushes.map(push => push.deviceToken).sort()).toEqual(['token-1', 'token-1', 'token-2', 'token-2'])
  })

  it('an unregistered (dead) token is removed and never pushed again', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const ios = await device(accountToken, 'client')
    const runRef = randomUUID()
    expect((await registerIos(ios, 'dead-token')).data).toEqual({ registered: true })
    const pushes: AlertPush[] = []
    app.store.setIosApnsAlertSender(recordingSender(pushes, [{ outcome: 'unregistered', reason: 'Unregistered' }]))

    await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'done'))
    await settle()
    expect(pushes).toHaveLength(1)
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 2, 'failed'))
    expect(pushes).toHaveLength(1)
    // The registration itself is gone: a later report in a new run finds no token.
    await api('/host/liveActivity/state', host.accessToken, report(randomUUID(), 1, 'done'))
    expect(pushes).toHaveLength(1)
  })

  it('a retryable failure is retried after the backoff and not before', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const ios = await device(accountToken, 'client')
    const runRef = randomUUID()
    expect((await registerIos(ios, 'token-1')).data).toEqual({ registered: true })
    const pushes: AlertPush[] = []
    app.store.setIosApnsAlertSender(recordingSender(pushes, [{ outcome: 'retryable', reason: 'TooManyRequests' }, { outcome: 'accepted' }]))
    const clock = { value: Date.now() }
    app.store.setLiveActivityClock(() => clock.value)

    await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'done'))
    await settle()
    expect(pushes).toHaveLength(1)
    // The first backoff (1s) has not elapsed: nothing is re-sent.
    clock.value += 500
    app.store.tickIosApnsAlerts()
    expect(pushes).toHaveLength(1)
    clock.value += 1_000
    app.store.tickIosApnsAlerts()
    expect(pushes).toHaveLength(2)
    await settle()
    // The retry was accepted: no further push, and the retry state is cleared.
    clock.value += 60_000
    app.store.tickIosApnsAlerts()
    expect(pushes).toHaveLength(2)
  })

  it('a permanent failure is not retried for that state, but a new state still alerts', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const ios = await device(accountToken, 'client')
    const runRef = randomUUID()
    expect((await registerIos(ios, 'token-1')).data).toEqual({ registered: true })
    const pushes: AlertPush[] = []
    app.store.setIosApnsAlertSender(recordingSender(pushes, [{ outcome: 'permanent', reason: 'BadDeviceToken' }]))
    const clock = { value: Date.now() }
    app.store.setLiveActivityClock(() => clock.value)

    await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'done'))
    await settle()
    expect(pushes).toHaveLength(1)
    clock.value += 120_000
    app.store.tickIosApnsAlerts()
    expect(pushes).toHaveLength(1)
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 2, 'failed'))
    expect(pushes).toHaveLength(2)
  })

  it('only clients register, and a stale unregister cannot delete a rotated token', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const ios = await device(accountToken, 'client')
    expect((await api('/ios/apns/register', host.accessToken, { apnsToken: 'h', environment: 'development' })).status).toBe(403)
    expect((await api('/ios/apns/register', ios.accessToken, { apnsToken: 'x' })).status).toBe(400)

    expect((await registerIos(ios, 'new-token')).data).toEqual({ registered: true })
    expect((await api('/ios/apns/unregister', ios.accessToken, { apnsToken: 'old-token' })).data).toEqual({ unregistered: true })

    const pushes: AlertPush[] = []
    app.store.setIosApnsAlertSender(recordingSender(pushes))
    const runRef = randomUUID()
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'done'))
    // The stale unregister did not remove the rotated token.
    expect(pushes.map(push => push.deviceToken)).toEqual(['new-token'])

    expect((await api('/ios/apns/unregister', ios.accessToken, { apnsToken: 'new-token' })).data).toEqual({ unregistered: true })
    await api('/host/liveActivity/state', host.accessToken, report(randomUUID(), 1, 'done'))
    expect(pushes).toHaveLength(1)
  })

  it('the same token moved to another device id does not alert twice', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const ios1 = await device(accountToken, 'client')
    const ios2 = await device(accountToken, 'client')
    expect((await registerIos(ios1, 'shared-token')).data).toEqual({ registered: true })
    expect((await registerIos(ios2, 'shared-token')).data).toEqual({ registered: true })

    const pushes: AlertPush[] = []
    app.store.setIosApnsAlertSender(recordingSender(pushes))
    await api('/host/liveActivity/state', host.accessToken, report(randomUUID(), 1, 'done'))
    expect(pushes).toHaveLength(1)
  })

  it('unbinding the phone removes its registration', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const ios = await device(accountToken, 'client')
    expect((await registerIos(ios, 'token-1')).data).toEqual({ registered: true })
    expect((await api('/devices/self', ios.accessToken, undefined, 'DELETE')).status).toBe(200)

    const pushes: AlertPush[] = []
    app.store.setIosApnsAlertSender(recordingSender(pushes))
    await api('/host/liveActivity/state', host.accessToken, report(randomUUID(), 1, 'done'))
    expect(pushes).toHaveLength(0)
  })

  it('without APNs credentials the tokens are stored but nothing is sent', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const ios = await device(accountToken, 'client')
    expect((await registerIos(ios, 'token-1')).data).toEqual({ registered: true })
    expect((await api('/host/liveActivity/state', host.accessToken, report(randomUUID(), 1, 'done'))).data).toEqual({ stored: true })
  })

  it('forgets a finished run\'s alert history once it is an hour old', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const ios = await device(accountToken, 'client')
    expect((await registerIos(ios, 'token-1')).data).toEqual({ registered: true })
    const pushes: AlertPush[] = []
    app.store.setIosApnsAlertSender(recordingSender(pushes))
    const clock = { value: Date.now() }
    app.store.setLiveActivityClock(() => clock.value)
    // Every report carries the Host's (old) time, so the run is past the prune window.
    const runRef = randomUUID()
    const stale = (revision: number) => ({ ...report(runRef, revision, 'done'), occurredAt: clock.value - 3_600_001 })

    await api('/host/liveActivity/state', host.accessToken, stale(1))
    await settle()
    expect(pushes).toHaveLength(1)
    // Same state, higher revision: not a new transition.
    await api('/host/liveActivity/state', host.accessToken, stale(2))
    expect(pushes).toHaveLength(1)
    // The tick prunes the finished run's row, so its "already seen" history is gone.
    app.store.tickLiveActivityDelivery()
    await api('/host/liveActivity/state', host.accessToken, stale(3))
    expect(pushes).toHaveLength(2)
  })
})

describe('APNs alert wire format', () => {
  const pair = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const config = { teamId: 'TESTTEAM', keyId: 'TESTKEY', bundleId: 'com.example.app', environment: 'development' as const, privateKeyPem: pair.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString() }
  /** Minimal fake http2 session: captures the request on end(), then answers 200. */
  function fakeConnect(captured: { path: string; headers: Record<string, string>; body: Record<string, unknown> }[]) {
    return (authority: string) => {
      let respond: (headers: Record<string, string>) => void = () => undefined
      let data: (chunk: unknown) => void = () => undefined
      let end: () => void = () => undefined
      let requestHeaders: Record<string, string> = {}
      const request = {
        end: (body: string) => {
          captured.push({ path: requestHeaders[':path']!, headers: requestHeaders, body: JSON.parse(body) })
          setImmediate(() => { respond({ ':status': '200' }); data(Buffer.alloc(0)); end() })
        },
        on: (event: string, cb: (...args: unknown[]) => void) => {
          if (event === 'response') respond = cb as (headers: Record<string, string>) => void
          else if (event === 'data') data = cb as (chunk: unknown) => void
          else if (event === 'end') end = cb as () => void
          return request
        },
      }
      return {
        request: (headers: Record<string, string>) => { requestHeaders = headers; return request },
        on: () => undefined,
        close: () => undefined,
      }
    }
  }

  it('posts an alert to the device token with the bare bundle id as topic', async () => {
    const captured: { path: string; headers: Record<string, string>; body: Record<string, unknown> }[] = []
    const sender = createApnsAlertSender(config, fakeConnect(captured) as unknown as typeof import('node:http2').connect, () => 1_700_000_000)
    const alert = apnsAlertFor('run-1', { hostDeviceId: 'h', revision: 2, state: 'waiting_approval', occurredAt: 1700000000456, source: 'codex' })
    expect(await sender('aabb', alert)).toEqual({ outcome: 'accepted' })
    expect(captured).toHaveLength(1)
    expect(captured[0]!.path).toBe('/3/device/aabb')
    expect(captured[0]!.headers['apns-push-type']).toBe('alert')
    expect(captured[0]!.headers['apns-topic']).toBe('com.example.app')
    expect(captured[0]!.headers['apns-expiration']).toBe('1700003600')
    expect(captured[0]!.headers['apns-priority']).toBe('10')
    expect(captured[0]!.headers.authorization).toMatch(/^bearer /)
    expect(captured[0]!.body).toEqual(alertAps(alert))
    expect(alertAps({ title: 'T', body: 'B' })).toEqual({ aps: { alert: { title: 'T', body: 'B' }, sound: 'default' } })
    expect(alert.body).toBe('任务等待你的确认')
    expect(alert.data).toEqual({ hostDeviceId: 'h', runRef: 'run-1', state: 'waiting_approval', revision: '2', source: 'codex' })
  })

  it('a transport failure is retryable', async () => {
    const sender = createApnsAlertSender(config, (() => { throw new Error('socket down') }) as unknown as typeof import('node:http2').connect)
    expect(await sender('aabb', { title: 'Xagent', body: '任务已完成' })).toEqual({ outcome: 'retryable', reason: 'socket down' })
  })

  it('names every alert state', () => {
    const bodies = ['waiting_input', 'done', 'failed'].map(state => apnsAlertFor('r', { hostDeviceId: 'h', revision: 1, state: state as 'done', occurredAt: 1 }).body)
    expect(bodies).toEqual(['任务需要你回答一个问题', '任务已完成', '任务失败'])
  })
})
