import { afterEach, beforeEach, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { DeviceLogins } from '../src/device-login.js'
import { Store, secret } from '../src/store.js'
let dir: string, store: Store, flows: DeviceLogins, now: number
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'device-login-'))
  store = new Store(join(dir, 'state.json'), 'admin@example.com', 'test-password-long')
  now = Date.now(); flows = new DeviceLogins(store, 'https://remote.example', ['xcodex://auth/remote'], () => now)
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))
function start(redirectUri?: string, storefrontGroup?: unknown) {
  const codeVerifier = secret(), state = secret()
  const device = { deviceId: randomUUID(), role: 'host', identityKey: secret(), name: 'computer', platform: 'linux', clientVersion: '0.6.4' }
  const result = flows.start({
    device, codeChallenge: createHash('sha256').update(codeVerifier).digest('base64url'), state,
    ...(redirectUri ? { redirectUri } : {}), ...(storefrontGroup !== undefined ? { storefrontGroup } : {}),
  })
  const browserToken = new URLSearchParams(new URL(result.loginUrl).hash.slice(1)).get('device_login')!
  return { ...result, codeVerifier, browserToken, device, state }
}
it('binds each storefront group to its browser flow without defaulting legacy requests', () => {
  const legacy = start()
  const grouped = ['mainland', 'international', 'unknown'].map(group => ({ group, ...start(undefined, group) }))
  for (const { group, browserToken } of grouped) {
    expect(flows.browser(browserToken).storefrontGroup).toBe(group)
    expect(flows.storefrontGroup(browserToken)).toBe(group)
  }
  expect(flows.browser(legacy.browserToken)).not.toHaveProperty('storefrontGroup')
  expect(flows.storefrontGroup(legacy.browserToken)).toBeUndefined()
})
it('rejects malformed storefront groups rather than treating them as legacy', () => {
  for (const group of ['china', '', 'MAINLAND', null, 0, ['international']]) {
    expect(() => start(undefined, group)).toThrow()
  }
})
it('requires a valid active browser token for storefront lookup', () => {
  const f = start(undefined, 'mainland'), other = start(undefined, 'international')
  expect(() => flows.storefrontGroup('invalid')).toThrow()
  expect(() => flows.storefrontGroup(f.pickupToken)).toThrow('DEVICE_LOGIN_EXPIRED')
  flows.cancel(f)
  expect(() => flows.storefrontGroup(f.browserToken)).toThrow('DEVICE_LOGIN_CANCELLED')
  now = other.expiresAt
  expect(() => flows.storefrontGroup(other.browserToken)).toThrow('DEVICE_LOGIN_EXPIRED')
})
const ensure = async () => {}
function companion(platform = 'watchos') {
  const device = { deviceId: randomUUID(), role: 'client' as const, identityKey: secret(), name: 'Watch', platform, clientVersion: '1.0' }
  const codeVerifier = secret(), codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url')
  const f = flows.start({ device, codeChallenge, state: secret(), storefrontGroup: 'unknown' })
  const phone = store.authenticate(store.register({ ...device, deviceId: randomUUID(), identityKey: secret(), platform: 'dsh-app-ios' }).accessToken)
  const input = { requestId: f.requestId, deviceId: device.deviceId, identityKey: device.identityKey, codeChallenge }
  const browser = new URL(f.loginUrl).hash.split('=')[1]!
  const exchangeData = () => ({ requestId: f.requestId, pickupToken: f.pickupToken, code: flows.poll(f).code, codeVerifier })
  return { f, phone, input, browser, exchangeData }
}
it('approves one matching watch and issues a separate device only after exchange', async () => {
  const { f, phone, input, browser, exchangeData } = companion()
  expect(flows.approveWatch(input, phone)).toEqual({ status: 'approved', requestId: f.requestId })
  expect(store.list()).toHaveLength(1)
  expect(() => flows.approveWatch(input, phone)).toThrow('DEVICE_LOGIN_CONFLICT')
  expect(() => flows.complete(browser, 'other')).toThrow('DEVICE_LOGIN_CONFLICT')
  const result = await flows.exchange(exchangeData(), ensure)
  expect(store.authenticate(result.accessToken).ownerId).toBe(phone.ownerId)
  expect(result.deviceId).toBe(input.deviceId)
  expect(store.list()).toHaveLength(2)
  store.revoke(phone.descriptor.deviceId)
  expect(store.authenticate(result.accessToken).descriptor.deviceId).toBe(input.deviceId)
})
it('rejects mismatched fields, non-phone sources, non-watch targets and retired flows', () => {
  const { f, phone, input } = companion()
  for (const patch of [{ identityKey: secret() }, { codeChallenge: secret() }, { deviceId: randomUUID() }, { ownerId: phone.ownerId }]) {
    expect(() => flows.approveWatch({ ...input, ...patch }, phone)).toThrow()
  }
  const other = companion('linux')
  expect(() => flows.approveWatch(other.input, phone)).toThrow()
  expect(() => flows.approveWatch(input, { ...phone, descriptor: { ...phone.descriptor, platform: 'watchos' } })).toThrow()
  expect(flows.poll(f).status).toBe('pending')
  flows.cancel(f)
  expect(() => flows.approveWatch(input, phone)).toThrow('DEVICE_LOGIN_CANCELLED')
  const stale = companion(); now = stale.f.expiresAt
  expect(() => flows.approveWatch(stale.input, phone)).toThrow('DEVICE_LOGIN_EXPIRED')
})
it('rechecks phone revocation at issuance and retains independent sessions thereafter', async () => {
  const { phone, input, exchangeData } = companion()
  flows.approveWatch(input, phone)
  await expect(flows.exchange(exchangeData(), async () => store.revoke(phone.descriptor.deviceId))).rejects.toThrow('DEVICE_REVOKED')
  expect(store.list()).toHaveLength(0)
})
function exchange(f: ReturnType<typeof start>) {
  const poll = flows.poll(f)
  return { requestId: f.requestId, pickupToken: f.pickupToken, code: poll.code, codeVerifier: f.codeVerifier }
}
it('binds a single device and identity, retries one issuance, and rejects mismatched proofs and revocation', async () => {
  const f = start('xcodex://auth/remote')
  expect(f.loginUrl).not.toContain(f.pickupToken)
  expect(flows.poll(f).status).toBe('pending')
  const done = flows.complete(f.browserToken, store.legacyUserId)
  const redirect = new URL(done.redirectUrl!)
  expect(redirect.searchParams.get('state')).toBe(f.state)
  expect(redirect.searchParams.get('requestId')).toBe(f.requestId)
  expect(flows.complete(f.browserToken, store.legacyUserId)).toEqual(done)
  expect(() => flows.complete(f.browserToken, 'other')).toThrow('DEVICE_LOGIN_CONFLICT')
  expect(store.list()).toHaveLength(0)
  const data = exchange(f)
  for (const patch of [{ codeVerifier: secret() }, { pickupToken: secret() }, { code: secret() }, { device: f.device }]) {
    await expect(flows.exchange({ ...data, ...patch }, ensure)).rejects.toThrow()
  }
  const results = await Promise.all([flows.exchange(data, ensure), flows.exchange(data, ensure)])
  expect(results[0]).toEqual(results[1]); expect(store.list()).toHaveLength(1)
  expect(store.authenticate(results[0]!.accessToken).descriptor.deviceId).toBe(f.device.deviceId)
  expect(() => flows.cancel(f)).toThrow('DEVICE_LOGIN_CONFLICT')
  store.revoke(f.device.deviceId)
  await expect(flows.exchange(data, ensure)).rejects.toThrow()
})
it('abandons only the newly exchanged storefront pair, including just after expiry', async () => {
  const f = start(undefined, 'international')
  flows.complete(f.browserToken, store.legacyUserId)
  now = f.expiresAt - 1000
  const result = await flows.exchange(exchange(f), ensure)
  const body = { requestId: f.requestId, pickupToken: f.pickupToken, accessToken: result.accessToken }
  expect(() => flows.abandon({ ...body, accessToken: secret() })).toThrow('DEVICE_LOGIN_INVALID')
  expect(store.authenticate(result.accessToken)).toBeDefined()
  now = f.expiresAt + 1
  expect(flows.abandon(body)).toEqual({ status: 'cancelled' })
  expect(() => store.authenticate(result.accessToken)).toThrow()
  expect(() => store.refreshOwner(f.device.deviceId, result.refreshToken)).toThrow()
  expect(store.list()).toHaveLength(0)
})
it('preserves an existing registration when a storefront attempt reuses its identity', async () => {
  const f = start(undefined, 'international')
  const old = store.register(flows.browser(f.browserToken).device)
  flows.complete(f.browserToken, store.legacyUserId)
  await expect(flows.exchange(exchange(f), ensure)).rejects.toThrow('DEVICE_LOGIN_CONFLICT')
  expect(store.authenticate(old.accessToken).descriptor.deviceId).toBe(f.device.deviceId)
  expect(store.refreshOwner(f.device.deviceId, old.refreshToken)).toBe(store.legacyUserId)
})
it('does not abandon a newer registration of the same device', async () => {
  const f = start(undefined, 'mainland')
  flows.complete(f.browserToken, store.legacyUserId)
  const result = await flows.exchange(exchange(f), ensure)
  const newer = store.register(store.list()[0]!.descriptor)
  expect(() => flows.abandon({ requestId: f.requestId, pickupToken: f.pickupToken, accessToken: result.accessToken })).toThrow('DEVICE_LOGIN_CONFLICT')
  expect(store.authenticate(newer.accessToken)).toBeDefined()
})
it('cancels and expires even while account verification is pending; restart drops pending authority', async () => {
  for (const action of ['cancel', 'expire'] as const) {
    const f = start(); flows.complete(f.browserToken, store.legacyUserId)
    let resume!: () => void
    const pending = flows.exchange(exchange(f), () => new Promise<void>(r => { resume = r }))
    if (action === 'cancel') flows.cancel(f); else now += 600001
    resume()
    await expect(pending).rejects.toThrow(action === 'cancel' ? 'DEVICE_LOGIN_CANCELLED' : 'DEVICE_LOGIN_EXPIRED')
    expect(flows.poll(f).status).toBe(action === 'cancel' ? 'cancelled' : 'expired')
  }
  expect(store.list()).toHaveLength(0)
  const f = start()
  const restarted = new DeviceLogins(store, 'https://remote.example')
  expect(() => restarted.poll(f)).toThrow('DEVICE_LOGIN_INVALID')
})
it('rejects unconfigured redirects and upstream disabled accounts; recovery is bounded', async () => {
  expect(() => start('https://attacker.example')).toThrow('DEVICE_LOGIN_REDIRECT_DENIED')
  const f = start(); flows.complete(f.browserToken, store.legacyUserId)
  await expect(flows.exchange(exchange(f), async () => { throw Error('ACCOUNT_DISABLED') })).rejects.toThrow('ACCOUNT_DISABLED')
  expect(store.list()).toHaveLength(0)
  await flows.exchange(exchange(f), ensure)
  now += 60001
  await expect(flows.exchange(exchange(f), ensure)).rejects.toThrow('DEVICE_LOGIN_EXPIRED')
})
