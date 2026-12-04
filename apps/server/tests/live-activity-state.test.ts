import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createRemoteServer } from '../src/server.js'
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
  base = `http://127.0.0.1:${(app.server.address() as any).port}`
}
beforeEach(async () => { dir = mkdtempSync(join(tmpdir(), 'remote-live-')); await start() })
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

describe('live activity state report (protocol section 3.2)', () => {
  it('stores the latest revision per runRef and ignores duplicates and late revisions', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const runRef = randomUUID()
    expect((await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'running'))).status).toBe(200)
    // A duplicate revision is dropped, not re-stored.
    expect((await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'running'))).data).toEqual({ stored: false })
    // A newer revision is stored.
    expect((await api('/host/liveActivity/state', host.accessToken, report(runRef, 2, 'waiting_approval'))).data).toEqual({ stored: true })
    // A late (older) revision cannot overwrite the newer state.
    expect((await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'running'))).data).toEqual({ stored: false })
  })
  it('rejects a different Host writing the same runRef', async () => {
    const accountToken = (await login()).token
    const hostA = await device(accountToken, 'host')
    const hostB = await device(accountToken, 'host')
    const runRef = randomUUID()
    expect((await api('/host/liveActivity/state', hostA.accessToken, report(runRef, 1, 'running'))).data).toEqual({ stored: true })
    // A second Host, even under the same account, must not claim a runRef it does not own.
    expect((await api('/host/liveActivity/state', hostB.accessToken, report(runRef, 1, 'running'))).status).toBe(409)
    // The first Host can still advance its own runRef.
    expect((await api('/host/liveActivity/state', hostA.accessToken, report(runRef, 2, 'done'))).data).toEqual({ stored: true })
  })
  it('requires a Host bearer and rejects non-Host roles', async () => {
    const accountToken = (await login()).token
    const client = await device(accountToken, 'client')
    const runRef = randomUUID()
    expect((await api('/host/liveActivity/state', client.accessToken, report(runRef, 1, 'running'))).status).toBe(403)
    expect((await api('/host/liveActivity/state', undefined, report(runRef, 1, 'running'))).status).toBe(401)
  })
})

describe('live activity unbind cascade (P1 privilege residue)', () => {
  it('device unbind clears the device permissions and iOS bindings, not other devices', async () => {
    const accountToken = (await login()).token
    const host = await device(accountToken, 'host')
    const phoneA = await device(accountToken, 'client')
    const phoneB = await device(accountToken, 'client')
    const runRef = randomUUID()
    expect((await api('/host/liveActivity/state', host.accessToken, report(runRef, 1, 'running'))).data).toEqual({ stored: true })
    expect((await api('/host/liveActivity/permission', host.accessToken, { runRef, deviceId: phoneA.deviceId })).data).toEqual({ granted: true })
    expect((await api('/host/liveActivity/permission', host.accessToken, { runRef, deviceId: phoneB.deviceId })).data).toEqual({ granted: true })
    expect((await api('/ios/liveActivity/register', phoneA.accessToken, { runRef, iosDeviceId: phoneA.deviceId, activityId: 'a', pushToken: 'token-a', environment: 'production' })).data).toEqual({ bound: true })
    expect((await api('/ios/liveActivity/register', phoneB.accessToken, { runRef, iosDeviceId: phoneB.deviceId, activityId: 'b', pushToken: 'token-b', environment: 'production' })).data).toEqual({ bound: true })
    // Both phones hold a permission and a binding before the unbind.
    expect(app.store.hostForPermission(runRef, phoneA.deviceId)).toBe(host.deviceId)
    expect(app.store.liveActivityBindingsFor(host.deviceId, runRef)).toHaveLength(2)
    // Unbind phone A.
    expect((await api('/devices/self', phoneA.accessToken, undefined, 'DELETE')).data).toEqual({ status: 'revoked' })
    // phone A's permission and binding are gone...
    expect(app.store.hostForPermission(runRef, phoneA.deviceId)).toBeUndefined()
    const bindings = app.store.liveActivityBindingsFor(host.deviceId, runRef)
    expect(bindings).toHaveLength(1)
    expect(bindings.every(b => b.iosDeviceId !== phoneA.deviceId)).toBe(true)
    // ...and phone B's permission and binding are untouched — the cascade is selective.
    expect(app.store.hostForPermission(runRef, phoneB.deviceId)).toBe(host.deviceId)
    expect(bindings[0]!.iosDeviceId).toBe(phoneB.deviceId)
  })
})
