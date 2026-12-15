import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { copyFileSync, constants, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { accountDeviceDescriptorSchema, liveActivityStateReportSchema, liveActivityStateSchema, type AccountDeviceDescriptor } from '@dsh-remote/protocol'
import { liveActivityAps, liveActivityEndAps, apnsAlertFor, TERMINAL_STATES, type ApnsAlert, type ApnsResult } from './apns.js'
import { androidShouldAlert, fcmExpiresAt, type FcmResult } from './fcm.js'
import { z } from 'zod'

export class ApiError extends Error {
  constructor(readonly code: string, readonly status = 400) { super(code) }
}
export const hash = (value: string): string => createHash('sha256').update(value).digest('hex')
export const secret = (): string => randomBytes(32).toString('base64url')
export const equal = (left: string, right: string): boolean => timingSafeEqual(Buffer.from(hash(left)), Buffer.from(hash(right)))
const tokenSchema = z.object({
  kind: z.enum(['access', 'refresh']), deviceId: z.string(), expires: z.number(), used: z.boolean(),
  recovery: z.object({ nonce: z.string().regex(/^[A-Za-z0-9_-]{43}$/), accessExpires: z.number().int().positive() }).optional(),
})
const savedDeviceSchema = z.object({ ownerId: z.string(), descriptor: accountDeviceDescriptorSchema, revoked: z.boolean(), lastSeenAt: z.number() })
const liveActivityRecordSchema = z.object({ hostDeviceId: z.string(), revision: z.number().int().positive().safe(), state: liveActivityStateSchema, occurredAt: z.number().int().positive().safe(), sinceMs: z.number().int().nonnegative().safe().optional(), source: z.enum(['dsh', 'claude', 'codex']).optional(), initiator: z.enum(['local', 'remote', 'unknown']).optional() })
/** The Host's "notify my phone" preference, stored per (ownerId, hostDeviceId) so one account
 *  with several Hosts keeps independent switches. `deviceIds` are the phones the Host owner
 *  chose to receive plain alerts; `events` mirrors the device-side alert toggles. Absence means
 *  the feature is off — an un-migrated Host never fans out to its owner's phones. */
const hostNotificationPreferenceSchema = z.object({ ownerId: z.string(), hostDeviceId: z.string(), enabled: z.boolean().default(false), deviceIds: z.array(z.string().min(1)).default([]), events: z.object({ approval: z.boolean().default(true), question: z.boolean().default(true), done: z.boolean().default(true), failed: z.boolean().default(true) }).default({ approval: true, question: true, done: true, failed: true }) })
type HostNotificationPreference = z.infer<typeof hostNotificationPreferenceSchema>
/** The event toggles a Host checks when it has never saved a preference (the spec's "default on"
 *  for approval/question/done/failed). A fresh install reads this until the Host writes its own. */
export const PLAIN_ALERT_EVENTS_DEFAULT: { approval: boolean; question: boolean; done: boolean; failed: boolean } = { approval: true, question: true, done: true, failed: true }
const liveActivityPermissionSchema = z.object({ hostDeviceId: z.string(), devices: z.array(z.string().min(1)) })
const liveActivityBindingSchema = z.object({ hostDeviceId: z.string(), runRef: z.string(), iosDeviceId: z.string(), activityId: z.string(), pushToken: z.string(), environment: z.string(), revision: z.number().int().nonnegative().safe(), pendingRevision: z.number().int().nonnegative().safe().optional(), pendingToken: z.string().optional(), permanentRevision: z.number().int().nonnegative().safe().optional(), permanentReason: z.string().max(64).optional(), nextRetryAt: z.number().int().nonnegative().safe().optional(), retryCount: z.number().int().nonnegative().safe().optional(), terminalEndRevision: z.number().int().nonnegative().safe().optional(), endDueAt: z.number().int().nonnegative().safe().optional(), terminalState: liveActivityRecordSchema.optional(), pushInFlight: z.boolean().optional() })
const userSchema = z.object({ account: z.string(), provider: z.enum(['legacy', 'xcodex', 'wechat']), grant: z.string().optional() })
const androidFcmDeviceSchema = z.object({ ownerId: z.string(), deviceId: z.string(), fcmToken: z.string(), prefs: z.object({ enabled: z.boolean(), live: z.boolean(), approval: z.boolean(), question: z.boolean(), done: z.boolean(), failed: z.boolean() }).default({ enabled: true, live: true, approval: true, question: true, done: true, failed: true }), updatedAt: z.number() })
const androidRunDeliverySchema = z.object({ hostDeviceId: z.string(), runRef: z.string(), deviceId: z.string(), deliveredRevision: z.number().int().nonnegative().safe(), occurredAt: z.number().int().nonnegative().safe(), pendingRevision: z.number().int().nonnegative().safe().optional(), pushInFlight: z.boolean().optional(), retryCount: z.number().int().nonnegative().safe().optional(), nextRetryAt: z.number().int().nonnegative().safe().optional(), permanentFailedRevision: z.number().int().nonnegative().safe().optional(), lastSeenState: z.string().max(32).optional() })
const iosApnsDeviceSchema = z.object({ ownerId: z.string(), deviceId: z.string(), apnsToken: z.string().min(1).max(4096), environment: z.string().min(1).max(64), prefs: z.object({ enabled: z.boolean(), live: z.boolean(), approval: z.boolean(), question: z.boolean(), done: z.boolean(), failed: z.boolean() }).default({ enabled: true, live: true, approval: true, question: true, done: true, failed: true }), updatedAt: z.number() })
const iosApnsRunSchema = z.object({ hostDeviceId: z.string(), runRef: z.string(), deviceId: z.string(), occurredAt: z.number().int().nonnegative().safe(), lastSeenState: z.string().max(32).optional(), failedState: z.string().max(32).optional(), pushInFlight: z.boolean().optional(), retryCount: z.number().int().nonnegative().safe().optional(), nextRetryAt: z.number().int().nonnegative().safe().optional() })
const stateSchema = z.object({ version: z.literal(2), users: z.record(z.string(), userSchema), account: z.string(), salt: z.string(), verifier: z.string(), devices: z.record(z.string(), savedDeviceSchema), tokens: z.record(z.string(), tokenSchema), liveActivity: z.record(z.string(), liveActivityRecordSchema).default({}), liveActivityPermissions: z.record(z.string(), liveActivityPermissionSchema).default({}), liveActivityBindings: z.record(z.string(), liveActivityBindingSchema).default({}), androidFcmDevices: z.record(z.string(), androidFcmDeviceSchema).default({}), androidRunDeliveries: z.record(z.string(), androidRunDeliverySchema).default({}), iosApnsDevices: z.record(z.string(), iosApnsDeviceSchema).default({}), iosApnsRuns: z.record(z.string(), iosApnsRunSchema).default({}), hostNotificationPreferences: z.record(z.string(), hostNotificationPreferenceSchema).default({}) })
type SavedDevice = z.infer<typeof savedDeviceSchema>
type SavedToken = z.infer<typeof tokenSchema>
export type LiveActivityRecord = z.infer<typeof liveActivityRecordSchema>
export type LiveActivityPermission = z.infer<typeof liveActivityPermissionSchema>
export type LiveActivityBinding = z.infer<typeof liveActivityBindingSchema>
export type AndroidFcmDevice = z.infer<typeof androidFcmDeviceSchema>
export type AndroidRunDelivery = z.infer<typeof androidRunDeliverySchema>
export type IosApnsDevice = z.infer<typeof iosApnsDeviceSchema>
export type IosApnsRun = z.infer<typeof iosApnsRunSchema>

// Domain-separated HMACs keyed by the presented bearer, NOT its stored digest.
// The nonce alone cannot recover credentials from a copy of state.json.
function successor(token: string, nonce: string, deviceId: string) {
  const derive = (kind: string) => createHmac('sha256', token)
    .update(JSON.stringify(['ds-harness-remote/refresh/v1', deviceId, nonce, kind])).digest('base64url')
  return { accessToken: derive('access'), refreshToken: derive('refresh') }
}

/** Single-process store. Device token digests, public identities and encrypted upstream grants reach disk. */
export class Store {
  private state: z.infer<typeof stateSchema>
  onUserInvalidate: (id: string) => void = () => {}
  onInvalidate: (id: string) => void = () => {}
  /** APNs push sender injected by the delivery path; absent when no sender is wired (local-only).
   *  Returns a classified outcome: accepted (advance the delivered revision), unregistered
   *  (revoke this binding), retryable (back off and retry), permanent (stop retrying). */
  private liveActivityPushSender?: (binding: LiveActivityBinding, state: LiveActivityRecord, aps?: Record<string, unknown>) => Promise<ApnsResult> | ApnsResult
  /** Android FCM Data-only push sender injected by the delivery path; absent when no FCM config
   *  is wired. Same classified-outcome contract as the APNs sender. */
  private androidFcmPushSender?: (fcmToken: string, data: Record<string, string>) => Promise<FcmResult> | FcmResult
  /** iOS alert push sender (the App's device-token channel); absent when no APNs config is wired. */
  private iosApnsAlertSender?: (deviceToken: string, alert: ApnsAlert) => Promise<ApnsResult> | ApnsResult
  readonly legacyUserId: string
  checkUser: (id: string) => void = () => {}
  /** The retry loop is driven by a clock the test can advance; a production clock is Date.now. */
  private liveActivityNowMs: () => number
  /** The per-binding APNs backoff schedule (exponential, capped) and the terminal end window. */
  private readonly liveActivityBackoffMs: (attempt: number) => number
  private readonly liveActivityEndDelayMs: number
  setLiveActivityPushSender(sender: ((binding: LiveActivityBinding, state: LiveActivityRecord, aps?: Record<string, unknown>) => Promise<ApnsResult> | ApnsResult) | undefined): void {
    this.liveActivityPushSender = sender
  }
  /** Bind the Android FCM Data-only push sender. Absent when no FCM credentials are configured;
   *  the Server still stores state and permissions but the fan-out is a no-op. */
  setAndroidFcmPushSender(sender: ((fcmToken: string, data: Record<string, string>) => Promise<FcmResult> | FcmResult) | undefined): void {
    this.androidFcmPushSender = sender
  }
  /** Bind the iOS alert push sender. Absent when no APNs credentials are configured; the Server
   *  still stores device tokens but the fan-out is a no-op. */
  setIosApnsAlertSender(sender: ((deviceToken: string, alert: ApnsAlert) => Promise<ApnsResult> | ApnsResult) | undefined): void {
    this.iosApnsAlertSender = sender
  }
  /** Test-only clock seam for the retry loop; production uses Date.now. */
  setLiveActivityClock(nowMs: () => number): void { this.liveActivityNowMs = nowMs }
  constructor(private readonly file: string, readonly account: string, password: string) {
    this.liveActivityNowMs = () => Date.now()
    this.liveActivityBackoffMs = attempt => Math.min(60_000, Math.max(1_000, 1_000 * 2 ** Math.max(0, attempt - 1)))
    this.liveActivityEndDelayMs = 3_600_000
    this.legacyUserId = 'legacy:' + hash(account)
    let raw = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined
    if (raw?.version === 1) {
      const legacy = z.object({ version: z.literal(1), account: z.string(), salt: z.string(), verifier: z.string(), devices: z.record(z.string(), savedDeviceSchema.omit({ ownerId: true })), tokens: z.record(z.string(), tokenSchema) }).parse(raw)
      const ownerId = 'legacy:' + hash(legacy.account)
      // Exclusive backup before the first v2 write. Never overwrite a prior recovery copy.
      if (existsSync(file + '.v1-backup')) {
        if (!readFileSync(file).equals(readFileSync(file + '.v1-backup'))) throw Error('Migration backup differs; manual recovery required')
      } else copyFileSync(file, file + '.v1-backup', constants.COPYFILE_EXCL)
      raw = { ...legacy, version: 2, users: { [ownerId]: { account: legacy.account, provider: 'legacy' } }, devices: Object.fromEntries(Object.entries(legacy.devices).map(([id, d]) => [id, { ...d, ownerId }])) }
    }
    const previous = raw === undefined ? undefined : stateSchema.parse(raw)
    if (previous) for (const d of Object.values(previous.devices)) if (!Object.hasOwn(previous.users, d.ownerId)) throw new Error('Invalid device owner')
    const salt = previous?.salt ?? secret()
    const verifier = scryptSync(password, salt, 32).toString('hex')
    this.state = previous ?? { version: 2, users: {}, account, salt, verifier, devices: {}, tokens: {}, liveActivity: {}, liveActivityPermissions: {}, liveActivityBindings: {}, androidFcmDevices: {}, androidRunDeliveries: {}, iosApnsDevices: {}, iosApnsRuns: {}, hostNotificationPreferences: {} }
    const oldOwner = 'legacy:' + hash(this.state.account)
    if (this.state.account !== account || !equal(this.state.verifier, verifier)) {
      for (const [key, token] of Object.entries(this.state.tokens)) if (this.state.devices[token.deviceId]?.ownerId === oldOwner) delete this.state.tokens[key]
    }
    if (this.state.account !== account) {
      for (const [id, device] of Object.entries(this.state.devices)) if (device.ownerId === oldOwner) delete this.state.devices[id]
      delete this.state.users[oldOwner]
    }
    this.state.users[this.legacyUserId] = { account, provider: 'legacy' }
    Object.assign(this.state, { account, verifier })
    // A push marked in-flight (pushInFlight) was interrupted by a crash or hard stop. The
    // in-memory flag cannot be recovered from disk, so a stale true would block every redeliver
    // of that binding's pending revision forever. Clear it on load; the pending revision and
    // backoff state persist with the binding, so the retry loop re-drives it after restart.
    for (const binding of Object.values(this.state.liveActivityBindings)) if (binding.pushInFlight === true) delete binding.pushInFlight
    this.save()
  }
  private save(): void {
    mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 })
    const tmp = `${this.file}.tmp`
    writeFileSync(tmp, JSON.stringify(this.state), { mode: 0o600 })
    renameSync(tmp, this.file)
  }
  get(id: string): SavedDevice {
    const d = Object.hasOwn(this.state.devices, id) ? this.state.devices[id] : undefined
    if (!d) throw new ApiError('DEVICE_NOT_FOUND', 404)
    if (d.revoked) throw new ApiError('DEVICE_REVOKED', 403)
    return d
  }
  user(id: string) {
    if (!Object.hasOwn(this.state.users, id)) throw new ApiError('AUTH_INVALID', 401)
    return this.state.users[id]!
  }
  users() { return Object.entries(this.state.users) }
  setUser(id: string, account: string, grant: string) {
    if (!id.startsWith('xcodex:')) throw new ApiError('AUTH_INVALID', 401)
    const previous = this.state.users[id]
    if (!previous && Object.keys(this.state.users).length >= 4096) throw new ApiError('RATE_LIMITED', 429)
    this.state.users[id] = { account, provider: 'xcodex', grant }
    try { this.save() } catch (e) { if (previous) this.state.users[id] = previous; else delete this.state.users[id]; throw e }
  }
  setWechatUser(id: string, account: string) {
    if (!id.startsWith('wechat:')) throw new ApiError('AUTH_INVALID', 401)
    const previous = this.state.users[id]
    if (!previous && Object.keys(this.state.users).length >= 4096) throw new ApiError('RATE_LIMITED', 429)
    this.state.users[id] = { account, provider: 'wechat' }
    try { this.save() } catch (e) { if (previous) this.state.users[id] = previous; else delete this.state.users[id]; throw e }
  }
  invalidateUser(id: string) {
    this.onUserInvalidate(id)
    for (const d of Object.values(this.state.devices)) if (d.ownerId === id) this.invalidate(d.descriptor.deviceId)
  }
  /** Reassign a stale identity's devices to the re-derived identity of the same person. */
  migrateUser(from: string, to: string) {
    if (!Object.hasOwn(this.state.users, from) || !Object.hasOwn(this.state.users, to)) return
    for (const d of Object.values(this.state.devices)) if (d.ownerId === from) d.ownerId = to
    delete this.state.users[from]
    this.save()
  }
  checkDevice(id: string) { const device = this.get(id); this.checkUser(device.ownerId); return device }
  owned(id: string, ownerId: string) {
    const d = Object.hasOwn(this.state.devices, id) ? this.state.devices[id] : undefined
    if (!d || d.ownerId !== ownerId) throw new ApiError('DEVICE_NOT_FOUND', 404)
    return this.get(id)
  }
  sameOwner(a: string, b: string) {
    const source = this.checkDevice(a), target = this.checkDevice(b)
    if (source.ownerId !== target.ownerId) throw new ApiError('MEMBERSHIP_REQUIRED', 403)
  }
  list(ownerId = this.legacyUserId): SavedDevice[] { return Object.values(this.state.devices).filter(d => !d.revoked && d.ownerId === ownerId) }
  register(descriptor: AccountDeviceDescriptor, ownerId = this.legacyUserId): ReturnType<Store['issue']> {
    this.user(ownerId)
    const old = this.state.devices[descriptor.deviceId]
    if (old && old.ownerId !== ownerId) throw new ApiError('DEVICE_NOT_FOUND', 404)
    if (old?.revoked) throw new ApiError('DEVICE_REVOKED', 403)
    if (old && (old.descriptor.identityKey !== descriptor.identityKey || old.descriptor.role !== descriptor.role)) throw new ApiError('PEER_IDENTITY_MISMATCH', 409)
    if (!old && (Object.keys(this.state.devices).length >= 4096 || this.list(ownerId).length >= 256)) throw new ApiError('RATE_LIMITED', 429)
    this.state.devices[descriptor.deviceId] = { ownerId, descriptor, revoked: false, lastSeenAt: old?.lastSeenAt ?? 0 }
    this.invalidate(descriptor.deviceId)
    return this.issue(descriptor.deviceId)
  }
  private issue(deviceId: string, refreshTokenExpiresAt = Date.now() + 30 * 86400_000, previous?: { token: string; record: SavedToken }) {
    const tokens = { ...this.state.tokens }
    for (const [key, value] of Object.entries(tokens)) if (value.expires <= Date.now()) delete tokens[key]
    if (Object.keys(tokens).length + 2 > 16384) throw new ApiError('RATE_LIMITED', 429)
    const accessTokenExpiresAt = Date.now() + 60 * 60_000
    const nonce = secret()
    const { accessToken, refreshToken } = previous
      ? successor(previous.token, nonce, deviceId)
      : { accessToken: secret(), refreshToken: secret() }
    if (previous) tokens[hash(previous.token)] = {
      ...previous.record, used: true, recovery: { nonce, accessExpires: accessTokenExpiresAt },
    }
    tokens[hash(accessToken)] = { kind: 'access', deviceId, expires: accessTokenExpiresAt, used: false }
    tokens[hash(refreshToken)] = { kind: 'refresh', deviceId, expires: refreshTokenExpiresAt, used: false }
    const before = this.state.tokens
    this.state.tokens = tokens
    // Commit consumption, recovery metadata and the successor together. A failed
    // write must leave the previous token usable both in memory and after restart.
    try { this.save() } catch (error) { this.state.tokens = before; throw error }
    return { accessToken, refreshToken, accessTokenExpiresAt, refreshTokenExpiresAt }
  }
  // Never revoke the device as a whole: a later registration or refresh owns its own credentials.
  abandonExchange(pair: { deviceId: string; accessToken: string; refreshToken: string }, created: boolean) {
    const { deviceId } = pair
    const a = hash(pair.accessToken), r = hash(pair.refreshToken)
    const { tokens, devices } = this.state
    const access = tokens[a], refresh = tokens[r], device = devices[deviceId]
    if (!device || access?.kind !== 'access' || access.deviceId !== deviceId || refresh?.kind !== 'refresh'
      || refresh.deviceId !== deviceId || refresh.used) throw new ApiError('DEVICE_LOGIN_CONFLICT', 409)
    delete tokens[a]; delete tokens[r]
    if (created && !device.lastSeenAt && !Object.values(tokens).some(t => t.deviceId === deviceId)) delete devices[deviceId]
    try { this.save() } catch (error) {
      tokens[a] = access; tokens[r] = refresh; devices[deviceId] = device
      throw error
    }
    this.onInvalidate(deviceId)
  }
  authenticate(token: string): SavedDevice {
    const record = this.state.tokens[hash(token)]
    if (!record || record.kind !== 'access') throw new ApiError('AUTH_INVALID', 401)
    if (record.expires <= Date.now()) throw new ApiError('TOKEN_EXPIRED', 401)
    return this.get(record.deviceId)
  }
  refreshOwner(deviceId: string, token: string) {
    const record = this.state.tokens[hash(token)]
    if (!record || record.kind !== 'refresh' || record.deviceId !== deviceId) throw new ApiError('AUTH_INVALID', 401)
    if (record.expires <= Date.now()) throw new ApiError('TOKEN_EXPIRED', 401)
    return this.get(deviceId).ownerId
  }
  refresh(deviceId: string, token: string) {
    this.get(deviceId)
    const record = this.state.tokens[hash(token)]
    if (!record || record.kind !== 'refresh' || record.deviceId !== deviceId) throw new ApiError('AUTH_INVALID', 401)
    if (record.expires <= Date.now()) throw new ApiError('TOKEN_EXPIRED', 401)
    if (!record.used) return this.issue(deviceId, record.expires, { token, record })
    // Legacy consumed tokens have no recovery record. Reject them without
    // invalidating credentials that may already be in use by this device.
    if (!record.recovery) throw new ApiError('AUTH_INVALID', 401)
    const pair = successor(token, record.recovery.nonce, deviceId)
    const next = this.state.tokens[hash(pair.refreshToken)]
    if (!next || next.kind !== 'refresh' || next.deviceId !== deviceId || next.expires !== record.expires) {
      throw new ApiError('INTERNAL_ERROR', 503)
    }
    if (next.used) throw new ApiError('AUTH_INVALID', 401)
    const access = this.state.tokens[hash(pair.accessToken)]
    if (access ? access.kind !== 'access' || access.deviceId !== deviceId || access.expires !== record.recovery.accessExpires
      : record.recovery.accessExpires > Date.now()) throw new ApiError('INTERNAL_ERROR', 503)
    // Return the original expiry, including an expired access bearer. The
    // recovered, still-valid refresh token can then rotate normally.
    return { ...pair, accessTokenExpiresAt: record.recovery.accessExpires, refreshTokenExpiresAt: next.expires }
  }
  invalidate(deviceId: string): void {
    for (const [key, value] of Object.entries(this.state.tokens)) if (value.deviceId === deviceId) delete this.state.tokens[key]
    this.onInvalidate(deviceId)
    this.save()
  }
  revoke(id: string): void {
    this.get(id).revoked = true
    this.invalidate(id)
    // Unbinding a device must stop it receiving live-activity pushes, not just log it out.
    // clearLiveActivityForDevice strips the device's (runRef, deviceId) permissions, and the
    // binding rebuild drops its iOS ActivityKit cards (and, once the androidFcmBindings field
    // exists, its FCM deliveries). invalidate() already marked the device revoked, so any
    // late in-flight push for it is discarded by the delivery filter, not just the next report.
    this.clearLiveActivityForDevice(id)
    const before = this.state.liveActivityBindings
    const next: Record<string, LiveActivityBinding> = {}
    for (const [key, binding] of Object.entries(this.state.liveActivityBindings)) {
      if (binding.iosDeviceId !== id) next[key] = binding
    }
    this.state.liveActivityBindings = next
    // Android FCM: drop the device's whole-token registration and every pending delivery row for it.
    delete this.state.androidFcmDevices[id]
    for (const [key, delivery] of Object.entries(this.state.androidRunDeliveries)) {
      if (delivery.deviceId === id) delete this.state.androidRunDeliveries[key]
    }
    delete this.state.iosApnsDevices[id]
    for (const [key, run] of Object.entries(this.state.iosApnsRuns)) {
      if (run.deviceId === id) delete this.state.iosApnsRuns[key]
    }
    this.save()
  }
  rename(id: string, name: string): void {
    this.get(id).descriptor.name = name
    this.save()
  }
  touch(id: string, clientVersion?: string, harnessVersion?: string): void {
    const d = this.get(id)
    d.lastSeenAt = Date.now()
    if (clientVersion) d.descriptor.clientVersion = clientVersion.slice(0, 64)
    if (d.descriptor.role === 'host' && harnessVersion) d.descriptor.harnessVersion = harnessVersion.slice(0, 64)
    this.save()
  }
  /** Host -> Server turn state report (protocol section 3.2). The authenticated Host atomically
   * claims ownership of a new runRef and stores the latest state. A revision that does not
   * advance is dropped. A runRef already owned by a different Host is rejected; the caller
   * must hold that Host's credential. */
  reportLiveActivity(hostDeviceId: string, report: unknown): { stored: boolean } {
    const parsed = liveActivityStateReportSchema.parse(report)
    // A runRef owned by another Host is rejected — checked against whichever was established
    // first (a permission may predate the first state report, so the state record alone is not
    // the whole ownership picture).
    const owner = this.runRefOwner(parsed.runRef)
    if (owner !== undefined && owner !== hostDeviceId) throw new ApiError('RUN_NOT_OWNED_BY_HOST', 409)
    const record = this.state.liveActivity[parsed.runRef]
    // A duplicate or late revision neither claims ownership nor overwrites the newer state.
    if (record && record.revision >= parsed.revision) return { stored: false }
    const before = this.state.liveActivity
    this.state.liveActivity = {
      ...before,
      [parsed.runRef]: { hostDeviceId, revision: parsed.revision, state: parsed.state, occurredAt: parsed.occurredAt,
        ...(parsed.sinceMs === undefined ? {} : { sinceMs: parsed.sinceMs }),
        ...(parsed.source === undefined ? {} : { source: parsed.source }),
        ...(parsed.initiator === undefined ? {} : { initiator: parsed.initiator }) },
    }
    try { this.save() } catch (error) { this.state.liveActivity = before; throw error }
    this.deliverLiveActivityUpdate(hostDeviceId, parsed.runRef)
    // Android FCM fan-out runs in parallel with the iOS delivery. A phone that has both an
    // ActivityKit card and an FCM registration receives one push on each channel.
    this.deliverAndroidFcmUpdate(hostDeviceId, parsed.runRef)
    // iOS alerts go to every iPhone of the Host's account, independent of any Live Activity
    // subscription: a banner must reach a phone that never opened (or already left) this run.
    this.deliverIosApnsAlert(parsed.runRef)
    // A terminal report captures the terminal state on every pending binding so the delayed end
    // push (protocol section 4: display the terminal state, then send an `end` from a recoverable
    // deferred task) carries it even if the run is replaced before the end is due.
    this.endLiveActivity(hostDeviceId, parsed.runRef)
    return { stored: true }
  }
  /** Host -> Server subscription permission (protocol section 3.1). Idempotent per (runRef,
   *  iosDeviceId); a runRef owned by another Host is rejected. Permissions survive a runRef
   *  with no state yet, so an iOS device may register an activity before the first report. */
  registerLiveActivityPermission(hostDeviceId: string, input: unknown): { granted: boolean } {
    const parsed = z.object({ runRef: z.string().min(1).max(64), deviceId: z.string().min(1).max(128) }).strict().parse(input)
    // Ownership is checked against the same rule as the state report: whichever was established
    // first (a state record or an existing permission). Without this, a Host could register a
    // permission on a runRef already owned by another Host's state, or vice versa.
    const owner = this.runRefOwner(parsed.runRef)
    if (owner !== undefined && owner !== hostDeviceId) throw new ApiError('RUN_NOT_OWNED_BY_HOST', 409)
    const permission = this.state.liveActivityPermissions[parsed.runRef]
    const already = permission?.devices.includes(parsed.deviceId) === true
    if (already) return { granted: true }
    const before = this.state.liveActivityPermissions
    this.state.liveActivityPermissions = {
      ...before,
      [parsed.runRef]: { hostDeviceId, devices: [...(permission?.devices ?? []), parsed.deviceId] },
    }
    try { this.save() } catch (error) { this.state.liveActivityPermissions = before; throw error }
    return { granted: true }
  }
  /** Revoke every permission and activity binding for a device (protocol section 3.4 unbound). */
  clearLiveActivityForDevice(deviceId: string): void {
    let changed = false
    const permissions: Record<string, LiveActivityPermission> = {}
    for (const [runRef, permission] of Object.entries(this.state.liveActivityPermissions)) {
      const devices = permission.devices.filter(candidate => candidate !== deviceId)
      if (devices.length === permission.devices.length) { permissions[runRef] = permission; continue }
      changed = true
      if (devices.length > 0) permissions[runRef] = { ...permission, devices }
    }
    this.state.liveActivityPermissions = permissions
    if (changed) this.save()
  }
  /** iOS -> Server activity registration/rotation (protocol section 3.3). The binding key is the
   *  (hostDeviceId, runRef, iosDeviceId, activityId) quadruple, so two phones on the same runRef
   *  never overwrite each other. The pushToken is stored verbatim; environment must match the
   *  deployment. A stale-token revocation response only removes the binding whose pushToken
   *  matches the revoked one, so a late response cannot delete a rotated binding. */
  registerLiveActivityActivity(hostDeviceId: string, input: unknown): { bound: boolean } {
    const parsed = z.object({
      runRef: z.string().min(1).max(64),
      iosDeviceId: z.string().min(1).max(128),
      activityId: z.string().min(1).max(128),
      pushToken: z.string().min(1).max(2048),
      environment: z.string().min(1).max(64),
    }).strict().parse(input)
    // The host must own this runRef (established by 3.2) or hold a permission for it (3.1).
    const record = this.state.liveActivity[parsed.runRef]
    const permission = this.state.liveActivityPermissions[parsed.runRef]
    if (record && record.hostDeviceId !== hostDeviceId) throw new ApiError('RUN_NOT_OWNED_BY_HOST', 409)
    if (!record && !permission) throw new ApiError('RUN_NOT_OWNED_BY_HOST', 409)
    const key = `${hostDeviceId}|${parsed.runRef}|${parsed.iosDeviceId}|${parsed.activityId}`
    const existing = this.state.liveActivityBindings[key]
    if (existing && existing.pushToken === parsed.pushToken) return { bound: true }
    const before = this.state.liveActivityBindings
    // A freshly-registered activity has not received any state yet; revision 0 means the
    // delivery fan-out will catch it up with the turn's current state on the next report.
    this.state.liveActivityBindings = {
      ...before,
      [key]: { hostDeviceId, runRef: parsed.runRef, iosDeviceId: parsed.iosDeviceId, activityId: parsed.activityId, pushToken: parsed.pushToken, environment: parsed.environment, revision: 0 },
    }
    try { this.save() } catch (error) { this.state.liveActivityBindings = before; throw error }
    this.deliverLiveActivityUpdate(hostDeviceId, parsed.runRef)
    // A phone that registers (or rotates its token) AFTER the turn already reported a terminal
    // state catches up to the terminal display above but would otherwise never be scheduled for
    // the delayed `end`. endLiveActivity no-ops when the current state is not terminal, so this
    // only arms the end for a terminal run — the rotated binding (new token) is the one that
    // receives it once its window elapses.
    this.endLiveActivity(hostDeviceId, parsed.runRef)
    return { bound: true }
  }
  /** A late APNs response revoking an old pushToken must only remove the binding whose
   *  pushToken still matches the revoked one. A rotated binding with a newer token is kept. */
  revokeLiveActivityToken(hostDeviceId: string, input: unknown): { revoked: boolean } {
    const parsed = z.object({
      runRef: z.string().min(1).max(64),
      iosDeviceId: z.string().min(1).max(128),
      pushToken: z.string().min(1).max(2048),
    }).strict().parse(input)
    const before = this.state.liveActivityBindings
    const next: Record<string, LiveActivityBinding> = {}
    let removed = false
    for (const [key, binding] of Object.entries(this.state.liveActivityBindings)) {
      if (binding.hostDeviceId === hostDeviceId && binding.runRef === parsed.runRef && binding.iosDeviceId === parsed.iosDeviceId && binding.pushToken === parsed.pushToken) {
        removed = true
        continue
      }
      next[key] = binding
    }
    if (!removed) return { revoked: false }
    this.state.liveActivityBindings = next
    try { this.save() } catch (error) { this.state.liveActivityBindings = before; throw error }
    return { revoked: true }
  }
  /** iOS -> Server end-of-subscription (protocol section 3.4). `dismissed` removes the single
   *  binding; `unbound` removes every binding and permission for the device and stops the retry
   *  queue; `token-invalid` removes only the binding whose pushToken matches. */
  endLiveActivitySubscription(hostDeviceId: string, input: unknown): { ended: boolean } {
    const parsed = z.object({
      runRef: z.string().min(1).max(64),
      iosDeviceId: z.string().min(1).max(128),
      activityId: z.string().min(1).max(128),
      pushToken: z.string().min(1).max(2048).optional(),
      reason: z.enum(['dismissed', 'unbound', 'token-invalid']),
    }).strict().parse(input)
    if (parsed.reason === 'unbound') {
      this.clearLiveActivityForDevice(parsed.iosDeviceId)
      const before = this.state.liveActivityBindings
      const next: Record<string, LiveActivityBinding> = {}
      // unbound removes only the unbinding device's own bindings — on any Host. Rebuilding the
      // table by keeping "same Host AND a different phone" would drop every other Host's bindings
      // entirely (a P0: one phone unbinding stops every unrelated phone's Live Activity). The
      // filter must keep every binding that is not this device's.
      for (const [key, binding] of Object.entries(this.state.liveActivityBindings)) {
        if (binding.iosDeviceId !== parsed.iosDeviceId) next[key] = binding
      }
      this.state.liveActivityBindings = next
      this.save()
      return { ended: true }
    }
    const before = this.state.liveActivityBindings
    const next: Record<string, LiveActivityBinding> = {}
    let removed = false
    for (const [key, binding] of Object.entries(this.state.liveActivityBindings)) {
      const matches = binding.hostDeviceId === hostDeviceId
        && binding.runRef === parsed.runRef
        && binding.iosDeviceId === parsed.iosDeviceId
        && binding.activityId === parsed.activityId
      const tokenMatches = parsed.pushToken === undefined || binding.pushToken === parsed.pushToken
      if (matches && tokenMatches) { removed = true; continue }
      next[key] = binding
    }
    if (!removed) return { ended: false }
    this.state.liveActivityBindings = next
    try { this.save() } catch (error) { this.state.liveActivityBindings = before; throw error }
    return { ended: true }
  }
  /** All bindings valid for a (hostDeviceId, runRef): used by the delivery path to fan out. */
  liveActivityBindingsFor(hostDeviceId: string, runRef: string): readonly LiveActivityBinding[] {
    return Object.values(this.state.liveActivityBindings).filter(binding => binding.hostDeviceId === hostDeviceId && binding.runRef === runRef)
  }
  /** The Host that registered the (runRef, iosDeviceId) permission. Returns undefined when the
   *  phone has no permission on that runRef. This is how the iOS endpoints locate the Host
   *  without trusting a hostDeviceId from the phone: the Host named itself when it registered
   *  the permission in section 3.1. */
  hostForPermission(runRef: string, iosDeviceId: string): string | undefined {
    const permission = this.state.liveActivityPermissions[runRef]
    if (!permission || !permission.devices.includes(iosDeviceId)) return undefined
    return permission.hostDeviceId
  }
  /** The stored state for a runRef, if any. The delivery path reads it to build content-state. */
  liveActivityState(runRef: string): LiveActivityRecord | undefined {
    return this.state.liveActivity[runRef]
  }
  /** The Host that owns a runRef, from whichever was established first — the state record
   *  (section 3.2) or the permission record (section 3.1). Returns undefined when neither exists.
   *  This is the single ownership rule both entry points must obey, so "permission first" and
   *  "state first" cannot produce conflicting owners for the same runRef. */
  private runRefOwner(runRef: string): string | undefined {
    const state = this.state.liveActivity[runRef]
    if (state) return state.hostDeviceId
    return this.state.liveActivityPermissions[runRef]?.hostDeviceId
  }
  /** Fan out the current state of a runRef to every valid binding for that (hostDeviceId, runRef).
   *  Only bindings that have NOT yet delivered the live revision are pushed. Each gets a PENDING
   *  revision recorded first (the version still to be delivered); the delivered revision advances
   *  only when the sender reports an APNs acceptance (see confirmLiveActivityDelivery). A retryable
   *  failure leaves the pending state intact for the retry loop to pick up; an unregistered token
   *  revokes only that binding. A binding already pending the live revision is not re-pushed by a
   *  concurrent report of the same revision. Returns the number of pushes queued. */
  deliverLiveActivityUpdate(hostDeviceId: string, runRef: string): number {
    const sender = this.liveActivityPushSender
    if (!sender) return 0
    const state = this.state.liveActivity[runRef]
    if (!state) return 0
    const toSend = this.liveActivityBindingsFor(hostDeviceId, runRef)
      .filter(binding => binding.revision < state.revision && binding.pendingRevision !== state.revision && binding.pushInFlight !== true)
    if (toSend.length === 0) return 0
    const before = this.state.liveActivityBindings
    for (const binding of toSend) { binding.pendingRevision = state.revision; binding.pendingToken = binding.pushToken; binding.pushInFlight = true; binding.nextRetryAt = undefined; binding.retryCount = 0 }
    try { this.save() } catch { this.state.liveActivityBindings = before; return 0 }
    for (const binding of toSend) this.pushLiveActivity(hostDeviceId, runRef, binding, state, liveActivityAps(state))
    return toSend.length
  }
  /** Record a captured terminal state on every pending binding for the runRef so the delayed end
   *  push can carry it even if the run is replaced before the end is due. No-op when there is no
   *  sender (local-only) or no bindings yet. */
  endLiveActivity(hostDeviceId: string, runRef: string): void {
    const sender = this.liveActivityPushSender
    if (!sender) return
    const state = this.state.liveActivity[runRef]
    if (!state) return
    const terminal = TERMINAL_STATES.has(state.state)
    if (!terminal) return
    const before = this.state.liveActivityBindings
    // Capture the terminal state on every binding for the runRef so the delayed `end` can carry
    // it even if the run is replaced before the end is due. The end window itself is NOT armed
    // here — it is anchored to when each binding's terminal DISPLAY is actually accepted by APNs
    // (see confirmLiveActivityDelivery). Anchoring to schedule time would let one phone's late
    // registration/rotation reschedule every other phone's end (P2), and would start a phone's
    // window before its display even arrived (a long retry would end the card shortly after it
    // finally shows the terminal state).
    for (const binding of this.liveActivityBindingsFor(hostDeviceId, runRef)) {
      binding.terminalState = state
      binding.terminalEndRevision = state.revision
    }
    try { this.save() } catch { this.state.liveActivityBindings = before }
  }
  /** One pass of the retry loop: every binding that has NOT yet delivered the live revision and
   *  whose backoff has elapsed gets another push of the LIVE state. A fresh report re-delivers a
   *  higher revision immediately (deliverLiveActivityUpdate), so this only re-drives a binding
   *  that is still behind the live revision after a retryable failure. Returns the number of
   *  retries.
   *
   *  The match is `binding.revision < state.revision` (not yet delivered the live revision), NOT
   *  `pendingRevision === state.revision`. A higher revision reported while an older push is still
   *  in flight leaves the binding's pendingRevision pointing at the stale older revision; matching
   *  on equality would skip the binding forever and the newer state (e.g. waiting_approval) would
   *  never reach the phone. Matching on the delivered-vs-live gap re-drives the live state instead. */
  redeliverPendingLiveActivity(hostDeviceId: string, runRef: string): number {
    const sender = this.liveActivityPushSender
    if (!sender) return 0
    const state = this.state.liveActivity[runRef]
    if (!state) return 0
    const now = this.liveActivityNowMs()
    // A binding that permanently failed at a given revision (TopicDisallowed, ExpiredProviderToken,
    // …) is not auto-resent for that exact revision — the live state is still that failed version,
    // so re-driving it would loop forever on a credential/config error. A future, higher revision
    // is a distinct delivery and is not blocked by the marker.
    const toRetry = this.liveActivityBindingsFor(hostDeviceId, runRef)
      .filter(binding => binding.revision < state.revision && binding.pushInFlight !== true && binding.permanentRevision !== state.revision && (binding.nextRetryAt === undefined || binding.nextRetryAt <= now))
    if (toRetry.length === 0) return 0
    // Mark each retried binding in-flight and re-target its pending revision at the live state,
    // so a concurrent tick or report cannot double-push the same revision.
    const before = this.state.liveActivityBindings
    for (const binding of toRetry) { binding.pushInFlight = true; binding.pendingRevision = state.revision; binding.pendingToken = binding.pushToken }
    try { this.save() } catch { this.state.liveActivityBindings = before; for (const binding of toRetry) delete binding.pushInFlight; return 0 }
    for (const binding of toRetry) this.pushLiveActivity(hostDeviceId, runRef, binding, state, liveActivityAps(state))
    return toRetry.length
  }
  /** Every pending binding with a due retry or end across all runRefs. Driven by the store's
   *  own clock so a test can advance it and re-tick without touching the real timer. */
  tickLiveActivityDelivery(): number {
    let count = 0
    for (const [runRef, state] of Object.entries(this.state.liveActivity)) {
      count += this.redeliverPendingLiveActivity(state.hostDeviceId, runRef)
      count += this.deliverPendingLiveActivityEnd(state.hostDeviceId, runRef)
    }
    // Android FCM shares the same 1s tick as the iOS retry loop: re-drive pending FCM pushes
    // whose backoff has elapsed and prune stale delivery rows so the data file stays bounded.
    count += this.tickAndroidFcmDelivery()
    count += this.pruneStaleAndroidDeliveries()
    count += this.tickIosApnsAlerts()
    count += this.pruneStaleIosApnsRuns()
    return count
  }
  /** Emit the delayed terminal `end` push for a runRef whose display update was accepted and whose
   *  end window has elapsed. Re-reads the binding's current token and delivered revision, so a
   *  rotated binding (new token) is the one that receives the end, and the end is never pushed if
   *  the delivered revision has since moved past the terminal revision. */
  deliverPendingLiveActivityEnd(hostDeviceId: string, runRef: string): number {
    const sender = this.liveActivityPushSender
    if (!sender) return 0
    const now = this.liveActivityNowMs()
    const state = this.state.liveActivity[runRef]
    const toEnd = this.liveActivityBindingsFor(hostDeviceId, runRef)
      .filter(binding => {
        const terminal = binding.terminalState
        if (terminal === undefined || binding.endDueAt === undefined || binding.endDueAt > now) return false
        // The display of the terminal revision must already be accepted (delivered revision >=
        // terminal revision) and the terminal revision must still be the current one — a newer
        // report means the run changed and this end is stale.
        return binding.revision >= terminal.revision && binding.pushInFlight !== true && (state === undefined || state.revision === terminal.revision)
      })
    if (toEnd.length === 0) return 0
    for (const binding of toEnd) {
      const terminal = binding.terminalState!
      // The end carries the captured terminal state and a stale-date; a run replaced before the
      // end is due still gets an end for the original terminal revision.
      const aps = liveActivityEndAps({ ...terminal, hostDeviceId: binding.hostDeviceId })
      binding.pushInFlight = true
      binding.terminalEndRevision = terminal.revision
      void Promise.resolve(sender(binding, terminal, aps))
        .then(result => this.confirmLiveActivityEnd(hostDeviceId, runRef, binding.iosDeviceId, binding.activityId, binding.pushToken, result))
        .catch(() => this.confirmLiveActivityEnd(hostDeviceId, runRef, binding.iosDeviceId, binding.activityId, binding.pushToken, { outcome: 'retryable' }))
    }
    return toEnd.length
  }
  /** Push one binding and record the classified outcome. The binding is marked in-flight first and
   *  the in-flight flag is cleared on completion so a concurrent report or tick cannot double-push
   *  the same pending revision. */
  private pushLiveActivity(hostDeviceId: string, runRef: string, binding: LiveActivityBinding, state: LiveActivityRecord, aps: Record<string, unknown>): void {
    const sender = this.liveActivityPushSender!
    void Promise.resolve(sender(binding, state, aps))
      .then(result => this.confirmLiveActivityDelivery(hostDeviceId, runRef, binding.iosDeviceId, binding.activityId, binding.pushToken, result))
      .catch(() => this.confirmLiveActivityDelivery(hostDeviceId, runRef, binding.iosDeviceId, binding.activityId, binding.pushToken, { outcome: 'retryable' }))
  }
  /** Record the APNs verdict for a queued display push. Advances the binding's delivered revision
   *  only when APNs accepted AND the response's pushToken still matches the binding's pending token
   *  — a late response for a token that has since been rotated is a no-op and cannot move the new
   *  binding's progress. A retryable failure keeps the pending revision and backs off; an
   *  unregistered token revokes only that binding (the rotated binding survives); a permanent
   *  credential/config error drops the pending state and logs the APNs reason so an operator can
   *  locate a bad key or topic without retrying forever. */
  confirmLiveActivityDelivery(hostDeviceId: string, runRef: string, iosDeviceId: string, activityId: string, pushToken: string, result: ApnsResult): void {
    const key = `${hostDeviceId}|${runRef}|${iosDeviceId}|${activityId}`
    const binding = this.state.liveActivityBindings[key]
    if (!binding || binding.pendingToken !== pushToken || binding.pendingRevision === undefined) return
    binding.pushInFlight = false
    if (result.outcome === 'accepted') {
      if (binding.revision < binding.pendingRevision) binding.revision = binding.pendingRevision
      delete binding.pendingRevision
      delete binding.pendingToken
      delete binding.nextRetryAt
      delete binding.retryCount
      // A newer revision may have been reported while this push was in flight — the report was
      // deferred because pushInFlight was set. Re-fan now that this push is settled so the phone
      // does not sit on the stale revision until the next tick.
      const live = this.state.liveActivity[runRef]
      if (live !== undefined && binding.revision < live.revision) {
        try { this.save() } catch { /* pending stays; a later retry re-delivers */ }
        this.deliverLiveActivityUpdate(hostDeviceId, runRef)
        return
      }
      // This delivery settled the binding to the CURRENT live revision. If that revision is the
      // captured terminal state, anchor the end window NOW — to this phone's own acceptance time —
      // rather than to the schedule time. Each phone's window thus starts when its terminal
      // display actually arrived, so a late registration/rotation for another phone does not
      // reschedule this phone (P2), and a long display retry does not end the card right after it
      // finally shows the terminal state (P2). A non-terminal delivery never arms an end; a
      // re-fan above (a newer live state) bails before this so a stale terminal is not armed.
      const terminal = binding.terminalState
      if (terminal !== undefined && TERMINAL_STATES.has(terminal.state) && binding.revision >= terminal.revision) {
        binding.endDueAt = this.liveActivityNowMs() + this.liveActivityEndDelayMs
      }
    } else if (result.outcome === 'unregistered') {
      // Only this binding's dead token is removed; a rotated binding for the same phone is kept.
      this.revokeLiveActivityToken(hostDeviceId, { runRef, iosDeviceId, pushToken })
      return
    } else if (result.outcome === 'retryable') {
      binding.retryCount = (binding.retryCount ?? 0) + 1
      binding.nextRetryAt = this.liveActivityNowMs() + this.liveActivityBackoffMs(binding.retryCount)
      // pendingRevision/pendingToken stay in place for the retry loop.
    } else { // permanent: credential/config (TopicDisallowed, ExpiredProviderToken, …) — stop auto-
      // resending THIS version for this binding and token. The delivered revision has NOT advanced,
      // so the retry loop's `binding.revision < state.revision` would keep re-driving it forever;
      // the permanentRevision marker (the exact revision that failed) is what the retry loop checks
      // to skip it. A future, higher revision is a distinct delivery and is not blocked. The reason
      // is the sanitized APNs machine category (never the token or key), capped so it stays in the
      // binding schema.
      binding.permanentRevision = binding.pendingRevision
      if (result.reason !== undefined) binding.permanentReason = result.reason.slice(0, 64)
      delete binding.pendingRevision
      delete binding.pendingToken
      delete binding.nextRetryAt
      delete binding.retryCount
    }
    try { this.save() } catch { /* permanent marker persists; a later tick re-checks it */ }
  }
  /** Record the APNs verdict for a delayed terminal end push. An acceptance clears the end state;
   *  a retryable failure reschedules the end after a backoff; an unregistered token revokes the
   *  binding. The end never re-pushes once the binding's delivered revision has moved past the
   *  terminal revision the end targets. A permanent failure (TopicDisallowed, ExpiredProviderToken,
   *  …) stops auto-resending this end for this binding, token, and version: it clears the end
   *  state but records the terminal revision as permanently failed so the end filter skips it
   *  forever (a future, higher terminal revision is a distinct delivery and is not blocked). */
  confirmLiveActivityEnd(hostDeviceId: string, runRef: string, iosDeviceId: string, activityId: string, pushToken: string, result: ApnsResult): void {
    const key = `${hostDeviceId}|${runRef}|${iosDeviceId}|${activityId}`
    const binding = this.state.liveActivityBindings[key]
    if (!binding || binding.pushToken !== pushToken || binding.terminalEndRevision === undefined) return
    binding.pushInFlight = false
    if (result.outcome === 'accepted') {
      delete binding.terminalEndRevision
      delete binding.endDueAt
      delete binding.terminalState
    } else if (result.outcome === 'unregistered') {
      this.revokeLiveActivityToken(hostDeviceId, { runRef, iosDeviceId, pushToken })
      return
    } else if (result.outcome === 'retryable') {
      binding.endDueAt = this.liveActivityNowMs() + this.liveActivityBackoffMs((binding.retryCount ?? 0) + 1)
      binding.retryCount = (binding.retryCount ?? 0) + 1
    } else { // permanent: stop auto-resending this end for this binding, token, and version.
      binding.permanentRevision = binding.terminalEndRevision
      if (result.reason !== undefined) binding.permanentReason = result.reason.slice(0, 64)
      delete binding.terminalEndRevision
      delete binding.endDueAt
      delete binding.terminalState
      delete binding.retryCount
    }
    try { this.save() } catch { /* permanent marker persists; a later tick re-checks it */ }
  }

  // ─────────────────────────── Android FCM Data-only delivery ───────────────────────────
  //
  // Android has one long-lived device token per phone (not a per-card ephemeral token as on iOS),
  // so the (runRef, deviceId) permission — registered when the Host calls
  // /api/v1/host/liveActivity/permission — is the whole fan-out authority. When the phone has a
  // registered fcmToken under that deviceId, each Host report pushes a Data-only message the
  // FcmPushService.kt renders as the live card.
  //
  // The single-transition alert rule is per-device: `lastSeenState` is the state this device last
  // successfully received (advanced only on acceptance). A new state re-alerts; a higher revision
  // of the SAME state does not. `running` is a silent content refresh.

  /** Register or update a phone's FCM token and notification prefs. Idempotent per (deviceId,
   *  fcmToken): a stale registration of the same token on another deviceId is removed so one
   *  physical phone does not double-push after a token rotation or account switch. */
  private hostPrefKey(ownerId: string, hostDeviceId: string): string { return `${ownerId}|${hostDeviceId}` }
  /** The Host's "notify my phone" preference, or undefined when never set (feature off). */
  hostNotificationPreference(ownerId: string, hostDeviceId: string): HostNotificationPreference | undefined {
    return this.state.hostNotificationPreferences[this.hostPrefKey(ownerId, hostDeviceId)]
  }
  /** Whether the Host may keep this phone in its "notify my phone" list: a phone that still
   *  holds a push token of the account, or a device of the account that is still listed. */
  private choosablePhone(id: string, ownerId: string): boolean {
    if (this.state.iosApnsDevices[id]?.ownerId === ownerId || this.state.androidFcmDevices[id]?.ownerId === ownerId) return true
    const device = this.state.devices[id]
    return device !== undefined && !device.revoked && device.ownerId === ownerId && device.descriptor.role === 'client'
  }
  /** Persist the Host's switch, chosen phones and event toggles in one write. A phone of another
   *  account, or an id that is not a device of this account, is rejected. A phone of the account
   *  that holds no push token yet is stored (the panel shows it as not receiving until the phone
   *  registers one), and a phone chosen by an earlier save that has since been removed from the
   *  account is dropped from the list: the plugin always sends the whole saved list, so rejecting
   *  it would make the setting impossible to change. */
  setHostNotificationPreference(ownerId: string, hostDeviceId: string, input: unknown): void {
    const parsed = z.object({
      enabled: z.boolean(),
      deviceIds: z.array(z.string().min(1).max(128)),
      events: z.object({ approval: z.boolean(), question: z.boolean(), done: z.boolean(), failed: z.boolean() }).optional(),
    }).strict().parse(input)
    const previouslyChosen = this.hostNotificationPreference(ownerId, hostDeviceId)?.deviceIds ?? []
    const deviceIds: string[] = []
    for (const id of parsed.deviceIds) {
      if (deviceIds.includes(id)) continue
      if (this.choosablePhone(id, ownerId)) deviceIds.push(id)
      else if (!previouslyChosen.includes(id)) throw new ApiError('MEMBERSHIP_REQUIRED', 403)
    }
    const preference: HostNotificationPreference = { ownerId, hostDeviceId, enabled: parsed.enabled, deviceIds,
      events: parsed.events ?? { ...PLAIN_ALERT_EVENTS_DEFAULT } }
    const before = this.state.hostNotificationPreferences
    this.state.hostNotificationPreferences = { ...before, [this.hostPrefKey(ownerId, hostDeviceId)]: preference }
    try { this.save() } catch (error) { this.state.hostNotificationPreferences = before; throw error }
  }
  /** The Host's preference in a form the plugin can render without leaking push tokens: the switch,
   *  the event toggles, and each chosen phone's id, platform and whether it holds a push token
   *  (`pushReady`; never the APNs/FCM token itself). A chosen phone since removed from the
   *  account is left out. */
  plainAlertPreferenceView(ownerId: string, hostDeviceId: string): { enabled: boolean; events: typeof PLAIN_ALERT_EVENTS_DEFAULT; devices: Array<{ deviceId: string; platform: 'ios' | 'android'; pushReady: boolean }> } {
    const preference = this.hostNotificationPreference(ownerId, hostDeviceId)
    const devices = (preference?.deviceIds ?? []).filter(id => this.choosablePhone(id, ownerId)).map(id => ({ deviceId: id,
      platform: (this.state.devices[id]?.descriptor.platform === 'dsh-app-ios' || this.state.iosApnsDevices[id] !== undefined ? 'ios' : 'android') as 'ios' | 'android',
      pushReady: this.state.iosApnsDevices[id]?.ownerId === ownerId || this.state.androidFcmDevices[id]?.ownerId === ownerId }))
    return { enabled: preference?.enabled ?? false, events: preference?.events ?? { ...PLAIN_ALERT_EVENTS_DEFAULT }, devices }
  }
  /** The phones eligible for a PLAIN alert on this turn, independent of platform. It is the union
   *  of (a) every device holding a Live Activity permission for the runRef (a phone the user is
   *  actively tracking) and (b), when the Host's switch is on and the current state matches a
   *  checked event, the phones the Host owner chose. The chosen phones are notified whatever
   *  started the turn: the Host cannot prove the origin of every backend (a native DSH turn is
   *  reported without one), and gating on it would leave the switch silently off for them.
   *  Callers intersect this list with their platform's token registry, which enforces account
   *  ownership and drops dead tokens. The device-side alert toggles are applied separately by
   *  androidShouldAlert (Android) and the silent-refresh rule (iOS). */
  plainAlertRecipients(runRef: string, state: LiveActivityRecord): string[] {
    const recipients = new Set<string>(this.state.liveActivityPermissions[runRef]?.devices ?? [])
    const ownerId = this.state.devices[state.hostDeviceId]?.ownerId
    const preference = ownerId === undefined ? undefined : this.hostNotificationPreference(ownerId, state.hostDeviceId)
    if (preference !== undefined && preference.enabled) {
      const eventKey = state.state === 'waiting_approval' ? 'approval'
        : state.state === 'waiting_input' ? 'question'
        : state.state === 'done' ? 'done'
        : state.state === 'failed' ? 'failed'
        : undefined
      if (eventKey !== undefined && preference.events[eventKey]) {
        for (const deviceId of preference.deviceIds) recipients.add(deviceId)
      }
    }
    return [...recipients]
  }

  registerAndroidFcmDevice(ownerId: string, deviceId: string, input: unknown): { registered: boolean } {
    const parsed = z.object({
      fcmToken: z.string().min(1).max(4096),
      prefs: z.object({ enabled: z.boolean(), live: z.boolean(), approval: z.boolean(), question: z.boolean(), done: z.boolean(), failed: z.boolean() }).optional(),
    }).strict().parse(input)
    const before = this.state.androidFcmDevices
    for (const [id, device] of Object.entries(this.state.androidFcmDevices)) {
      if (device.fcmToken === parsed.fcmToken && id !== deviceId) delete this.state.androidFcmDevices[id]
    }
    this.state.androidFcmDevices[deviceId] = { ownerId, deviceId, fcmToken: parsed.fcmToken, prefs: parsed.prefs ?? { enabled: true, live: true, approval: true, question: true, done: true, failed: true }, updatedAt: Date.now() }
    try { this.save() } catch (error) { this.state.androidFcmDevices = before; throw error }
    return { registered: true }
  }

  /** Unregister a phone's FCM token (whole device) or a specific (runRef, deviceId) permission.
   *  If fcmToken is provided, it must match the stored one — a late unregister after a rotation
   *  must not delete the new token. */
  unregisterAndroidFcmDevice(deviceId: string, input: unknown): { unregistered: boolean } {
    const parsed = z.object({
      fcmToken: z.string().min(1).max(4096).optional(),
      runRef: z.string().min(1).max(64).optional(),
    }).strict().parse(input)
    if (parsed.runRef !== undefined) {
      const permission = this.state.liveActivityPermissions[parsed.runRef]
      if (permission !== undefined && permission.devices.includes(deviceId)) {
        const devices = permission.devices.filter(candidate => candidate !== deviceId)
        if (devices.length > 0) this.state.liveActivityPermissions[parsed.runRef] = { ...permission, devices }
        else delete this.state.liveActivityPermissions[parsed.runRef]
        this.save()
      }
      return { unregistered: true }
    }
    const device = this.state.androidFcmDevices[deviceId]
    if (device !== undefined && (parsed.fcmToken === undefined || device.fcmToken === parsed.fcmToken)) {
      const before = this.state.androidFcmDevices
      delete this.state.androidFcmDevices[deviceId]
      try { this.save() } catch (error) { this.state.androidFcmDevices = before; throw error }
    }
    return { unregistered: true }
  }

  /** Build the Data-only FCM payload. The alert flag comes from the pure androidShouldAlert rule:
   *  1 only on a fresh transition into an alert target the device has not already seen (running is
   *  a silent content refresh). */
  private fcmData(runRef: string, hostDeviceId: string, state: LiveActivityRecord, lastSeenState?: string, prefs?: AndroidFcmDevice['prefs']): Record<string, string> {
    return {
      v: '1',
      hostDeviceId,
      runRef,
      state: state.state,
      revision: String(state.revision),
      occurredAt: String(state.occurredAt),
      sinceMs: state.sinceMs === undefined ? String(state.occurredAt) : String(state.sinceMs),
      source: state.source === undefined ? 'dsh' : state.source,
      expiresAt: String(fcmExpiresAt(state)),
      alert: androidShouldAlert(state, lastSeenState, prefs) ? '1' : '0',
    }
  }

  /** Fan-out the current state of a runRef to every Android FCM device eligible for this turn:
   *  the union of (a) the phones holding a Live Activity permission for the runRef — the user is
   *  actively tracking it — and (b), when the Host's switch is on and the current state matches a
   *  checked event, the phones the Host owner chose. A phone that never opened the run can still
   *  receive the plain alert. Only devices that have NOT yet delivered the live revision get a
   *  push. Each gets its pendingRevision set first so a concurrent report cannot double-push.
   *  Returns the number of pushes queued. */
  deliverAndroidFcmUpdate(hostDeviceId: string, runRef: string): number {
    const sender = this.androidFcmPushSender
    if (sender === undefined) return 0
    const state = this.state.liveActivity[runRef]
    if (state === undefined) return 0
    // Ownership is already validated by reportLiveActivity (runRefOwner). The permission gate
    // previously meant "only phones that tracked this run get the card"; plainAlertRecipients now
    // widens that to also include the Host owner's chosen phones with the switch on, so a run
    // with NO tracker must still fan out. When a permission exists we keep its hostDeviceId check
    // as a defensive invariant (record and permission disagree → never push), but an absent
    // permission no longer short-circuits the delivery.
    const permission = this.state.liveActivityPermissions[runRef]
    if (permission !== undefined && permission.hostDeviceId !== hostDeviceId) return 0
    const recipientIds = this.plainAlertRecipients(runRef, state)
    const toSend: AndroidFcmDevice[] = []
    for (const deviceId of recipientIds) {
      const device = this.state.androidFcmDevices[deviceId]
      if (device === undefined) continue
      const delivery = this.androidRunDelivery(runRef, deviceId)
      if (delivery !== undefined && delivery.deliveredRevision >= state.revision) continue
      if (delivery !== undefined && delivery.pendingRevision === state.revision && delivery.pushInFlight === true) continue
      if (delivery !== undefined && delivery.permanentFailedRevision === state.revision) continue
      toSend.push(device)
    }
    if (toSend.length === 0) return 0
    const before = this.state.androidRunDeliveries
    for (const device of toSend) {
      const existing = this.androidRunDelivery(runRef, device.deviceId)
      this.state.androidRunDeliveries[`${runRef}|${device.deviceId}`] = {
        hostDeviceId,
        runRef,
        deviceId: device.deviceId,
        deliveredRevision: existing?.deliveredRevision ?? 0,
        occurredAt: state.occurredAt,
        pendingRevision: state.revision,
        pushInFlight: true,
        retryCount: 0,
        ...(existing?.lastSeenState === undefined ? {} : { lastSeenState: existing.lastSeenState }),
      }
    }
    try { this.save() } catch { this.state.androidRunDeliveries = before; return 0 }
    for (const device of toSend) {
      const delivery = this.androidRunDelivery(runRef, device.deviceId)
      const payload = this.fcmData(runRef, hostDeviceId, state, delivery?.lastSeenState, device.prefs)
      Promise.resolve(sender(device.fcmToken, payload))
        .then(result => this.confirmAndroidFcmDelivery(hostDeviceId, runRef, device.deviceId, state, result))
        .catch(() => this.confirmAndroidFcmDelivery(hostDeviceId, runRef, device.deviceId, state, { outcome: 'retryable' }))
    }
    return toSend.length
  }

  /** Record the FCM delivery outcome. `sent` is the state captured at send time. 200 → advance
   *  deliveredRevision to the sent revision and record lastSeenState as the sent state.
   *  UNREGISTERED → remove the dead token. 429/5xx → back off and retry the LIVE revision on the
   *  next tick (an intermediate revision already superseded is skipped). Permanent 4xx → mark
   *  permanentFailedRevision, stop auto-resending this revision. */
  confirmAndroidFcmDelivery(hostDeviceId: string, runRef: string, deviceId: string, sent: LiveActivityRecord, result: FcmResult): void {
    const delivery = this.androidRunDelivery(runRef, deviceId)
    if (delivery === undefined) return
    delivery.pushInFlight = false
    if (result.outcome === 'accepted') {
      delete delivery.pendingRevision
      delete delivery.nextRetryAt
      delivery.deliveredRevision = sent.revision
      delivery.lastSeenState = sent.state
    } else if (result.outcome === 'unregistered') {
      // The token is dead — remove the device's FCM registration. Its permissions remain so a
      // re-registration does not require the Host to re-track.
      delete this.state.androidFcmDevices[deviceId]
      delete delivery.pendingRevision
      delivery.permanentFailedRevision = sent.revision
    } else if (result.outcome === 'retryable') {
      delivery.nextRetryAt = this.liveActivityNowMs() + this.liveActivityBackoffMs((delivery.retryCount ?? 0) + 1)
      delivery.retryCount = (delivery.retryCount ?? 0) + 1
    } else { // permanent
      delivery.permanentFailedRevision = sent.revision
      delete delivery.pendingRevision
      delete delivery.nextRetryAt
    }
    try { this.save() } catch { /* permanent marker persists; a later tick re-checks it */ }
  }

  /** One pass of the Android FCM retry loop: every delivery that has not yet delivered the live
   *  revision and whose backoff has elapsed gets another push of the LIVE state. A fresh report
   *  re-delivers a higher revision immediately (deliverAndroidFcmUpdate), so this only re-drives a
   *  delivery still behind the live revision after a retryable failure. */
  tickAndroidFcmDelivery(): number {
    const sender = this.androidFcmPushSender
    if (sender === undefined) return 0
    const now = this.liveActivityNowMs()
    let count = 0
    for (const delivery of Object.values(this.state.androidRunDeliveries)) {
      const state = this.state.liveActivity[delivery.runRef]
      if (state === undefined || state.hostDeviceId !== delivery.hostDeviceId) continue
      if (delivery.deliveredRevision >= state.revision) continue
      if (delivery.pushInFlight === true) continue
      if (delivery.permanentFailedRevision === state.revision) continue
      if (delivery.nextRetryAt !== undefined && delivery.nextRetryAt > now) continue
      const device = this.state.androidFcmDevices[delivery.deviceId]
      if (device === undefined) continue
      delivery.pushInFlight = true
      delivery.pendingRevision = state.revision
      delivery.nextRetryAt = undefined
      delivery.retryCount = 0
      const payload = this.fcmData(delivery.runRef, state.hostDeviceId, state, delivery.lastSeenState, device.prefs)
      void Promise.resolve(sender(device.fcmToken, payload))
        .then(result => this.confirmAndroidFcmDelivery(state.hostDeviceId, delivery.runRef, delivery.deviceId, state, result))
        .catch(() => this.confirmAndroidFcmDelivery(state.hostDeviceId, delivery.runRef, delivery.deviceId, state, { outcome: 'retryable' }))
      count++
    }
    if (count > 0) this.save()
    return count
  }

  /** Stale delivery cleanup: drop a run's Android delivery rows once the run is terminal and
   *  delivered and 1h old (the card has ended), or once the run is gone from liveActivity and
   *  24h old (a crashed run the phone already received the terminal state for). Called from the
   *  existing 1s tick so the data file does not grow unbounded. */
  pruneStaleAndroidDeliveries(): number {
    const now = this.liveActivityNowMs()
    let removed = 0
    for (const [key, delivery] of Object.entries(this.state.androidRunDeliveries)) {
      const state = this.state.liveActivity[delivery.runRef]
      if (state === undefined && now - delivery.occurredAt > 86_400_000) { delete this.state.androidRunDeliveries[key]; removed++ }
      if (state !== undefined && TERMINAL_STATES.has(state.state) && delivery.deliveredRevision >= state.revision && now - state.occurredAt > 3_600_000) { delete this.state.androidRunDeliveries[key]; removed++ }
    }
    if (removed > 0) this.save()
    return removed
  }

  /** Register or update an iPhone's APNs device token (the alert channel). Same idempotence as
   *  the Android registration: a stale registration of the same token on another deviceId is
   *  removed so one physical phone is not alerted twice after a token rotation or account switch. */
  registerIosApnsDevice(ownerId: string, deviceId: string, input: unknown): { registered: boolean } {
    const parsed = z.object({
      apnsToken: z.string().min(1).max(4096),
      environment: z.string().min(1).max(64),
      prefs: z.object({ enabled: z.boolean(), live: z.boolean(), approval: z.boolean(), question: z.boolean(), done: z.boolean(), failed: z.boolean() }).optional(),
    }).strict().parse(input)
    const before = this.state.iosApnsDevices
    for (const [id, device] of Object.entries(this.state.iosApnsDevices)) {
      if (device.apnsToken === parsed.apnsToken && id !== deviceId) delete this.state.iosApnsDevices[id]
    }
    this.state.iosApnsDevices[deviceId] = { ownerId, deviceId, apnsToken: parsed.apnsToken, environment: parsed.environment, prefs: parsed.prefs ?? { enabled: true, live: true, approval: true, question: true, done: true, failed: true }, updatedAt: Date.now() }
    try { this.save() } catch (error) { this.state.iosApnsDevices = before; throw error }
    return { registered: true }
  }

  /** Unregister an iPhone's device token (logout). If apnsToken is provided it must match the
   *  stored one, so a late unregister after a rotation cannot delete the new token. */
  unregisterIosApnsDevice(deviceId: string, input: unknown): { unregistered: boolean } {
    const parsed = z.object({ apnsToken: z.string().min(1).max(4096).optional() }).strict().parse(input)
    const device = this.state.iosApnsDevices[deviceId]
    if (device !== undefined && (parsed.apnsToken === undefined || device.apnsToken === parsed.apnsToken)) {
      const before = this.state.iosApnsDevices
      delete this.state.iosApnsDevices[deviceId]
      try { this.save() } catch (error) { this.state.iosApnsDevices = before; throw error }
    }
    return { unregistered: true }
  }

  /** Alert every iPhone of the run's Host account on a fresh entry into an alert state. The rule
   *  is the Android single-transition rule: a device is told about every state (so re-entering a
   *  state after a different one alerts again), alerted only on entering an alert target. A
   *  phone needs neither a Live Activity subscription nor the Host's "notify my phone" switch:
   *  every registered iPhone of the account is always alerted (subject to its own preferences).
   *  Returns the number of pushes queued. */
  deliverIosApnsAlert(runRef: string): number {
    const state = this.state.liveActivity[runRef]
    if (state === undefined) return 0
    const ownerId = this.state.devices[state.hostDeviceId]?.ownerId
    if (ownerId === undefined) return 0
    const sender = this.iosApnsAlertSender
    const toSend: IosApnsDevice[] = []
    let changed = false
    for (const device of Object.values(this.state.iosApnsDevices)) {
      if (device.ownerId !== ownerId) continue
      const key = `${runRef}|${device.deviceId}`
      const run = this.state.iosApnsRuns[key]
      if (run !== undefined && (run.pushInFlight === true || run.failedState === state.state)) continue
      if (sender === undefined || !androidShouldAlert(state, run?.lastSeenState, device.prefs)) {
        // Silent refresh: remember the state so a later re-entry into an alert state alerts.
        if (run !== undefined && run.lastSeenState !== state.state) {
          run.lastSeenState = state.state
          delete run.nextRetryAt
          delete run.retryCount
          changed = true
        }
        continue
      }
      toSend.push(device)
    }
    if (toSend.length === 0) {
      if (changed) this.save()
      return 0
    }
    const before = this.state.iosApnsRuns
    for (const device of toSend) {
      const existing = this.state.iosApnsRuns[`${runRef}|${device.deviceId}`]
      this.state.iosApnsRuns[`${runRef}|${device.deviceId}`] = { hostDeviceId: state.hostDeviceId, runRef, deviceId: device.deviceId, occurredAt: state.occurredAt, pushInFlight: true, ...(existing?.lastSeenState === undefined ? {} : { lastSeenState: existing.lastSeenState }) }
    }
    try { this.save() } catch { this.state.iosApnsRuns = before; return 0 }
    const alert = apnsAlertFor(runRef, state)
    for (const device of toSend) {
      void Promise.resolve(sender!(device.apnsToken, alert))
        .then(result => this.confirmIosApnsAlert(runRef, device.deviceId, state, result))
        .catch(() => this.confirmIosApnsAlert(runRef, device.deviceId, state, { outcome: 'retryable' }))
    }
    return toSend.length
  }

  /** Record an alert's outcome. accepted → the device has seen this state. unregistered → the
   *  token is dead; drop the registration and the run row. retryable → back off and re-evaluate
   *  the LIVE state on the next due tick. permanent → never retry this state for this device. */
  private confirmIosApnsAlert(runRef: string, deviceId: string, sent: LiveActivityRecord, result: ApnsResult): void {
    const key = `${runRef}|${deviceId}`
    const run = this.state.iosApnsRuns[key]
    if (run === undefined) return
    run.pushInFlight = false
    if (this.state.iosApnsDevices[deviceId] === undefined) { delete this.state.iosApnsRuns[key]; this.save(); return }
    if (result.outcome === 'accepted') {
      run.lastSeenState = sent.state
      delete run.nextRetryAt
      delete run.retryCount
    } else if (result.outcome === 'unregistered') {
      delete this.state.iosApnsDevices[deviceId]
      delete this.state.iosApnsRuns[key]
    } else if (result.outcome === 'retryable') {
      run.retryCount = (run.retryCount ?? 0) + 1
      run.nextRetryAt = this.liveActivityNowMs() + this.liveActivityBackoffMs(run.retryCount)
    } else {
      run.failedState = sent.state
      delete run.nextRetryAt
      delete run.retryCount
    }
    this.save()
  }

  /** One pass of the iOS alert retry loop: every run row whose backoff has elapsed is re-driven
   *  against the live state (a superseded state is skipped, a still-current one is re-sent). */
  tickIosApnsAlerts(): number {
    let count = 0
    const now = this.liveActivityNowMs()
    for (const run of Object.values(this.state.iosApnsRuns)) {
      if (run.pushInFlight === true || run.nextRetryAt === undefined || run.nextRetryAt > now) continue
      if (this.state.liveActivity[run.runRef] === undefined) {
        delete run.nextRetryAt
        delete run.retryCount
        continue
      }
      count += this.deliverIosApnsAlert(run.runRef)
    }
    return count
  }

  /** Stale cleanup, same windows as the Android rows: drop a run row once the run is gone and a
   *  day old, or once the run is terminal, fully delivered and an hour old. */
  pruneStaleIosApnsRuns(): number {
    let removed = 0
    const now = this.liveActivityNowMs()
    for (const [key, run] of Object.entries(this.state.iosApnsRuns)) {
      const state = this.state.liveActivity[run.runRef]
      if (state === undefined && now - run.occurredAt > 86_400_000) { delete this.state.iosApnsRuns[key]; removed++ }
      else if (state !== undefined && TERMINAL_STATES.has(state.state) && run.pushInFlight !== true && run.nextRetryAt === undefined && now - state.occurredAt > 3_600_000) { delete this.state.iosApnsRuns[key]; removed++ }
    }
    if (removed > 0) this.save()
    return removed
  }

  /** The Android run-delivery record for (runRef, deviceId), or undefined. */
  private androidRunDelivery(runRef: string, deviceId: string): AndroidRunDelivery | undefined {
    return this.state.androidRunDeliveries[`${runRef}|${deviceId}`]
  }
}
