import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID, scryptSync } from 'node:crypto'
import { generateKeyPairSync } from 'node:crypto'
import { once } from 'node:events'
import { createRemoteServer } from '../src/server.js'
import { fcmToken, FCM_SCOPE, createFcmSender, FcmTokenCache } from '../src/fcm.js'
import type { IdentityProvider } from '../src/xcodex-auth.js'
import { ApiError } from '../src/store.js'
import type { LiveActivityBinding, LiveActivityRecord } from '../src/store.js'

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
beforeEach(async () => { dir = mkdtempSync(join(tmpdir(), 'remote-fcm-')); await start() })
afterEach(async () => { vi.restoreAllMocks(); await app.close(); rmSync(dir, { recursive: true, force: true }) })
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
const report = (runRef: string, revision: number, state: string) => ({ runRef, revision, state, occurredAt: 1700000000123 })

type IosPush = { binding: LiveActivityBinding; state: LiveActivityRecord; aps: Record<string, unknown> }
type FcmPush = { fcmToken: string; data: Record<string, string> }

/** Recording APNs sender that accepts every push. */
const acceptingApns = (pushes: IosPush[]) => (binding: LiveActivityBinding, state: LiveActivityRecord, aps: Record<string, unknown> = {}) => { pushes.push({ binding, state, aps }); return { outcome: 'accepted' as const } }
/** Recording FCM sender that accepts every push. */
const acceptingFcm = (pushes: FcmPush[]) => (fcmToken: string, data: Record<string, string>) => { pushes.push({ fcmToken, data }); return { outcome: 'accepted' as const } }

describe('Android FCM dual-channel delivery (design section 3.3)', () => {
  it('same Host report reaches iOS APNs and Android FCM independently', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const ios = await device(accountToken, 'client')
    const android = await device(accountToken, 'client')
    const runRef = randomUUID()

    const iosPushes: IosPush[] = []
    const fcmPushes: FcmPush[] = []
    app.store.setLiveActivityPushSender(acceptingApns(iosPushes))
    app.store.setAndroidFcmPushSender(acceptingFcm(fcmPushes))

    // Both phones subscribe: iOS gets the ActivityKit permission, Android registers its token.
    expect((await api('/host/liveActivity/permission', host.accessToken, { runRef, deviceId: ios.deviceId })).data).toEqual({ granted: true })
    expect((await api('/host/liveActivity/permission', host.accessToken, { runRef, deviceId: android.deviceId })).data).toEqual({ granted: true })
    expect((await api('/android/fcm/register', android.accessToken, { fcmToken: 'fcm-token-1' })).data).toEqual({ registered: true })
    expect((await api('/ios/liveActivity/register', ios.accessToken, { runRef, iosDeviceId: ios.deviceId, activityId: 'act-1', pushToken: 'token-1', environment: 'production' })).data).toEqual({ bound: true })

    // Host reports once. Both channels fan out.
    expect((await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'running'))).data).toEqual({ stored: true })
    expect(iosPushes).toHaveLength(1)
    expect(fcmPushes).toHaveLength(1)
    expect(iosPushes[0]!.state.state).toBe('running')
    expect(fcmPushes[0]!.data.state).toBe('running')
    expect(fcmPushes[0]!.data.runRef).toBe(runRef)
    expect(fcmPushes[0]!.data.source).toBe('dsh')
    expect(fcmPushes[0]!.fcmToken).toBe('fcm-token-1')
    // iOS push goes through the binding path (aps content-state), FCM goes through data path.
    expect(iosPushes[0]!.aps['event']).toBe('update')
    expect(iosPushes[0]!.aps['content-state']).toBeDefined()
    expect(fcmPushes[0]!.data.alert).toBe('0') // running is silent
  })

  it('waiting_approval: first transition alerts, subsequent same-state revisions are silent, re-entry after running re-alerts', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const android = await device(accountToken, 'client')
    const runRef = randomUUID()

    const fcmPushes: FcmPush[] = []
    app.store.setAndroidFcmPushSender(acceptingFcm(fcmPushes))

    expect((await api('/host/liveActivity/permission', host.accessToken, { runRef, deviceId: android.deviceId })).data).toEqual({ granted: true })
    expect((await api('/android/fcm/register', android.accessToken, { fcmToken: 'fcm-1' })).data).toEqual({ registered: true })

    // Turn starts: running, silent.
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'running'))
    expect(fcmPushes.at(-1)?.data.state).toBe('running')
    expect(fcmPushes.at(-1)?.data.alert).toBe('0')

    // Approval pending: first entry → alert = 1.
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 2, 'waiting_approval'))
    expect(fcmPushes.at(-1)?.data.state).toBe('waiting_approval')
    expect(fcmPushes.at(-1)?.data.alert).toBe('1')

    // Same state, new revision (e.g. the approval prompt content changed) → still silent.
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 3, 'waiting_approval'))
    expect(fcmPushes.at(-1)?.data.state).toBe('waiting_approval')
    expect(fcmPushes.at(-1)?.data.alert).toBe('0')

    // Approval resolved, back to running → silent.
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 4, 'running'))
    expect(fcmPushes.at(-1)?.data.alert).toBe('0')

    // A second approval comes in → fresh transition → alert = 1 again.
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 5, 'waiting_approval'))
    expect(fcmPushes.at(-1)?.data.alert).toBe('1')
  })

  it('a second Android phone without a permission for this run receives no push', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const androidA = await device(accountToken, 'client')
    const androidB = await device(accountToken, 'client')
    const runRef = randomUUID()

    const fcmPushes: FcmPush[] = []
    app.store.setAndroidFcmPushSender(acceptingFcm(fcmPushes))

    // Only A registers a permission and token. B registers a token but never tracks.
    expect((await api('/host/liveActivity/permission', host.accessToken, { runRef, deviceId: androidA.deviceId })).data).toEqual({ granted: true })
    await api('/android/fcm/register', androidA.accessToken, { fcmToken: 'token-A' })
    await api('/android/fcm/register', androidB.accessToken, { fcmToken: 'token-B' })

    await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'running'))
    expect(fcmPushes).toHaveLength(1)
    expect(fcmPushes[0]!.fcmToken).toBe('token-A')
  })

  it('the Host\'s "notify my phone" switch alerts a chosen phone that never tracked the run, whatever started it', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const androidA = await device(accountToken, 'client')
    const androidB = await device(accountToken, 'client')
    await api('/android/fcm/register', androidA.accessToken, { fcmToken: 'token-A' })
    await api('/android/fcm/register', androidB.accessToken, { fcmToken: 'token-B' })

    const fcmPushes: FcmPush[] = []
    app.store.setAndroidFcmPushSender(acceptingFcm(fcmPushes))
    const save = (body: unknown) => api('/host/notification-preferences', host.accessToken, body, 'PUT')

    // Switch off: nobody tracks the run, so nobody is told.
    await api('/host/liveActivity/state', host.accessToken, report(randomUUID(), 1, 'waiting_approval'))
    expect(fcmPushes).toHaveLength(0)

    expect((await save({ enabled: true, deviceIds: [androidA.deviceId] })).data).toEqual({
      enabled: true, events: { approval: true, question: true, done: true, failed: true }, devices: [{ deviceId: androidA.deviceId, platform: 'android', pushReady: true }],
    })
    expect((await api('/host/notification-preferences', host.accessToken)).data.enabled).toBe(true)

    // running stays silent; the four alert states reach A, and only A.
    await api('/host/liveActivity/state', host.accessToken, report(randomUUID(), 1, 'running'))
    expect(fcmPushes).toHaveLength(0)
    await api('/host/liveActivity/state', host.accessToken, report(randomUUID(), 1, 'waiting_approval'))
    await api('/host/liveActivity/state', host.accessToken, report(randomUUID(), 1, 'waiting_input'))
    await api('/host/liveActivity/state', host.accessToken, report(randomUUID(), 1, 'done'))
    await api('/host/liveActivity/state', host.accessToken, report(randomUUID(), 1, 'failed'))
    expect(fcmPushes.map(push => [push.fcmToken, push.data.state, push.data.alert])).toEqual([
      ['token-A', 'waiting_approval', '1'], ['token-A', 'waiting_input', '1'], ['token-A', 'done', '1'], ['token-A', 'failed', '1'],
    ])

    // The origin of the turn does not matter: a turn started from another phone still alerts A.
    await api('/host/liveActivity/state', host.accessToken, { ...report(randomUUID(), 1, 'waiting_approval'), initiator: 'remote' })
    expect(fcmPushes.at(-1)).toMatchObject({ fcmToken: 'token-A', data: { state: 'waiting_approval', alert: '1' } })
    expect(fcmPushes).toHaveLength(5)

    // An unticked event is not sent to the chosen phone; a ticked one still is.
    expect((await save({ enabled: true, deviceIds: [androidA.deviceId], events: { approval: false, question: true, done: true, failed: true } })).status).toBe(200)
    await api('/host/liveActivity/state', host.accessToken, report(randomUUID(), 1, 'waiting_approval'))
    expect(fcmPushes).toHaveLength(5)
    await api('/host/liveActivity/state', host.accessToken, report(randomUUID(), 1, 'waiting_input'))
    expect(fcmPushes).toHaveLength(6)

    // Switched back off: the chosen phone is no longer told.
    expect((await save({ enabled: false, deviceIds: [androidA.deviceId] })).status).toBe(200)
    await api('/host/liveActivity/state', host.accessToken, report(randomUUID(), 1, 'done'))
    expect(fcmPushes).toHaveLength(6)
  })

  it('the preference route is Host-only and rejects other accounts\' phones; a phone without a push token is stored as not ready', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const client = await device(accountToken, 'client')
    const noToken = await device(accountToken, 'client')
    const otherToken = (await login('other@example.com')).token
    const otherAndroid = await device(otherToken, 'client')
    const otherHost = await device(otherToken, 'host')
    await api('/android/fcm/register', otherAndroid.accessToken, { fcmToken: 'token-other' })
    const path = '/host/notification-preferences'

    expect((await api(path)).status).toBe(401)
    expect((await api(path, client.accessToken)).status).toBe(403)
    expect((await api(path, client.accessToken, { enabled: true, deviceIds: [] }, 'PUT')).status).toBe(403)
    expect((await api(path, host.accessToken, { enabled: true, deviceIds: [otherAndroid.deviceId] }, 'PUT')).status).toBe(403)
    expect((await api(path, host.accessToken, { enabled: true, deviceIds: [randomUUID()] }, 'PUT')).status).toBe(403)
    expect((await api(path, host.accessToken, { enabled: 'yes', deviceIds: [] }, 'PUT')).status).toBe(400)
    expect((await api(path, host.accessToken, { enabled: true, deviceIds: [], extra: 1 }, 'PUT')).status).toBe(400)

    // A rejected write leaves the preference unset.
    expect((await api(path, host.accessToken)).data).toEqual({ enabled: false, events: { approval: true, question: true, done: true, failed: true }, devices: [] })
    // Another account's Host keeps its own preference.
    expect((await api(path, otherHost.accessToken)).data.enabled).toBe(false)

    // This account's phone that has not registered a push token can be chosen; it is reported
    // as not ready so the panel can say it will not receive anything yet.
    const saved = await api(path, host.accessToken, { enabled: true, deviceIds: [noToken.deviceId] }, 'PUT')
    expect(saved.status).toBe(200)
    expect(saved.data.devices).toEqual([{ deviceId: noToken.deviceId, platform: 'android', pushReady: false }])
    await api('/android/fcm/register', noToken.accessToken, { fcmToken: 'token-late' })
    expect((await api(path, host.accessToken)).data.devices).toEqual([{ deviceId: noToken.deviceId, platform: 'android', pushReady: true }])
  })

  it('a previously chosen phone whose push registration is gone is dropped instead of failing the save', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const keeper = await device(accountToken, 'client')
    const signedOut = await device(accountToken, 'client')
    const removed = await device(accountToken, 'client')
    const otherToken = (await login('other@example.com')).token
    const foreign = await device(otherToken, 'client')
    await api('/android/fcm/register', keeper.accessToken, { fcmToken: 'token-keeper' })
    await api('/android/fcm/register', signedOut.accessToken, { fcmToken: 'token-out' })
    await api('/android/fcm/register', removed.accessToken, { fcmToken: 'token-removed' })
    await api('/android/fcm/register', foreign.accessToken, { fcmToken: 'token-foreign' })
    const path = '/host/notification-preferences'
    const oldList = [keeper.deviceId, signedOut.deviceId, removed.deviceId]
    expect((await api(path, host.accessToken, { enabled: true, deviceIds: oldList }, 'PUT')).status).toBe(200)

    // One phone signs out of notifications, another is removed from the account.
    await api('/android/fcm/unregister', signedOut.accessToken, {})
    expect((await api('/devices/' + removed.deviceId, keeper.accessToken, undefined, 'DELETE')).status).toBe(200)

    // The plugin re-sends the whole saved list: the save goes through and the dead choices are gone.
    const saved = await api(path, host.accessToken, { enabled: true, deviceIds: oldList, events: { approval: false, question: true, done: true, failed: true } }, 'PUT')
    expect(saved.status).toBe(200)
    expect(saved.data).toEqual({ enabled: true, events: { approval: false, question: true, done: true, failed: true }, devices: [
      { deviceId: keeper.deviceId, platform: 'android', pushReady: true }, { deviceId: signedOut.deviceId, platform: 'android', pushReady: false },
    ] })
    expect((await api(path, host.accessToken)).data.devices).toHaveLength(2)

    // Another account's phone is still refused and leaves the saved list untouched.
    expect((await api(path, host.accessToken, { enabled: true, deviceIds: [keeper.deviceId, foreign.deviceId] }, 'PUT')).status).toBe(403)
    expect((await api(path, host.accessToken)).data.devices.map((d: { deviceId: string }) => d.deviceId)).toEqual([keeper.deviceId, signedOut.deviceId])
  })

  it('cross-Host forged runRef returns 409 RUN_NOT_OWNED_BY_HOST', async () => {
    const accountToken = (await login()).token
    const hostA = await device(accountToken, 'host')
    const hostB = await device(accountToken, 'host')
    const runRef = randomUUID()
    const android = await device(accountToken, 'client')

    const fcmPushes: FcmPush[] = []
    app.store.setAndroidFcmPushSender(acceptingFcm(fcmPushes))

    // Host A owns the run.
    expect((await api('/host/liveActivity/state', hostA.accessToken, report(runRef, 1, 'running'))).data).toEqual({ stored: true })
    // Host B tries to report on the same runRef.
    expect((await api('/host/liveActivity/state', hostB.accessToken, report(runRef, 1, 'running'))).status).toBe(409)
    // Host B tries to register a permission on the same runRef.
    expect((await api('/host/liveActivity/permission', hostB.accessToken, { runRef, deviceId: android.deviceId })).status).toBe(409)
  })

  it('FCM 429 retry: the same revision is not re-pushed until the backoff elapses', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const android = await device(accountToken, 'client')
    const runRef = randomUUID()

    const fcmPushes: FcmPush[] = []
    // The sender reports retryable (429). The store sets nextRetryAt and retryCount.
    app.store.setAndroidFcmPushSender((token, data) => {
      fcmPushes.push({ fcmToken: token, data })
      return { outcome: 'retryable' as const, reason: '429' }
    })

    expect((await api('/host/liveActivity/permission', host.accessToken, { runRef, deviceId: android.deviceId })).data).toEqual({ granted: true })
    await api('/android/fcm/register', android.accessToken, { fcmToken: 'token-429' })
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'running'))
    // The initial push is made and marked in-flight.
    expect(fcmPushes).toHaveLength(1)
    // The delivery has a pendingRevision and nextRetryAt set; a concurrent report of the same
    // revision does not double-push.
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'running'))
    expect(fcmPushes).toHaveLength(1)
    // After the backoff elapses the tick re-drives the same revision.
    const clock = { value: Date.now() + 2_000 }
    app.store.setLiveActivityClock(() => clock.value)
    app.store.tickAndroidFcmDelivery()
    expect(fcmPushes).toHaveLength(2)
  })

  it('FCM 404 UNREGISTERED: the dead token is removed and no further pushes are made', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const android = await device(accountToken, 'client')
    const runRef = randomUUID()

    const fcmPushes: FcmPush[] = []
    app.store.setAndroidFcmPushSender((token, data) => {
      fcmPushes.push({ fcmToken: token, data })
      return { outcome: 'unregistered' as const, reason: 'UNREGISTERED' }
    })

    expect((await api('/host/liveActivity/permission', host.accessToken, { runRef, deviceId: android.deviceId })).data).toEqual({ granted: true })
    await api('/android/fcm/register', android.accessToken, { fcmToken: 'dead-token' })
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'running'))
    expect(fcmPushes).toHaveLength(1)
    // The dead token is gone; the permission still exists but the device is unregistered.
    // A newer revision is stored but the fan-out finds no token and pushes nothing.
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 2, 'waiting_approval'))
    expect(fcmPushes).toHaveLength(1)
  })

  it('DELETE /devices/self stops all FCM pushes for the device', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const android = await device(accountToken, 'client')
    const runRef = randomUUID()

    const fcmPushes: FcmPush[] = []
    app.store.setAndroidFcmPushSender(acceptingFcm(fcmPushes))

    expect((await api('/host/liveActivity/permission', host.accessToken, { runRef, deviceId: android.deviceId })).data).toEqual({ granted: true })
    await api('/android/fcm/register', android.accessToken, { fcmToken: 'token-1' })
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'running'))
    expect(fcmPushes).toHaveLength(1)

    // Unbind the device.
    expect((await api('/devices/self', android.accessToken, undefined, 'DELETE')).data).toEqual({ status: 'revoked' })
    // A later report no longer pushes to the unbound device.
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 2, 'waiting_approval'))
    expect(fcmPushes).toHaveLength(1)
  })

  it('dataFile without android fields loads and does not lose existing iOS or user data', async () => {
    const { Store } = await import('../src/store.js')
    const { writeFileSync } = await import('node:fs')
    // A v2 dataFile that has an iOS binding and a legacy user but no android fields.
    const salt = 'testsalt123'
    const verifier = scryptSync('legacy-password-123', salt, 32).toString('hex')
    // The legacy user id is 'legacy:' + sha256(account).hex — the store derives the same value
    // on load and requires it to be present in users.
    const { createHash } = await import('node:crypto')
    const legacyUserId = 'legacy:' + createHash('sha256').update(account).digest('hex')
    const legacyState = {
      version: 2,
      users: { [legacyUserId]: { account, provider: 'legacy' } },
      account, salt, verifier, devices: {}, tokens: {},
      liveActivity: {}, liveActivityPermissions: {},
      liveActivityBindings: {
        'host-1|r-1|ios-1|act-1': {
          hostDeviceId: 'host-1', runRef: 'r-1', iosDeviceId: 'ios-1', activityId: 'act-1',
          pushToken: 't', environment: 'production', revision: 0,
        },
      },
    }
    writeFileSync(join(dir, 'legacy.json'), JSON.stringify(legacyState), { mode: 0o600 })
    const store = new Store(join(dir, 'legacy.json'), account, 'legacy-password-123')
    // The existing iOS binding survived the load.
    expect(store.liveActivityBindingsFor('host-1', 'r-1')).toHaveLength(1)
    // The missing android fields default to empty tables — a fresh report + register works.
    const fcmPushes: FcmPush[] = []
    store.setAndroidFcmPushSender(acceptingFcm(fcmPushes))
    store.registerLiveActivityPermission('host-1', { runRef: 'r-1', deviceId: 'android-1' })
    store.registerAndroidFcmDevice(store.legacyUserId, 'android-1', { fcmToken: 't-1' })
    store.reportLiveActivity('host-1', { runRef: 'r-1', revision: 1, state: 'running', occurredAt: 1700000000123 })
    expect(fcmPushes).toHaveLength(1)
    expect(fcmPushes[0]!.data.state).toBe('running')
  })
})

describe('fcmToken: the RS256 JWT must request the FCM scope', () => {
  it('the payload carries scope = FCM_SCOPE (Google rejects 400 invalid_scope without it)', () => {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
    const config = {
      projectId: 'test-project',
      clientEmail: 'svc@test-project.iam.gserviceaccount.com',
      privateKeyPem: privateKey.export({ type: 'pkcs1', format: 'pem' }) as string,
    }
    const jwt = fcmToken(config, 1_000_000)
    const payload = JSON.parse(Buffer.from(jwt.split('.')[1]!, 'base64url').toString())
    expect(payload.scope).toBe(FCM_SCOPE)
  })

  it('aud is the tokenUrl and iss is the service-account email', () => {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
    const config = {
      projectId: 'test-project',
      clientEmail: 'svc@test-project.iam.gserviceaccount.com',
      privateKeyPem: privateKey.export({ type: 'pkcs1', format: 'pem' }) as string,
      tokenUrl: 'https://oauth2.googleapis.com/token',
    }
    const jwt = fcmToken(config, 1_000_000)
    const payload = JSON.parse(Buffer.from(jwt.split('.')[1]!, 'base64url').toString())
    expect(payload.iss).toBe(config.clientEmail)
    expect(payload.aud).toBe('https://oauth2.googleapis.com/token')
  })
})

describe('createFcmSender: classify token-exchange failures', () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const config = {
    projectId: 'test-project',
    clientEmail: 'svc@test-project.iam.gserviceaccount.com',
    privateKeyPem: privateKey.export({ type: 'pkcs1', format: 'pem' }) as string,
  }
  const fakeFetch = (status: number) => async () => new Response('{}', { status })

  it('a 4xx token exchange is permanent, not a forever retry', async () => {
    // A missing-scope / bad-key 400 must stop the retry loop, not mask it.
    const sender = createFcmSender(config, new FcmTokenCache(), fakeFetch(400))
    expect(await sender('fcm-token', { runRef: 'r', state: 'running', alert: '0' })).toEqual({ outcome: 'permanent', reason: 'token-exchange-400' })
  })

  it('a 429 token exchange is retryable', async () => {
    const sender = createFcmSender(config, new FcmTokenCache(), fakeFetch(429))
    expect(await sender('fcm-token', { runRef: 'r', state: 'running', alert: '0' })).toEqual({ outcome: 'retryable', reason: 'token-exchange-429' })
  })

  it('a 5xx token exchange is retryable', async () => {
    const sender = createFcmSender(config, new FcmTokenCache(), fakeFetch(500))
    expect(await sender('fcm-token', { runRef: 'r', state: 'running', alert: '0' })).toEqual({ outcome: 'retryable', reason: 'token-exchange-500' })
  })
})
