import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createVerify, generateKeyPairSync, randomUUID } from 'node:crypto'
import { Buffer as NodeBuffer } from 'node:buffer'

/** Encode the raw 64-byte R||S bytes a JWT ES256 signature carries into the DER form Node's
 *  `createVerify().verify()` expects. Mirrors what Apple's JWT decoder does on receipt. */
function rawToDer(raw: NodeBuffer): NodeBuffer {
  const toDerInteger = (value: NodeBuffer): NodeBuffer => {
    // Strip leading zeros, then re-add a 0x00 when the high bit is set.
    let start = 0
    while (start < value.length - 1 && value[start] === 0x00) start += 1
    const trimmed = value.subarray(start)
    const needsPadding = (trimmed[0]! & 0x80) !== 0
    return needsPadding ? NodeBuffer.concat([NodeBuffer.from([0x00]), trimmed]) : trimmed
  }
  const r = toDerInteger(raw.subarray(0, 32))
  const s = toDerInteger(raw.subarray(32, 64))
  const body = NodeBuffer.concat([NodeBuffer.from([0x02, r.length]), r, NodeBuffer.from([0x02, s.length]), s])
  return NodeBuffer.concat([NodeBuffer.from([0x30, body.length]), body])
}
import { once } from 'node:events'
import { createRemoteServer } from '../src/server.js'
import type { IdentityProvider } from '../src/xcodex-auth.js'
import { ApiError, type Store } from '../src/store.js'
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
beforeEach(async () => { dir = mkdtempSync(join(tmpdir(), 'remote-live-delivery-')); await start() })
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

type Push = { binding: LiveActivityBinding; state: LiveActivityRecord }

/** A sender that records pushes and reports an APNs acceptance, advancing the delivered revision. */
const acceptingSender = (pushes: Push[]) => (binding: LiveActivityBinding, state: LiveActivityRecord) => { pushes.push({ binding, state }); return true }

describe('live activity delivery (protocol sections 3.3, 3.4)', () => {
  it('delivers the current state to a phone that registers after the Host has already reported', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const ios = await device(accountToken, 'client')
    const runRef = randomUUID()
    // The Host reports first, with no bindings registered yet.
    expect((await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'running'))).data).toEqual({ stored: true })
    // A recording sender captures the catch-up push when the phone registers later.
    const pushes: Push[] = []
    app.store.setLiveActivityPushSender(acceptingSender(pushes))
    // The phone obtains the Host's permission (via its own trackLiveActivity path, which
    // registers the permission on the Server).
    expect((await api('/host/liveActivity/permission', host.accessToken, { runRef, deviceId: ios.deviceId })).data).toEqual({ granted: true })
    // The phone registers its activity token. This must catch it up with revision 1.
    expect((await api('/ios/liveActivity/register', ios.accessToken, { runRef, activityId: 'act-1', pushToken: 'token-1', environment: 'development' })).data).toEqual({ bound: true })
    expect(pushes).toHaveLength(1)
    expect(pushes[0].binding.iosDeviceId).toBe(ios.deviceId)
    expect(pushes[0].state.state).toBe('running')
    expect(pushes[0].state.revision).toBe(1)
    // A no-change report must not re-push.
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'running'))
    expect(pushes).toHaveLength(1)
    // A newer revision does push.
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 2, 'waiting_approval'))
    expect(pushes).toHaveLength(2)
    expect(pushes[1].state.state).toBe('waiting_approval')
  })
  it('keeps two phones on the same runRef from overwriting each other', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const iosA = await device(accountToken, 'client')
    const iosB = await device(accountToken, 'client')
    const runRef = randomUUID()
    const pushes: Push[] = []
    app.store.setLiveActivityPushSender(acceptingSender(pushes))
    for (const ios of [iosA, iosB]) {
      expect((await api('/host/liveActivity/permission', host.accessToken, { runRef, deviceId: ios.deviceId })).data).toEqual({ granted: true })
    }
    // A registers first and catches up to revision 1.
    expect((await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'running'))).data).toEqual({ stored: true })
    expect((await api('/ios/liveActivity/register', iosA.accessToken, { runRef, activityId: 'act-A', pushToken: 'token-A', environment: 'development' })).data).toEqual({ bound: true })
    // B registers after; it must not disturb A's binding, and both catch up.
    expect((await api('/ios/liveActivity/register', iosB.accessToken, { runRef, activityId: 'act-B', pushToken: 'token-B', environment: 'development' })).data).toEqual({ bound: true })
    expect(pushes.map(p => p.binding.iosDeviceId).sort()).toEqual([iosA.deviceId, iosB.deviceId].sort())
    // A newer revision reaches both phones.
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 2, 'done'))
    expect(pushes).toHaveLength(4)
    const byA = pushes.filter(p => p.binding.iosDeviceId === iosA.deviceId)
    const byB = pushes.filter(p => p.binding.iosDeviceId === iosB.deviceId)
    expect(byA).toHaveLength(2)
    expect(byB).toHaveLength(2)
    expect(byA.at(-1)?.state.state).toBe('done')
    expect(byB.at(-1)?.state.state).toBe('done')
  })
  it('does not delete a rotated binding when a late revocation of the old token arrives', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const ios = await device(accountToken, 'client')
    const runRef = randomUUID()
    expect((await api('/host/liveActivity/permission', host.accessToken, { runRef, deviceId: ios.deviceId })).data).toEqual({ granted: true })
    expect((await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'running'))).data).toEqual({ stored: true })
    expect((await api('/ios/liveActivity/register', ios.accessToken, { runRef, activityId: 'act-1', pushToken: 'token-OLD', environment: 'development' })).data).toEqual({ bound: true })
    // The phone rotates its token: a new binding with a new token replaces the old one.
    expect((await api('/ios/liveActivity/register', ios.accessToken, { runRef, activityId: 'act-1', pushToken: 'token-NEW', environment: 'development' })).data).toEqual({ bound: true })
    expect(app.store.liveActivityBindingsFor(host.deviceId, runRef).map(b => b.pushToken)).toContain('token-NEW')
    // A late revocation of the OLD token finds no matching binding (already replaced) and
    // must not remove the NEW binding; it reports revoked:false because nothing matched.
    expect((await api('/ios/liveActivity/rotate', ios.accessToken, { runRef, pushToken: 'token-OLD' })).data).toEqual({ revoked: false })
    const remaining = app.store.liveActivityBindingsFor(host.deviceId, runRef)
    expect(remaining.map(b => b.pushToken)).toContain('token-NEW')
    expect(remaining.some(b => b.pushToken === 'token-OLD')).toBe(false)
  })
  it('advances the delivered revision only after a failed push is retried and accepted', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const ios = await device(accountToken, 'client')
    const runRef = randomUUID()
    const flush = () => new Promise(resolve => setImmediate(resolve))
    const pushed: Push[] = []
    // Verdict sequence: accept (register catch-up of rev 1), reject (first push of rev 2),
    // accept (retry of rev 2). A retryable failure must hold the pending revision; only the
    // accepted retry advances the delivered revision.
    let attempts = 0
    app.store.setLiveActivityPushSender((binding, state) => { const ok = attempts !== 1; attempts++; pushed.push({ binding, state }); return ok })
    // The Host reports revision 1 before the phone registers (no binding yet, so no push).
    expect((await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'running'))).data).toEqual({ stored: true })
    expect((await api('/host/liveActivity/permission', host.accessToken, { runRef, deviceId: ios.deviceId })).data).toEqual({ granted: true })
    // The phone registers; the catch-up delivers revision 1 and APNs accepts it.
    expect((await api('/ios/liveActivity/register', ios.accessToken, { runRef, activityId: 'act-1', pushToken: 'token-1', environment: 'development' })).data).toEqual({ bound: true })
    await flush()
    let binding = app.store.liveActivityBindingsFor(host.deviceId, runRef)[0]!
    expect(binding.revision).toBe(1)
    expect(pushed).toHaveLength(1)
    expect(pushed[0].state.state).toBe('running')
    // The first push of revision 2 (waiting_approval) fails; the delivered revision must NOT
    // advance, and the binding stays pending for a later retry.
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 2, 'waiting_approval'))
    await flush()
    binding = app.store.liveActivityBindingsFor(host.deviceId, runRef)[0]!
    expect(binding.revision).toBe(1)
    expect(binding.pendingRevision).toBe(2)
    expect(pushed).toHaveLength(2)
    expect(pushed[1].state.state).toBe('waiting_approval')
    // Retry the pending push; APNs accepts this time and only now does the revision advance.
    app.store.redeliverPendingLiveActivity(host.deviceId, runRef)
    await flush()
    binding = app.store.liveActivityBindingsFor(host.deviceId, runRef)[0]!
    expect(binding.revision).toBe(2)
    expect(binding.pendingRevision).toBeUndefined()
    expect(pushed).toHaveLength(3)
    // A repeat of the same revision must not re-push — the delivered revision is already current.
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 2, 'waiting_approval'))
    await flush()
    expect(binding.revision).toBe(2)
    expect(pushed).toHaveLength(3)
  })
  it('stops delivery after the device unbinds', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const ios = await device(accountToken, 'client')
    const runRef = randomUUID()
    const pushes: Push[] = []
    app.store.setLiveActivityPushSender(acceptingSender(pushes))
    expect((await api('/host/liveActivity/permission', host.accessToken, { runRef, deviceId: ios.deviceId })).data).toEqual({ granted: true })
    expect((await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'running'))).data).toEqual({ stored: true })
    expect((await api('/ios/liveActivity/register', ios.accessToken, { runRef, activityId: 'act-1', pushToken: 'token-1', environment: 'development' })).data).toEqual({ bound: true })
    expect(pushes).toHaveLength(1)
    // The phone ends its subscription by unbinding.
    expect((await api('/ios/liveActivity/end', ios.accessToken, { runRef, activityId: 'act-1', reason: 'unbound' })).data).toEqual({ ended: true })
    expect(app.store.liveActivityBindingsFor(host.deviceId, runRef)).toHaveLength(0)
    expect(app.store.hostForPermission(runRef, ios.deviceId)).toBeUndefined()
    // A subsequent report must not reach the unbound phone.
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 2, 'done'))
    expect(pushes).toHaveLength(1)
  })
})

describe('live activity APNs encoding', () => {
  it('encodes a content-state with exactly the three keys and no runRef in the push body', async () => {
    const { liveActivityAps, createApnsSender } = await import('../src/apns.js')
    const { LIVE_ACTIVITY_CONTENT_STATE_KEYS } = await import('@dsh-remote/protocol')
    // Direct aps encoder: an update has no stale-date; a terminal state gets an end + stale-date.
    const runningAps = liveActivityAps({ hostDeviceId: 'h', revision: 1, state: 'running', occurredAt: 1700000000123 })
    expect(runningAps['event']).toBe('update')
    expect('stale-date' in runningAps).toBe(false)
    expect(Object.keys(runningAps['content-state'] as object).sort()).toEqual([...LIVE_ACTIVITY_CONTENT_STATE_KEYS].sort())
    const doneAps = liveActivityAps({ hostDeviceId: 'h', revision: 4, state: 'done', occurredAt: 1700000060000 })
    expect(doneAps['event']).toBe('end')
    expect(doneAps['stale-date']).toBe(1700000060)
    // The sender's on-the-wire body: capture what fetch actually receives and assert the
    // mutable content-state is exactly the three keys — runRef is NOT in the body.
    const pair = generateKeyPairSync('ec', { namedCurve: 'P-256' })
    const captured: { url: string; headers: Record<string, string>; body: Record<string, unknown> }[] = []
    const config = {
      teamId: 'TESTTEAM', keyId: 'TESTKEY', subject: 'x', bundleId: 'com.example.app',
      environment: 'development',
      // A real P-256 private key so the sender's ES256 token signs without error — the test
      // asserts the content-state keys, but the sender still mints a token on the way.
      privateKeyPem: pair.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
      host: 'api.sandbox.push.apple.com',
    }
    const fetchImplementation = (async (url: string, init?: RequestInit) => {
      captured.push({ url: String(url), headers: (init?.headers ?? {}) as Record<string, string>, body: JSON.parse(String(init?.body)) })
      return new Response(null, { status: 200 })
    }) as unknown as typeof fetch
    const sender = createApnsSender(config, fetchImplementation)
    const accepted = await sender({ hostDeviceId: 'h', runRef: 'run-1', iosDeviceId: 'ios-1', activityId: 'act-1', pushToken: 'token-1', environment: 'development', revision: 1 },
      { hostDeviceId: 'h', revision: 2, state: 'waiting_approval', occurredAt: 1700000000456 })
    expect(accepted).toBe(true)
    expect(captured).toHaveLength(1)
    expect(captured[0]!.url).toBe('https://api.sandbox.push.apple.com/3/device/token-1')
    expect(captured[0]!.headers['apns-push-type']).toBe('liveactivity')
    expect(captured[0]!.headers['apns-topic']).toBe('com.example.app.push-type.liveactivity')
    // The bearer must be a valid ES256 JWT: the raw R||S signature is exactly 64 bytes and
    // verifies with the public key under SHA-256. This locks down both the digest name and the
    // DER→raw conversion, which would otherwise silently sign the wrong bytes.
    const token = captured[0]!.headers.authorization!.slice('bearer '.length)
    const [header, payload, signature] = token.split('.')!
    const rawSignature = Buffer.from(signature, 'base64url')
    expect(rawSignature).toHaveLength(64) // 32-byte R || 32-byte S
    expect(createVerify('sha256').update(`${header}.${payload}`).verify(pair.publicKey, rawToDer(rawSignature))).toBe(true)
    const decodedHeader = JSON.parse(Buffer.from(header, 'base64url').toString()) as Record<string, string>
    expect(decodedHeader.alg).toBe('ES256')
    const decodedPayload = JSON.parse(Buffer.from(payload, 'base64url').toString()) as Record<string, string>
    expect(decodedPayload.iss).toBe('TESTTEAM')
    expect(decodedPayload.aud).toBe('apns')
    const wire = captured[0]!.body.aps as Record<string, unknown>
    const cs = wire['content-state'] as Record<string, unknown>
    // Exactly the three keys, in the mutable push body; runRef is deliberately absent.
    expect(Object.keys(cs).sort()).toEqual([...LIVE_ACTIVITY_CONTENT_STATE_KEYS].sort())
    expect('runRef' in cs).toBe(false)
    expect(cs.state).toBe('waiting_approval')
    expect(cs.revision).toBe(2)
    expect(cs.occurredAt).toBe(1700000000456)
    expect(wire.event).toBe('update')
    expect(wire.timestamp).toBe(Math.floor(1700000000456 / 1000))
  })
})

describe('live activity content-state fixture', () => {
  it('round-trips the three-field content-state (no runRef in the push body)', async () => {
    const { liveActivityContentStateSchema, LIVE_ACTIVITY_CONTENT_STATE_KEYS } = await import('@dsh-remote/protocol')
    const fixture = await import('../../../fixtures/protocol/v1/live-activity/content-state.json', { assert: { type: 'json' } }).then(m => (m.default ?? m))
    const running = fixture.cases.find((c: any) => c.name === 'running-update')!
    const decoded = liveActivityContentStateSchema.parse(running.aps['content-state'])
    // The mutable push body is exactly state/revision/occurredAt — runRef lives in the immutable
    // ActivityAttributes, not here. The decoded keys must match the declared key set verbatim.
    expect(Object.keys(decoded).sort()).toEqual([...LIVE_ACTIVITY_CONTENT_STATE_KEYS].sort())
    expect('runRef' in decoded).toBe(false)
    expect(decoded.state).toBe('running')
    expect(decoded.revision).toBe(1)
    expect(decoded.occurredAt).toBe(1700000000123)
    const done = fixture.cases.find((c: any) => c.name === 'done-end')!
    const decodedDone = liveActivityContentStateSchema.parse(done.aps['content-state'])
    expect(Object.keys(decodedDone).sort()).toEqual([...LIVE_ACTIVITY_CONTENT_STATE_KEYS].sort())
    expect(decodedDone.state).toBe('done')
    expect(decodedDone.revision).toBe(4)
    // runRef round-trips through the immutable attributes block, which the iOS app matches by
    // activityId. The Server encoding test and the Swift decode test share this fixture verbatim.
    expect(done.attributes.runRef).toBe('9f1c2e4d-6a3b-4c5d-8e7f-1a2b3c4d5e6f')
  })
})
