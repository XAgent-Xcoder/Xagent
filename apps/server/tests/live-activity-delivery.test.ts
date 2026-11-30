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
import { TERMINAL_STATES } from '../src/apns.js'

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

type Push = { binding: LiveActivityBinding; state: LiveActivityRecord; aps: Record<string, unknown> }

/** A sender that records pushes and reports an APNs acceptance, advancing the delivered revision. */
const acceptingSender = (pushes: Push[]) => (binding: LiveActivityBinding, state: LiveActivityRecord, aps: Record<string, unknown> = {}) => { pushes.push({ binding, state, aps }); return { outcome: 'accepted' as const } }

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
  it('auto-retries a failed waiting_approval push once the backoff elapses, with no new Host event', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const ios = await device(accountToken, 'client')
    const runRef = randomUUID()
    const flush = () => new Promise(resolve => setImmediate(resolve))
    const pushed: Push[] = []
    // A controllable clock drives the retry loop's backoff without touching the real timer.
    let clockMs = 1_700_000_000_000
    app.store.setLiveActivityClock(() => clockMs)
    // Verdict sequence: accept (register catch-up of rev 1), retryable (first push of rev 2),
    // accept (the loop's auto-retry of rev 2). A retryable failure must hold the pending revision;
    // only the accepted retry advances the delivered revision. The Host sends no further event.
    let attempts = 0
    app.store.setLiveActivityPushSender((binding, state, aps = {}) => { const ok = attempts !== 1; attempts++; pushed.push({ binding, state, aps }); return ok ? { outcome: 'accepted' as const } : { outcome: 'retryable' as const } })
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
    // advance, the binding stays pending, and the backoff arms a later retry.
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 2, 'waiting_approval'))
    await flush()
    binding = app.store.liveActivityBindingsFor(host.deviceId, runRef)[0]!
    expect(binding.revision).toBe(1)
    expect(binding.pendingRevision).toBe(2)
    expect(binding.nextRetryAt).toBeGreaterThan(clockMs)
    expect(pushed).toHaveLength(2)
    expect(pushed[1].state.state).toBe('waiting_approval')
    // Advance the clock past the backoff and run the production retry loop once. No new Host
    // event has occurred — the tick re-drives the still-pending revision.
    clockMs = (binding.nextRetryAt ?? 0) + 1
    app.store.tickLiveActivityDelivery()
    await flush()
    binding = app.store.liveActivityBindingsFor(host.deviceId, runRef)[0]!
    expect(binding.revision).toBe(2)
    expect(binding.pendingRevision).toBeUndefined()
    expect(binding.nextRetryAt).toBeUndefined()
    expect(pushed).toHaveLength(3)
    // A repeat of the same revision must not re-push — the delivered revision is already current.
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 2, 'waiting_approval'))
    await flush()
    expect(binding.revision).toBe(2)
    expect(pushed).toHaveLength(3)
  })
  it('keeps a rotated binding and ignores a late 410 for the old token, then keeps delivering updates', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const ios = await device(accountToken, 'client')
    const runRef = randomUUID()
    const flush = () => new Promise(resolve => setImmediate(resolve))
    const pushed: Push[] = []
    // The first push (the catch-up with token-OLD) is held by the sender; the phone rotates before
    // APNs answers. The held 410 must not disturb the rotated binding.
    let oldPush: { resolve: (result: { outcome: 'unregistered'; reason: string }) => void } | undefined
    app.store.setLiveActivityPushSender((binding, state, aps = {}) => {
      pushed.push({ binding, state, aps })
      if (binding.pushToken === 'token-OLD') return new Promise(resolve => { oldPush = { resolve } })
      return { outcome: 'accepted' as const }
    })
    await api('/host/liveActivity/permission', host.accessToken, { runRef, deviceId: ios.deviceId })
    expect((await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'running'))).data).toEqual({ stored: true })
    // Register with token-OLD; the catch-up push is captured and held (a 410 is coming).
    expect((await api('/ios/liveActivity/register', ios.accessToken, { runRef, activityId: 'act-1', pushToken: 'token-OLD', environment: 'development' })).data).toEqual({ bound: true })
    expect(pushed).toHaveLength(1)
    // Rotate: the same activity re-registers with a new token. The binding now carries token-NEW
    // and is re-caught-up to revision 1.
    expect((await api('/ios/liveActivity/register', ios.accessToken, { runRef, activityId: 'act-1', pushToken: 'token-NEW', environment: 'development' })).data).toEqual({ bound: true })
    await flush()
    expect(app.store.liveActivityBindingsFor(host.deviceId, runRef)[0]!.pushToken).toBe('token-NEW')
    expect(app.store.liveActivityBindingsFor(host.deviceId, runRef)[0]!.revision).toBe(1)
    // The old token's APNs response finally arrives as 410. It targets the (already replaced)
    // token-OLD binding only; the rotated token-NEW binding must survive untouched.
    oldPush!.resolve({ outcome: 'unregistered', reason: 'DeviceTokenExpired' })
    await flush()
    const remaining = app.store.liveActivityBindingsFor(host.deviceId, runRef)
    expect(remaining.map(b => b.pushToken)).toContain('token-NEW')
    expect(remaining.some(b => b.pushToken === 'token-OLD')).toBe(false)
    // A newer revision still reaches the phone through the rotated binding.
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 2, 'waiting_approval'))
    await flush()
    expect(pushed.at(-1)?.binding.pushToken).toBe('token-NEW')
    expect(app.store.liveActivityBindingsFor(host.deviceId, runRef)[0]!.revision).toBe(2)
  })
  it('displays a terminal state and sends the delayed end once its window elapses', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const ios = await device(accountToken, 'client')
    const runRef = randomUUID()
    const flush = () => new Promise(resolve => setImmediate(resolve))
    const pushed: Push[] = []
    let clockMs = 1_700_000_000_000
    app.store.setLiveActivityClock(() => clockMs)
    app.store.setLiveActivityPushSender(acceptingSender(pushed))
    await api('/host/liveActivity/permission', host.accessToken, { runRef, deviceId: ios.deviceId })
    expect((await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'running'))).data).toEqual({ stored: true })
    expect((await api('/ios/liveActivity/register', ios.accessToken, { runRef, activityId: 'act-1', pushToken: 'token-1', environment: 'development' })).data).toEqual({ bound: true })
    await flush()
    // The Host reports the terminal state. The display update (event=update) is pushed now.
    expect((await api('/host/liveActivity/state', host.accessToken, report(runRef, 2, 'done'))).data).toEqual({ stored: true })
    await flush()
    expect(pushed.at(-1)?.state.state).toBe('done')
    expect(pushed.at(-1)?.aps.event).toBe('update')
    // The delayed end is armed but its window has not elapsed; no end is sent yet.
    const binding = app.store.liveActivityBindingsFor(host.deviceId, runRef)[0]!
    expect(binding.endDueAt).toBeGreaterThan(clockMs)
    app.store.tickLiveActivityDelivery()
    await flush()
    expect(pushed).toHaveLength(2)
    // Advance the clock past the end window; the production loop sends the `end` carrying the
    // captured terminal state, with no further Host event.
    clockMs = (binding.endDueAt ?? 0) + 1
    app.store.tickLiveActivityDelivery()
    await flush()
    expect(pushed).toHaveLength(3)
    expect(pushed.at(-1)?.aps.event).toBe('end')
    expect(pushed.at(-1)?.state.state).toBe('done')
    // The end is not re-sent on a later tick.
    app.store.tickLiveActivityDelivery()
    await flush()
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
  it('removes only this device binding on dismissed without pushToken (the iOS body shape)', async () => {
    // The iOS app's /end sends { runRef, activityId, reason: 'dismissed' } — no pushToken. The
    // Server schema is pushToken: string().min(1).max(2048).optional(), so a null value would fail
    // validation and the binding would never be removed (the old card keeps receiving pushes). The
    // iOS app must omit the field entirely. This test uses the exact iOS body shape.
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
    // The iOS app dismisses the card. The body has NO pushToken field (omitted, not null).
    expect((await api('/ios/liveActivity/end', ios.accessToken, { runRef, activityId: 'act-1', reason: 'dismissed' })).data).toEqual({ ended: true })
    expect(app.store.liveActivityBindingsFor(host.deviceId, runRef)).toHaveLength(0)
    // A subsequent report must not reach the dismissed phone.
    await api('/host/liveActivity/state', host.accessToken, report(runRef, 2, 'done'))
    expect(pushes).toHaveLength(1)
  })
  it('dismissed removes only the matching activityId binding, leaving other activities', async () => {
    // Same Host, same phone, two Live Activities (two runRefs). Dismissing one must remove only
    // that binding; the other keeps receiving pushes.
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const ios = await device(accountToken, 'client')
    const runRefA = randomUUID()
    const runRefB = randomUUID()
    const pushes: Push[] = []
    app.store.setLiveActivityPushSender(acceptingSender(pushes))
    expect((await api('/host/liveActivity/permission', host.accessToken, { runRef: runRefA, deviceId: ios.deviceId })).data).toEqual({ granted: true })
    expect((await api('/host/liveActivity/permission', host.accessToken, { runRef: runRefB, deviceId: ios.deviceId })).data).toEqual({ granted: true })
    expect((await api('/host/liveActivity/state', host.accessToken, report(runRefA, 1, 'running'))).data).toEqual({ stored: true })
    expect((await api('/host/liveActivity/state', host.accessToken, report(runRefB, 1, 'running'))).data).toEqual({ stored: true })
    expect((await api('/ios/liveActivity/register', ios.accessToken, { runRef: runRefA, activityId: 'act-A', pushToken: 'token-A', environment: 'development' })).data).toEqual({ bound: true })
    expect((await api('/ios/liveActivity/register', ios.accessToken, { runRef: runRefB, activityId: 'act-B', pushToken: 'token-B', environment: 'development' })).data).toEqual({ bound: true })
    const flush = () => new Promise(resolve => setImmediate(resolve))
    await flush(); await flush()
    expect(pushes).toHaveLength(2)
    // Dismiss activity A only.
    expect((await api('/ios/liveActivity/end', ios.accessToken, { runRef: runRefA, activityId: 'act-A', reason: 'dismissed' })).data).toEqual({ ended: true })
    expect(app.store.liveActivityBindingsFor(host.deviceId, runRefA)).toHaveLength(0)
    expect(app.store.liveActivityBindingsFor(host.deviceId, runRefB)).toHaveLength(1)
    // Activity B keeps receiving updates.
    await api('/host/liveActivity/state', host.accessToken, report(runRefB, 2, 'waiting_approval'))
    await flush(); await flush()
    expect(pushes).toHaveLength(3)
    expect(pushes.at(-1)?.state.state).toBe('waiting_approval')
  })
  it('unbinds one phone without deleting another Host\'s bindings', async () => {
    // P0: a single phone unbinding must not drop every other Host's bindings. Two independent
    // Hosts, each with its own phone. Host B's phone has a live binding; unbinding Host A's phone
    // must leave Host B's binding intact (the old unbound branch rebuilt the whole table keeping
    // only "same Host AND a different phone", which wiped Host B entirely).
    const accountToken = (await login()).token
    const hostA = await device(accountToken, 'host')
    const hostB = await device(accountToken, 'host')
    const iosA = await device(accountToken, 'client')
    const iosB = await device(accountToken, 'client')
    const runRefA = randomUUID()
    const runRefB = randomUUID()
    app.store.setLiveActivityPushSender(acceptingSender([]))
    for (const [host, ios, runRef] of [[hostA, iosA, runRefA], [hostB, iosB, runRefB]] as const) {
      expect((await api('/host/liveActivity/permission', host.accessToken, { runRef, deviceId: ios.deviceId })).data).toEqual({ granted: true })
      expect((await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'running'))).data).toEqual({ stored: true })
      expect((await api('/ios/liveActivity/register', ios.accessToken, { runRef, activityId: 'act-' + runRef.slice(0, 8), pushToken: 'token-' + ios.deviceId, environment: 'development' })).data).toEqual({ bound: true })
    }
    const flush = () => new Promise(resolve => setImmediate(resolve))
    await flush(); await flush()
    expect(app.store.liveActivityBindingsFor(hostA.deviceId, runRefA)).toHaveLength(1)
    expect(app.store.liveActivityBindingsFor(hostB.deviceId, runRefB)).toHaveLength(1)
    // Phone A (under Host A) unbinds.
    expect((await api('/ios/liveActivity/end', iosA.accessToken, { runRef: runRefA, activityId: 'act-' + runRefA.slice(0, 8), reason: 'unbound' })).data).toEqual({ ended: true })
    expect(app.store.liveActivityBindingsFor(hostA.deviceId, runRefA)).toHaveLength(0)
    // Host B's phone's binding must survive — this is the reproduced regression.
    expect(app.store.liveActivityBindingsFor(hostB.deviceId, runRefB)).toHaveLength(1)
    // Host B's phone keeps receiving updates on its runRef.
    await api('/host/liveActivity/state', hostB.accessToken, report(runRefB, 2, 'waiting_approval'))
    const bindingB = app.store.liveActivityBindingsFor(hostB.deviceId, runRefB)[0]!
    expect(bindingB.revision).toBe(2)
  })
  it('enforces one runRef owner across permission and state, in either order', async () => {
    // P1: the state entry only checked the state record, the permission entry only the state
    // record. With a permission registered first (before any state report), the state entry could
    // not see the owner and let a different Host claim the runRef. Both entries now use the same
    // ownership rule — whichever was established first owns the runRef.
    const accountToken = (await login()).token
    const hostA = await device(accountToken, 'host')
    const hostB = await device(accountToken, 'host')
    const iosA = await device(accountToken, 'client')
    const iosB = await device(accountToken, 'client')
    // Permission-first order: Host A registers a permission for a runRef before any state report.
    const runRef = randomUUID()
    expect((await api('/host/liveActivity/permission', hostA.accessToken, { runRef, deviceId: iosA.deviceId })).data).toEqual({ granted: true })
    // Host B's state report for the same runRef must be rejected — A already owns it via the
    // permission. Before the fix, the state entry saw no state record and let B claim it.
    const bState = await api('/host/liveActivity/state', hostB.accessToken, report(runRef, 1, 'running'))
    expect(bState.data).toMatchObject({ error: { code: 'RUN_NOT_OWNED_BY_HOST' } })
    // Host A's own report still succeeds and establishes the state record under A.
    expect((await api('/host/liveActivity/state', hostA.accessToken, report(runRef, 1, 'running'))).data).toEqual({ stored: true })
    // State-first order on a second runRef: Host A reports state, Host B's permission is rejected.
    const runRef2 = randomUUID()
    expect((await api('/host/liveActivity/state', hostA.accessToken, report(runRef2, 1, 'running'))).data).toEqual({ stored: true })
    const bPerm = await api('/host/liveActivity/permission', hostB.accessToken, { runRef: runRef2, deviceId: iosB.deviceId })
    expect(bPerm.data).toMatchObject({ error: { code: 'RUN_NOT_OWNED_BY_HOST' } })
  })
  it('re-drives a newer revision after an in-flight older push fails, with no double-push', async () => {
    // P1: an older push in flight, a newer state reported (blocked by pushInFlight), then the
    // older push fails retryable. The retry loop must re-drive the NEWER revision — matching on
    // the stale pendingRevision would skip it forever and the phone would sit on the older state.
    // A retried push must also be marked in-flight so a concurrent tick cannot double-push.
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const ios = await device(accountToken, 'client')
    const runRef = randomUUID()
    let clockMs = 1_700_000_000_000
    app.store.setLiveActivityClock(() => clockMs)
    expect((await api('/host/liveActivity/permission', host.accessToken, { runRef, deviceId: ios.deviceId })).data).toEqual({ granted: true })
    expect((await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'running'))).data).toEqual({ stored: true })
    // Hold the rev-1 push so it is captured in flight; resolve it with a retryable verdict.
    const held: { binding: LiveActivityBinding; release: (outcome: { outcome: 'accepted' } | { outcome: 'retryable' }) => void }[] = []
    app.store.setLiveActivityPushSender((binding, state) => new Promise(result => {
      held.push({ binding, release: outcome => result(outcome) })
    }))
    expect((await api('/ios/liveActivity/register', ios.accessToken, { runRef, activityId: 'act-1', pushToken: 'token-1', environment: 'development' })).data).toEqual({ bound: true })
    expect(held).toHaveLength(1)
    expect(held[0]!.binding.pendingRevision).toBe(1)
    // A newer revision (waiting_approval) is reported while rev 1 is still in flight. The push is
    // blocked by pushInFlight, so the binding's delivered revision has not advanced past the
    // register's 0, and its pending revision is still the stale 1 (the live state is now 2).
    expect((await api('/host/liveActivity/state', host.accessToken, report(runRef, 2, 'waiting_approval'))).data).toEqual({ stored: true })
    const bindingAfterReport = app.store.liveActivityBindingsFor(host.deviceId, runRef)[0]!
    expect(bindingAfterReport.revision).toBe(0) // the held rev-1 push never confirmed
    expect(bindingAfterReport.pendingRevision).toBe(1) // stale — the live state is 2
    expect(bindingAfterReport.pushInFlight).toBe(true)
    // The in-flight rev-1 push fails retryable. The retry loop must re-drive the LIVE revision 2
    // (not the stale pendingRevision 1), and mark the retry in-flight.
    held[0]!.release({ outcome: 'retryable' })
    const flush = () => new Promise(resolve => setImmediate(resolve))
    await flush(); await flush()
    // The retryable verdict landed: confirmLiveActivityDelivery cleared pushInFlight and armed a
    // backoff, but the binding still points at the stale pending revision 1 — the live state is 2.
    let binding = app.store.liveActivityBindingsFor(host.deviceId, runRef)[0]!
    expect(binding.pushInFlight).toBe(false)
    expect(binding.pendingRevision).toBe(1) // still stale; the retry loop must re-target it
    expect(binding.revision).toBe(0)
    // Advance the backoff and tick; the retry loop must re-drive the LIVE revision 2 (not the
    // stale pendingRevision 1), mark the retry in-flight, and carry waiting_approval.
    // Capture the in-flight flag at the moment the sender is invoked — the retry loop must have
    // marked the binding in-flight BEFORE calling the sender, or a concurrent tick could double-
    // push the same revision. The accepting retry then resolves synchronously and confirms.
    const retried: { state: LiveActivityRecord; aps: Record<string, unknown>; inFlightAtCall: boolean }[] = []
    app.store.setLiveActivityPushSender((b, state, aps = {}) => { retried.push({ state, aps, inFlightAtCall: b.pushInFlight === true }); return { outcome: 'accepted' as const } })
    clockMs = (binding.nextRetryAt ?? 0) + 1
    app.store.tickLiveActivityDelivery()
    await flush(); await flush()
    expect(retried).toHaveLength(1)
    expect(retried[0]!.inFlightAtCall).toBe(true) // the retry was marked in-flight before the push
    // The accepting retry confirmed, so the binding has delivered the live revision 2 and is no
    // longer pending — the phone now shows waiting_approval instead of the stale running.
    binding = app.store.liveActivityBindingsFor(host.deviceId, runRef)[0]!
    expect(binding.revision).toBe(2)
    expect(binding.pushInFlight).toBe(false)
    expect(binding.pendingRevision).toBeUndefined()
    expect(retried[0]!.state.state).toBe('waiting_approval')
    expect(retried[0]!.state.revision).toBe(2)
    expect(app.store.liveActivityBindingsFor(host.deviceId, runRef)[0]!.revision).toBe(2)
  })
  it('a simulated APNs that never responds is a retryable failure after the request timeout', async () => {
    // The real APNS_REQUEST_TIMEOUT_MS is 10s; the vitest default per-test budget is 5s. Give the
    // test room to observe the 10s timeout fire and the sender resolve to retryable.
    // P1: the HTTP/2 request had no deadline; a live-but-silent connection held the binding's
    // in-flight slot forever. A timeout must fire, destroy the request, and classify it
    // retryable so the backoff re-drives the push.
    const { createApnsSender } = await import('../src/apns.js')
    const pair = generateKeyPairSync('ec', { namedCurve: 'P-256' })
    // A connection that accepts the request but never sends a response (live-but-silent). The
    // timeout is injected short (200ms) so the test does not wait the production 10s window. The
    // sender's own timeout path rejects with the timeout error — destroy() is only a cleanup
    // (a no-op here), not an additional error source.
    const connect = (() => {
      const request = {
        end: () => undefined,
        destroy: () => undefined,
        on: () => request,
      }
      const session = {
        request: () => request,
        on: () => session,
        close: () => undefined,
      }
      return () => session
    })()
    const sender = createApnsSender({ teamId: 'T', keyId: 'K', bundleId: 'com.example.app', environment: 'development', privateKeyPem: pair.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), host: 'http://127.0.0.1:0', requestTimeoutMs: 200 }, connect as unknown as typeof import('node:http2').connect)
    const started = Date.now()
    const result = await sender(
      { hostDeviceId: 'h', runRef: 'run-1', iosDeviceId: 'ios-1', activityId: 'act-1', pushToken: 'token-1', environment: 'development', revision: 1 },
      { hostDeviceId: 'h', revision: 1, state: 'running', occurredAt: 1700000000123 },
    )
    expect(result).toEqual({ outcome: 'retryable', reason: expect.stringContaining('timed out') })
    expect(Date.now() - started).toBeLessThan(60_000) // it returned; it did not hang for an eternity
  })
  it('arms the end window to a phone\'s own terminal acceptance, not another phone\'s late registration', async () => {
    // P2: endLiveActivity used to reset every binding's endDueAt on any terminal report or late
    // registration. A late registration/rotation for phone B must not reschedule phone A's end
    // window; each phone's window anchors to when its OWN terminal display was accepted.
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const iosA = await device(accountToken, 'client')
    const iosB = await device(accountToken, 'client')
    const runRef = randomUUID()
    const flush = () => new Promise(resolve => setImmediate(resolve))
    let clockMs = 1_700_000_000_000
    const END_DELAY_MS = 3_600_000 // the store's terminal end window (1 hour)
    app.store.setLiveActivityClock(() => clockMs)
    app.store.setLiveActivityPushSender(acceptingSender([]))
    for (const ios of [iosA, iosB]) {
      expect((await api('/host/liveActivity/permission', host.accessToken, { runRef, deviceId: ios.deviceId })).data).toEqual({ granted: true })
    }
    // A registers first and catches up to a non-terminal state.
    expect((await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'running'))).data).toEqual({ stored: true })
    expect((await api('/ios/liveActivity/register', iosA.accessToken, { runRef, activityId: 'act-A', pushToken: 'token-A', environment: 'development' })).data).toEqual({ bound: true })
    // The turn goes terminal. A's display is accepted; A's end window anchors to A's acceptance
    // (now + 1h). B has not registered yet.
    expect((await api('/host/liveActivity/state', host.accessToken, report(runRef, 2, 'done'))).data).toEqual({ stored: true })
    await flush()
    const aBefore = app.store.liveActivityBindingsFor(host.deviceId, runRef).find(b => b.iosDeviceId === iosA.deviceId)!
    expect(aBefore.endDueAt).toBe(clockMs + END_DELAY_MS)
    // B registers LATE (after the terminal report). It catches up to the terminal display; its
    // own acceptance anchors B's window. A's already-anchored window must be unchanged — a late
    // registration for another phone must not reschedule A's end.
    expect((await api('/ios/liveActivity/register', iosB.accessToken, { runRef, activityId: 'act-B', pushToken: 'token-B', environment: 'development' })).data).toEqual({ bound: true })
    await flush()
    const aAfter = app.store.liveActivityBindingsFor(host.deviceId, runRef).find(b => b.iosDeviceId === iosA.deviceId)!
    const bAfter = app.store.liveActivityBindingsFor(host.deviceId, runRef).find(b => b.iosDeviceId === iosB.deviceId)!
    expect(aAfter.endDueAt).toBe(aBefore.endDueAt) // A's window was not rescheduled by B's late registration
    expect(bAfter.endDueAt).toBe(clockMs + END_DELAY_MS) // B anchors to its own acceptance
    expect(bAfter.pushToken).toBe('token-B')
  })
  it('a TopicDisallowed update is not auto-resent on repeated ticks, but a higher revision still sends', async () => {
    // permanent (TopicDisallowed) must stop auto-resending the failed revision for this binding,
    // token, and version. The delivered revision has not advanced, so the retry loop's
    // `binding.revision < state.revision` would keep re-driving it forever; the permanentRevision
    // marker is what stops it. A future, higher revision is a distinct delivery and is not blocked.
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const ios = await device(accountToken, 'client')
    const runRef = randomUUID()
    const flush = () => new Promise(resolve => setImmediate(resolve))
    let clockMs = 1_700_000_000_000
    app.store.setLiveActivityClock(() => clockMs)
    expect((await api('/host/liveActivity/permission', host.accessToken, { runRef, deviceId: ios.deviceId })).data).toEqual({ granted: true })
    expect((await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'running'))).data).toEqual({ stored: true })
    // The first push returns a permanent credential/config error.
    const pushes: LiveActivityRecord[] = []
    app.store.setLiveActivityPushSender((binding, state) => { pushes.push(state); return { outcome: 'permanent' as const, reason: 'TopicDisallowed' } })
    expect((await api('/ios/liveActivity/register', ios.accessToken, { runRef, activityId: 'act-1', pushToken: 'token-1', environment: 'development' })).data).toEqual({ bound: true })
    await flush(); await flush()
    expect(pushes).toHaveLength(1) // one push was attempted
    // The first attempt permanently failed; record it.
    let binding = app.store.liveActivityBindingsFor(host.deviceId, runRef)[0]!
    expect(binding.permanentRevision).toBe(1)
    expect(binding.permanentReason).toBe('TopicDisallowed')
    // Advance the clock repeatedly and tick. The failed revision must NOT be auto-resent.
    for (let i = 0; i < 5; i++) {
      clockMs += 60_000
      app.store.tickLiveActivityDelivery()
      await flush()
    }
    expect(pushes).toHaveLength(1) // still exactly one push — the retry loop skipped the permanent revision
    binding = app.store.liveActivityBindingsFor(host.deviceId, runRef)[0]!
    expect(binding.revision).toBe(0) // the delivered revision never advanced
    // A higher revision is a distinct delivery and IS sent. Switch back to an accepting sender
    // that records into the same `pushes` array so the test can assert the count.
    app.store.setLiveActivityPushSender(acceptingSender(pushes))
    expect((await api('/host/liveActivity/state', host.accessToken, report(runRef, 2, 'waiting_approval'))).data).toEqual({ stored: true })
    await flush()
    expect(pushes).toHaveLength(2) // the higher revision sent exactly once
    expect(app.store.liveActivityBindingsFor(host.deviceId, runRef)[0]!.revision).toBe(2)
  })
  it('a TopicDisallowed end is not auto-resent on repeated ticks, but a higher terminal still sends', async () => {
    // The delayed end must also stop auto-resending after a permanent failure for this binding,
    // token, and version. The end is cleared on a permanent verdict (not rescheduled like a
    // retryable one), and the terminal revision is recorded as permanently failed so the end
    // filter skips it forever. A future, higher terminal revision is a distinct delivery and
    // still arms its own end.
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const ios = await device(accountToken, 'client')
    const runRef = randomUUID()
    const flush = () => new Promise(resolve => setImmediate(resolve))
    let clockMs = 1_700_000_000_000
    const END_DELAY_MS = 3_600_000
    app.store.setLiveActivityClock(() => clockMs)
    expect((await api('/host/liveActivity/permission', host.accessToken, { runRef, deviceId: ios.deviceId })).data).toEqual({ granted: true })
    expect((await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'running'))).data).toEqual({ stored: true })
    // Accept the display, then permanently fail the end. The display and the end both carry the
    // terminal state (state.state === 'done'), so they are distinguished by aps.event: the
    // display is an `update` (accepted, advancing the binding to the terminal revision), the end
    // is an `end` (permanently failing here).
    const endPushes: LiveActivityRecord[] = []
    app.store.setLiveActivityPushSender((binding, state, aps = {}) => {
      const isEnd = aps.event === 'end'
      if (isEnd) endPushes.push(state)
      return isEnd ? { outcome: 'permanent' as const, reason: 'TopicDisallowed' } : { outcome: 'accepted' as const }
    })
    expect((await api('/ios/liveActivity/register', ios.accessToken, { runRef, activityId: 'act-1', pushToken: 'token-1', environment: 'development' })).data).toEqual({ bound: true })
    expect((await api('/host/liveActivity/state', host.accessToken, report(runRef, 2, 'done'))).data).toEqual({ stored: true })
    await flush(); await flush()
    expect(endPushes).toHaveLength(0) // display accepted, end not yet due
    let binding = app.store.liveActivityBindingsFor(host.deviceId, runRef)[0]!
    expect(binding.revision).toBe(2) // the terminal display was accepted
    expect(binding.terminalEndRevision).toBe(2)
    // Advance past the end window; the end is due and attempts a push, which permanently fails.
    clockMs += END_DELAY_MS + 1
    app.store.tickLiveActivityDelivery()
    await flush(); await flush()
    expect(endPushes).toHaveLength(1)
    binding = app.store.liveActivityBindingsFor(host.deviceId, runRef)[0]!
    expect(binding.permanentRevision).toBe(2)
    expect(binding.permanentReason).toBe('TopicDisallowed')
    expect(binding.terminalEndRevision).toBeUndefined() // the end was cleared, not rescheduled
    // Advance the clock repeatedly and tick. The permanently-failed end must NOT be auto-resent.
    for (let i = 0; i < 5; i++) {
      clockMs += 60_000
      app.store.tickLiveActivityDelivery()
      await flush()
    }
    expect(endPushes).toHaveLength(1) // still exactly one end attempt — the end filter skipped it
    // A higher terminal revision is a distinct delivery and arms its own end. An accepting sender
    // that records only end pushes (aps.event === 'end') into endPushes — the terminal display
    // (an update) is accepted but not counted as an end.
    app.store.setLiveActivityPushSender((binding, state, aps = {}) => {
      if (aps.event === 'end') endPushes.push(state)
      return { outcome: 'accepted' as const }
    })
    expect((await api('/host/liveActivity/state', host.accessToken, report(runRef, 3, 'failed'))).data).toEqual({ stored: true })
    await flush(); await flush()
    const newBinding = app.store.liveActivityBindingsFor(host.deviceId, runRef)[0]!
    expect(newBinding.revision).toBe(3)
    expect(newBinding.terminalEndRevision).toBe(3)
    // The new terminal end is now due and sends.
    clockMs += END_DELAY_MS + 1
    app.store.tickLiveActivityDelivery()
    await flush(); await flush()
    expect(endPushes).toHaveLength(2)
    expect(endPushes.at(-1)?.revision).toBe(3)
  })
})

describe('live activity APNs encoding', () => {
  it('encodes a content-state with exactly the three keys and no runRef in the push body', async () => {
    const { liveActivityAps, liveActivityEndAps, createApnsSender } = await import('../src/apns.js')
    const { LIVE_ACTIVITY_CONTENT_STATE_KEYS } = await import('@dsh-remote/protocol')
    // Direct display encoder: every state change is an `update` (even a terminal one, which is
    // first DISPLAYED as an update per protocol section 4) and carries no stale-date.
    const runningAps = liveActivityAps({ hostDeviceId: 'h', revision: 1, state: 'running', occurredAt: 1700000000123 })
    expect(runningAps['event']).toBe('update')
    expect('stale-date' in runningAps).toBe(false)
    expect(Object.keys(runningAps['content-state'] as object).sort()).toEqual([...LIVE_ACTIVITY_CONTENT_STATE_KEYS].sort())
    // The display of a terminal state is also an update — the activity stays on screen.
    const doneDisplayAps = liveActivityAps({ hostDeviceId: 'h', revision: 4, state: 'done', occurredAt: 1700000060000 })
    expect(doneDisplayAps['event']).toBe('update')
    // The delayed end that terminates the activity carries the stale-date Apple requires.
    const doneEndAps = liveActivityEndAps({ hostDeviceId: 'h', revision: 4, state: 'done', occurredAt: 1700000060000 })
    expect(doneEndAps['event']).toBe('end')
    expect(doneEndAps['stale-date']).toBe(1700000060)
    // The sender's on-the-wire request: capture what the http2 session receives and assert the
    // mutable content-state is exactly the three keys — runRef is NOT in the body.
    const pair = generateKeyPairSync('ec', { namedCurve: 'P-256' })
    const captured: { authority: string; path: string; headers: Record<string, string>; body: Record<string, unknown> }[] = []
    // A minimal fake http2 client session: captures the request headers/body on end(), then fires
    // the registered response/data/end callbacks with a 200, mirroring the real postApnsPush flow.
    const fakeConnect = (authority: string) => {
      let responseCb: (h: Record<string, string>) => void = () => undefined
      let dataCb: (chunk: unknown) => void = () => undefined
      let endCb: () => void = () => undefined
      const request = {
        end: (body: string) => {
          captured.push({ authority, path: requestHeaders[':path']!, headers: requestHeaders, body: JSON.parse(body) })
          setImmediate(() => { responseCb({ ':status': '200' }); dataCb(Buffer.alloc(0)); endCb() })
        },
        on: (event: string, cb: (...args: unknown[]) => void) => {
          if (event === 'response') responseCb = cb as (h: Record<string, string>) => void
          else if (event === 'data') dataCb = cb as (chunk: unknown) => void
          else if (event === 'end') endCb = cb as () => void
          return request
        },
      }
      let requestHeaders: Record<string, string> = {}
      return {
        request: (headers: Record<string, string>) => { requestHeaders = headers; return request },
        on: () => undefined,
        close: () => undefined,
      }
    }
    const config = {
      teamId: 'TESTTEAM', keyId: 'TESTKEY', subject: 'x', bundleId: 'com.example.app',
      environment: 'development',
      // A real P-256 private key so the sender's ES256 token signs without error — the test
      // asserts the content-state keys, but the sender still mints a token on the way.
      privateKeyPem: pair.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
      host: 'api.sandbox.push.apple.com',
    }
    const sender = createApnsSender(config, fakeConnect as unknown as typeof import('node:http2').connect)
    const accepted = await sender({ hostDeviceId: 'h', runRef: 'run-1', iosDeviceId: 'ios-1', activityId: 'act-1', pushToken: 'token-1', environment: 'development', revision: 1 },
      { hostDeviceId: 'h', revision: 2, state: 'waiting_approval', occurredAt: 1700000000456 })
    expect(accepted).toEqual({ outcome: 'accepted' })
    expect(captured).toHaveLength(1)
    expect(captured[0]!.authority).toBe('https://api.sandbox.push.apple.com')
    expect(captured[0]!.path).toBe('/3/device/token-1')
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
    expect(decodedHeader.kid).toBe('TESTKEY') // the APNs key ID must ride in the JWT header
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

describe('live activity acceptance (real entry, real HTTP/2 transport)', () => {
  it('hangs the running push, defers a later waiting_approval, and re-fans it after the hang is released', async () => {
    // A cleartext HTTP/2 (h2c) server stands in for APNs: the real sender POSTs to it over
    // node:http2, so this exercises the actual HTTP/2 transport without an Apple key or iPhone.
    const { createServer: createHttp2Server } = await import('node:http2')
    const apns = createHttp2Server()
    const pushed: { headers: Record<string, string>; body: Record<string, unknown> }[] = []
    let holdNext: (() => void) | undefined
    apns.on('stream', (stream, headers) => {
      stream.resume()
      const chunks: Buffer[] = []
      stream.on('data', chunk => chunks.push(chunk as Buffer))
      stream.on('end', () => {
        const push = { headers: headers as Record<string, string>, body: JSON.parse(Buffer.concat(chunks).toString('utf8')) }
        pushed.push(push)
        if (holdNext !== undefined) {
          // Hold this response; release it on demand (the running push stays in flight).
          holdNext = () => { stream.respond({ ':status': 200 }); stream.end() }
        } else {
          stream.respond({ ':status': 200 }); stream.end()
        }
      })
    })
    apns.listen(0, '127.0.0.1'); await once(apns, 'listening')
    const apnsPort = (apns.address() as { port: number }).port
    // A real P-256 key so the formal entry's ES256 JWT signs; the kid must ride in the header.
    const pair = generateKeyPairSync('ec', { namedCurve: 'P-256' })
    const dir2 = mkdtempSync(join(tmpdir(), 'remote-live-accept-'))
    const remote = createRemoteServer({
      account, password: 'legacy-password-123', dataFile: join(dir2, 'state.json'), publicUrl: 'https://remote.example',
      authMode: 'xcodex', identityProvider: provider, xcodexCredentialKey: 'a'.repeat(64), logLevel: 'silent',
      liveActivityApns: { teamId: 'TESTTEAM', keyId: 'TESTKEY', bundleId: 'com.example.app', environment: 'development',
        privateKeyPem: pair.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), host: `http://127.0.0.1:${apnsPort}` },
    })
    remote.server.listen(0, '127.0.0.1'); await once(remote.server, 'listening')
    const base2 = `http://127.0.0.1:${(remote.server.address() as { port: number }).port}`
    const api2 = async (path: string, token?: string, body?: unknown) => {
      const r = await fetch(base2 + '/api/v1' + path, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
      return { status: r.status, data: await r.json() as any }
    }
    const accountToken = (await api2('/auth/login', undefined, { email: account, password: 'test-password' })).data.token
    const hostDeviceId = randomUUID()
    const iosDeviceId = randomUUID()
    const host = { ...await api2('/devices/register', accountToken, { v: 1, device: { deviceId: hostDeviceId, identityKey: Buffer.alloc(32, 1).toString('base64url'), name: 'fixture-device', role: 'host', platform: 'linux', clientVersion: '0.6.4' } }).then(r => r.data), deviceId: hostDeviceId }
    const ios = { ...await api2('/devices/register', accountToken, { v: 1, device: { deviceId: iosDeviceId, identityKey: Buffer.alloc(32, 2).toString('base64url'), name: 'fixture-device', role: 'client', platform: 'ios', clientVersion: '0.6.4' } }).then(r => r.data), deviceId: iosDeviceId }
    const runRef = randomUUID()
    const waitFor = async (predicate: () => boolean, what: string, timeoutMs = 2000) => {
      const start = Date.now()
      while (!predicate()) {
        if (Date.now() - start > timeoutMs) throw new Error(`Timed out waiting for ${what}`)
        await new Promise(resolve => setImmediate(resolve))
      }
    }
    // 1. running (revision 1). No binding yet, so this report fans out to nothing.
    expect((await api2('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'running'))).data).toEqual({ stored: true })
    expect((await api2('/host/liveActivity/permission', host.accessToken, { runRef, deviceId: ios.deviceId })).data).toEqual({ granted: true })
    // The phone registers. Set the hold flag so the catch-up push of rev 1 is HELD by the mock —
    // its response is never sent, so the binding stays in flight (pushInFlight) when rev 2 arrives.
    holdNext = true
    expect((await api2('/ios/liveActivity/register', ios.accessToken, { runRef, activityId: 'act-1', pushToken: 'token-1', environment: 'development' })).data).toEqual({ bound: true })
    // The catch-up push (running, rev 1) crossed real HTTP/2 and is now held; the binding is in flight.
    await waitFor(() => pushed.length === 1, 'the held catch-up push to arrive at the APNs mock')
    expect(remote.store.liveActivityBindingsFor(host.deviceId, runRef)[0]!.pushInFlight).toBe(true)
    // 2. waiting_approval (revision 2) arrives WHILE rev 1 is still in flight. The binding's
    // pushInFlight gate defers this report — it is NOT re-pushed until the hang is released.
    expect((await api2('/host/liveActivity/state', host.accessToken, report(runRef, 2, 'waiting_approval'))).data).toEqual({ stored: true })
    await new Promise(resolve => setImmediate(resolve))
    expect(pushed).toHaveLength(1) // still only the held running push
    // 3. Release the running response. No new Host event is produced. The in-flight re-fan must
    // detect that the binding now trails the live revision (2) and deliver waiting_approval.
    const release = holdNext
    holdNext = undefined
    release?.()
    // Wait for the re-fan's confirm to land: the binding's delivered revision advances to 2.
    await waitFor(() => remote.store.liveActivityBindingsFor(host.deviceId, runRef)[0]?.revision === 2, 'the deferred waiting_approval re-fan to be delivered')
    expect(pushed).toHaveLength(2)
    expect((pushed[1].body.aps['content-state'] as { state: string; revision: number }).state).toBe('waiting_approval')
    expect((pushed[1].body.aps['content-state'] as { state: string; revision: number }).revision).toBe(2)
    expect(remote.store.liveActivityBindingsFor(host.deviceId, runRef)[0]!.revision).toBe(2)
    // The formal-entry sender minted a real ES256 JWT whose header carries the APNs kid.
    const token = pushed[1].headers.authorization!.slice('bearer '.length)
    const decodedHeader = JSON.parse(Buffer.from(token.split('.')![0]!, 'base64url').toString()) as Record<string, string>
    expect(decodedHeader.alg).toBe('ES256')
    expect(decodedHeader.kid).toBe('TESTKEY')
    apns.close(); await once(apns, 'close')
    await remote.close()
    rmSync(dir2, { recursive: true, force: true })
  })
})

describe('live activity restart recovery and terminal late-registration', () => {
  it('re-drives an in-flight push after the Server restarts, and a terminal late-registration still ends', async () => {
    // --- Server restart recovery --- A push marked in-flight (pendingRevision set, pushInFlight
    // true) was interrupted by a hard stop. A fresh Store on the same file must clear the stale
    // flag and let the tick re-drive the pending revision. The restarted Store must read the SAME
    // file the original Server wrote, otherwise its liveActivity map is empty and nothing is
    // re-driven.
    const { Store } = await import('../src/store.js')
    const flush = () => new Promise(resolve => setImmediate(resolve))
    // The original app's store wrote to dir/state.json (the global beforeEach started it).
    const dir3 = mkdtempSync(join(tmpdir(), 'remote-live-restart-'))
    const file3 = join(dir3, 'state.json')
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const ios = await device(accountToken, 'client')
    const runRef = randomUUID()
    // A Store on the restart file: register, report rev 2, register the binding. The sender holds
    // the push so the binding is left in-flight with pendingRevision=2.
    const first = new Store(file3, account, 'legacy-password-123')
    first.registerLiveActivityPermission(host.deviceId, { runRef, deviceId: ios.deviceId })
    first.reportLiveActivity(host.deviceId, report(runRef, 2, 'waiting_approval'))
    first.registerLiveActivityActivity(host.deviceId, { runRef, iosDeviceId: ios.deviceId, activityId: 'act-1', pushToken: 'token-1', environment: 'development' })
    // Force the catch-up push to be captured in-flight (the sender never responds).
    first.setLiveActivityPushSender(() => new Promise<import('../src/apns.js').ApnsResult>(() => undefined))
    first.deliverLiveActivityUpdate(host.deviceId, runRef)
    expect(first.liveActivityBindingsFor(host.deviceId, runRef)[0]!.pushInFlight).toBe(true)
    // --- Restart --- A fresh Store on the same file. Its constructor clears pushInFlight; the
    // pending revision persists. A recording sender + tick re-drives it.
    const restarted = new Store(file3, account, 'legacy-password-123')
    const rePushed: Push[] = []
    restarted.setLiveActivityPushSender(acceptingSender(rePushed))
    let clockMs = 1_700_000_000_000
    restarted.setLiveActivityClock(() => clockMs)
    expect(restarted.liveActivityBindingsFor(host.deviceId, runRef)[0]!.pushInFlight).toBeUndefined()
    expect(restarted.liveActivityBindingsFor(host.deviceId, runRef)[0]!.pendingRevision).toBe(2)
    restarted.tickLiveActivityDelivery()
    await flush()
    expect(rePushed).toHaveLength(1)
    expect(rePushed[0].state.state).toBe('waiting_approval')
    expect(rePushed[0].state.revision).toBe(2)
    expect(restarted.liveActivityBindingsFor(host.deviceId, runRef)[0]!.revision).toBe(2)
    // --- Terminal late-registration --- The turn already reported a terminal state (done). A
    // phone that registers AFTER catches up to the terminal display and must still be scheduled
    // for the delayed end. Rotation re-targets the end at the new token.
    const dir4 = mkdtempSync(join(tmpdir(), 'remote-live-terminal-late-'))
    const remote2 = createRemoteServer({ account, password: 'legacy-password-123', dataFile: join(dir4, 'state.json'), publicUrl: 'https://remote.example', authMode: 'xcodex', identityProvider: provider, xcodexCredentialKey: 'a'.repeat(64), logLevel: 'silent' })
    remote2.server.listen(0, '127.0.0.1'); await once(remote2.server, 'listening')
    const base4 = `http://127.0.0.1:${(remote2.server.address() as { port: number }).port}`
    const api4 = async (path: string, token?: string, body?: unknown) => {
      const r = await fetch(base4 + '/api/v1' + path, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
      return { status: r.status, data: await r.json() as any }
    }
    const accountToken4 = (await api4('/auth/login', undefined, { email: account, password: 'test-password' })).data.token
    const host2DeviceId = randomUUID()
    const ios2DeviceId = randomUUID()
    const host2 = { ...await api4('/devices/register', accountToken4, { v: 1, device: { deviceId: host2DeviceId, identityKey: Buffer.alloc(32, 1).toString('base64url'), name: 'fixture-device', role: 'host', platform: 'linux', clientVersion: '0.6.4' } }).then(r => r.data), deviceId: host2DeviceId }
    const ios2 = { ...await api4('/devices/register', accountToken4, { v: 1, device: { deviceId: ios2DeviceId, identityKey: Buffer.alloc(32, 2).toString('base64url'), name: 'fixture-device', role: 'client', platform: 'ios', clientVersion: '0.6.4' } }).then(r => r.data), deviceId: ios2DeviceId }
    const runRef2 = randomUUID()
    const latePushes: Push[] = []
    remote2.store.setLiveActivityPushSender(acceptingSender(latePushes))
    // The turn reported a terminal state BEFORE any phone registered.
    expect((await api4('/host/liveActivity/state', host2.accessToken, report(runRef2, 1, 'done'))).data).toEqual({ stored: true })
    // The Host registers the phone's subscription permission (the trackLiveActivity path does
    // this; here we call it directly so the register endpoint can locate the Host).
    expect((await api4('/host/liveActivity/permission', host2.accessToken, { runRef: runRef2, deviceId: ios2.deviceId })).data).toEqual({ granted: true })
    // The phone registers late — it catches up to the terminal display (event=update).
    expect((await api4('/ios/liveActivity/register', ios2.accessToken, { runRef: runRef2, activityId: 'act-1', pushToken: 'token-OLD', environment: 'development' })).data).toEqual({ bound: true })
    await flush()
    expect(latePushes.at(-1)?.state.state).toBe('done')
    expect(latePushes.at(-1)?.aps.event).toBe('update')
    // Late registration on a terminal run must arm the delayed end (endDueAt set).
    let lateBinding = remote2.store.liveActivityBindingsFor(host2.deviceId, runRef2)[0]!
    expect(lateBinding.endDueAt).toBeDefined()
    // Rotate the token: the new binding re-catches-up to the terminal state and re-arms the end.
    expect((await api4('/ios/liveActivity/register', ios2.accessToken, { runRef: runRef2, activityId: 'act-1', pushToken: 'token-NEW', environment: 'development' })).data).toEqual({ bound: true })
    await flush()
    expect(latePushes.at(-1)?.binding.pushToken).toBe('token-NEW')
    lateBinding = remote2.store.liveActivityBindingsFor(host2.deviceId, runRef2)[0]!
    expect(lateBinding.pushToken).toBe('token-NEW')
    expect(lateBinding.endDueAt).toBeDefined()
    // Advance the clock past the end window; the tick sends the end to the rotated (NEW) binding.
    let clockMs2 = (lateBinding.endDueAt ?? 0) + 1
    remote2.store.setLiveActivityClock(() => clockMs2)
    remote2.store.tickLiveActivityDelivery()
    await flush()
    expect(latePushes.at(-1)?.aps.event).toBe('end')
    expect(latePushes.at(-1)?.binding.pushToken).toBe('token-NEW')
    expect(latePushes.at(-1)?.state.state).toBe('done')
    remote2.store.setLiveActivityClock(() => Date.now())
    await remote2.close()
    rmSync(dir3, { recursive: true, force: true })
    rmSync(dir4, { recursive: true, force: true })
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

