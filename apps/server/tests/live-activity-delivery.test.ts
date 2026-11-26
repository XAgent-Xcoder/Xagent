import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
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
    app.store.setLiveActivityPushSender((binding, state) => pushes.push({ binding, state }))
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
    app.store.setLiveActivityPushSender((binding, state) => pushes.push({ binding, state }))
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
  it('stops delivery after the device unbinds', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const ios = await device(accountToken, 'client')
    const runRef = randomUUID()
    const pushes: Push[] = []
    app.store.setLiveActivityPushSender((binding, state) => pushes.push({ binding, state }))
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

describe('live activity content-state fixture', () => {
  it('round-trips the four-field content-state with an explicit runRef', async () => {
    const { liveActivityContentStateSchema } = await import('@dsh-remote/protocol')
    const fixture = await import('../../../fixtures/protocol/v1/live-activity/content-state.json', { assert: { type: 'json' } }).then(m => (m.default ?? m))
    const running = fixture.cases.find((c: any) => c.name === 'running-update')!
    const decoded = liveActivityContentStateSchema.parse(running.aps['content-state'])
    expect(decoded.runRef).toBe(running.contentState.runRef)
    expect(decoded.state).toBe('running')
    expect(decoded.revision).toBe(1)
    expect(decoded.occurredAt).toBe(1700000000123)
    const done = fixture.cases.find((c: any) => c.name === 'done-end')!
    const decodedDone = liveActivityContentStateSchema.parse(done.aps['content-state'])
    expect(decodedDone.runRef).toBe('9f1c2e4d-6a3b-4c5d-8e7f-1a2b3c4d5e6f')
    expect(decodedDone.state).toBe('done')
    expect(decodedDone.revision).toBe(4)
    // The Swift decode test mirrors these expectations; a mismatch between the Server's
    // content-state and the fixture would surface as a runRef/state/revision/occurredAt diff.
  })
})
