import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { createReadStream, existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash, randomUUID } from 'node:crypto'
import { isIP } from 'node:net'
import { z } from 'zod'
import { deviceRegistrationRequestSchema, deviceRefreshRequestSchema, liveActivityStateReportSchema, parseWireJson } from '@dsh-remote/protocol'
import { ApiError, Store, equal, hash, secret } from './store.js'
import { createApnsAlertSender, createApnsSender, type ApnsConfig } from './apns.js'
import { createFcmSender, FcmTokenCache } from './fcm.js'
import { IdentitySessions, XcodexProvider, type IdentityProvider, type SupabaseOAuthProvider } from './xcodex-auth.js'
import { WechatOpenProvider, type WechatAuthConfig, type WechatProvider } from './wechat-auth.js'
import { DeviceLogins, ExchangeValidationError } from './device-login.js'
import { Gateway } from './gateway.js'
import { buildIceServers, parseIceConfig, type IceConfig } from './ice.js'
import { Logger, type LogLevel } from './logger.js'
import {
  FORCE_TERMINATE_GRACE_MS_RANGE,
  HEARTBEAT_DISCONNECT_MS_MAX,
  HELLO_TIMEOUT_MS_RANGE,
  HEARTBEAT_INTERVAL_MS_RANGE,
  MAX_FRAMES_PER_SEC_RANGE,
  normalizeForceTerminateGraceMs,
  normalizeGatewayOptions,
  normalizeHeartbeatDisconnectMs,
  normalizeHeartbeatIntervalMs,
  normalizeHelloTimeoutMs,
  normalizeMaxFramesPerSec,
} from './config.js'

export interface Config {
  account: string
  password: string
  dataFile: string
  /** Optional path to a JSON file served at GET /ios/latest.json for iOS App Store
   *  update checks (hot-read on request so releases take effect without restarting).
   *  Defaults to `<dirname(dataFile)>/ios-latest.json`. */
  iosLatestFile?: string
  /** Optional path to a JSON file served at GET /android/latest.json for Android
   *  APK download metadata. Defaults to `<dirname(dataFile)>/android-latest.json`. */
  androidLatestFile?: string
  /** Optional path to a local Android APK file served directly at GET /android/latest.apk.
   *  Defaults to `<dirname(dataFile)>/xagent-android.apk`. */
  androidApkFile?: string
  /** Optional direct Android APK download URL (e.g. OSS URL or same-origin path).
   *  When set, GET /android/latest.apk redirects to it and GET /android/latest.json exposes it. */
  androidDownloadUrl?: string
  publicUrl: string
  trustedProxyIps?: readonly string[]
  helloTimeoutMs?: number
  heartbeatIntervalMs?: number
  heartbeatDisconnectMs?: number
  forceTerminateGraceMs?: number
  maxFramesPerSec?: number
  logLevel?: LogLevel
  authMode?: 'local' | 'xcodex'
  appleLoginEnabled?: boolean
  xcodexCredentialKey?: string
  xcodexOrigin?: string
  xcodexSupabaseOrigin?: string
  identityProvider?: IdentityProvider
  wechat?: WechatAuthConfig
  wechatProvider?: WechatProvider
  deviceLoginRedirectUris?: readonly string[]
  allowLegacyLogin?: boolean
  ice?: IceConfig
  /** APNs delivery for Live Activity (protocol section 4). Absent = no pushes are sent; the
   *  Server still stores state, permissions and bindings, and delivery fans out nothing. */
  liveActivityApns?: {
    teamId: string
    /** The APNs key ID, carried as the JWT `kid`. */
    keyId: string
    /** The key's subject (APNs capability identifier); optional, config symmetry only. */
    subject?: string
    bundleId: string
    /** 'development' | 'production' — must match the iOS build's environment. */
    environment: 'development' | 'production'
    /** Private-key DER bytes; the Sender uses these to create an ES256 JWT token. */
    privateKeyPem: string
    /** The APNs authority (host with an optional port for a local simulated APNs). Defaults to
     *  the Apple endpoint for the configured environment. */
    host?: string
    /** Accept a self-signed / untrusted APNs TLS cert. Defaults to true (Apple); false for a
     *  local simulated APNs. */
    rejectUnauthorized?: boolean
  }
  /** Android FCM Data-only delivery is opt-in. Without a configured sender the Server still
   *  stores state, permissions and FCM device tokens, but the delivery fan-out sends nothing
   *  (local-only). Mirrors liveActivityApns — both channels share the same report and permission
   *  records and are delivered in parallel. */
  liveActivityFcm?: {
    projectId: string
    clientEmail: string
    /** Service Account PKCS#8 private key PEM; never reaches a log. */
    privateKeyPem: string
    /** Override the OAuth2 token exchange endpoint. Defaults to Google's. For local testing. */
    tokenUrl?: string
    /** Override the FCM HTTP v1 endpoint origin. Defaults to https://fcm.googleapis.com. */
    endpointOrigin?: string
    /** Override the request timeout. */
    requestTimeoutMs?: number
  }
}

/**
 * Timing configuration is normalized in one place (`config.ts`) so the CLI and
 * programmatic callers share the same bounds and fallbacks. These wrappers keep
 * the env-var parsing API used by `main.ts` and the tests, and never echo the
 * offending input in their warnings.
 */
export function parseHelloTimeout(val: string | undefined): number {
  return normalizeHelloTimeoutMs(val)
}

export function parseHeartbeatInterval(val: string | undefined): number {
  return normalizeHeartbeatIntervalMs(val)
}

export function parseHeartbeatDisconnect(val: string | undefined, heartbeatIntervalMs: number = HEARTBEAT_INTERVAL_MS_RANGE.fallback): number {
  return normalizeHeartbeatDisconnectMs(val, heartbeatIntervalMs)
}

export function parseForceTerminateGrace(val: string | undefined): number {
  return normalizeForceTerminateGraceMs(val)
}

export function parseMaxFramesPerSec(val: string | undefined): number {
  return normalizeMaxFramesPerSec(val)
}

export {
  normalizeGatewayOptions,
  normalizeHelloTimeoutMs,
  normalizeHeartbeatIntervalMs,
  normalizeHeartbeatDisconnectMs,
  normalizeForceTerminateGraceMs,
  normalizeMaxFramesPerSec,
  HELLO_TIMEOUT_MS_RANGE,
  HEARTBEAT_INTERVAL_MS_RANGE,
  HEARTBEAT_DISCONNECT_MS_MAX,
  FORCE_TERMINATE_GRACE_MS_RANGE,
  MAX_FRAMES_PER_SEC_RANGE,
}
export type { GatewayTimingOptions, NormalizedGatewayOptions } from './config.js'

const loginSchema = z.object({ email: z.string().min(1).max(254), password: z.string().min(1).max(1024) }).strict()
const publicDir = fileURLToPath(new URL('../dist/public/', import.meta.url))
function readAssets(): Map<string, Buffer> {
  if (!existsSync(publicDir)) return new Map()
  const assets = new Map<string, Buffer>()
  for (const entry of readdirSync(publicDir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const file = join(entry.parentPath, entry.name)
    const path = file.slice(publicDir.length).replaceAll('\\', '/')
    assets.set(path, readFileSync(file))
  }
  return assets
}
async function body(req: IncomingMessage): Promise<unknown> {
  if (!req.headers['content-type']?.toLowerCase().startsWith('application/json')) throw new ApiError('INVALID_MESSAGE', 415)
  let length = 0
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    length += chunk.length
    if (length > 16384) throw new ApiError('FRAME_TOO_LARGE', 413)
    chunks.push(chunk)
  }
  try { return parseWireJson(Buffer.concat(chunks)) } catch { throw new ApiError('INVALID_MESSAGE') }
}
/**
 * Normalize one bare IPv4/IPv6 literal to a single canonical form. IPv4-mapped
 * IPv6 addresses (e.g. ::ffff:127.0.0.1) collapse to plain IPv4, so a peer
 * observed through a dual-stack socket and a config entry compare equal.
 * Returns null for anything that is not a single IP literal: hostnames, ports,
 * CIDR ranges, comma-separated lists, bracketed hosts and zone identifiers.
 */
export function normalizeIp(value: string): string | null {
  const family = isIP(value)
  if (family === 4) return value.toLowerCase()
  if (family !== 6) return null
  let canonical: string
  try {
    canonical = new URL(`http://[${value}]/`).hostname.slice(1, -1)
  } catch { return null }
  const mapped = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(canonical)
  if (!mapped) return canonical
  const high = Number.parseInt(mapped[1]!, 16), low = Number.parseInt(mapped[2]!, 16)
  return `${high >>> 8}.${high & 0xff}.${low >>> 8}.${low & 0xff}`
}
/** Validate and normalize the trusted proxy list at startup. Empty means disabled. */
export function normalizeTrustedProxyIps(values: readonly string[] = []): ReadonlySet<string> {
  const result = new Set<string>()
  for (const raw of values) {
    const value = raw.trim()
    const normalized = value === '' ? null : normalizeIp(value)
    if (normalized === null) throw new Error(`Invalid DSH_SERVER_TRUSTED_PROXY_IPS entry "${raw}": expected a bare IPv4/IPv6 address (no port, CIDR or hostname).`)
    result.add(normalized)
  }
  return result
}
function readSingleForwardedFor(req: IncomingMessage): string {
  let value: string | undefined
  let count = 0
  const raw = req.rawHeaders
  for (let i = 0; i + 1 < raw.length; i += 2) {
    if (raw[i]!.toLowerCase() !== 'x-forwarded-for') continue
    count++
    value = raw[i + 1]
  }
  if (count !== 1) throw new ApiError('INVALID_MESSAGE')
  return value!
}
/**
 * Resolve the address used for rate limiting. X-Forwarded-For is honored only
 * when the socket peer is a configured trusted proxy; that peer must send one
 * header holding exactly one IP literal, otherwise the request is rejected.
 */
export function clientAddress(req: IncomingMessage, trustedProxyIps: ReadonlySet<string>): string {
  const peer = normalizeIp(req.socket.remoteAddress ?? '')
  if (peer === null) throw new ApiError('INVALID_MESSAGE')
  if (!trustedProxyIps.has(peer)) return peer
  const forwarded = normalizeIp(readSingleForwardedFor(req))
  if (forwarded === null) throw new ApiError('INVALID_MESSAGE')
  return forwarded
}
export function createRemoteServer(config: Config) {
  if (!config.account.trim() || config.password.length < 12) throw new Error('DSH_SERVER_ACCOUNT and DSH_SERVER_PASSWORD (at least 12 characters) are required.')
  const url = new URL(config.publicUrl)
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new Error('DSH_SERVER_PUBLIC_URL must be an HTTP(S) origin.')
  const trustedProxyIps = normalizeTrustedProxyIps(config.trustedProxyIps)
  const ice = config.ice ?? parseIceConfig({})
  if (config.authMode === 'xcodex' && !/^[a-f0-9]{64}$/i.test(config.xcodexCredentialKey ?? '')) throw new Error('DSH_XCODEX_CREDENTIAL_KEY must be 32 bytes encoded as hex')
  const store = new Store(config.dataFile, config.account.trim(), config.password)
  // APNs Live Activity delivery is opt-in: without a configured sender the Server still stores
  // state, permissions and bindings, but the delivery fan-out sends nothing (local-only).
  let liveActivityRetryTimer: ReturnType<typeof setInterval> | undefined
  if (config.liveActivityApns !== undefined) {
    const apns: ApnsConfig = {
      teamId: config.liveActivityApns.teamId,
      keyId: config.liveActivityApns.keyId,
      subject: config.liveActivityApns.subject,
      bundleId: config.liveActivityApns.bundleId,
      environment: config.liveActivityApns.environment,
      privateKeyPem: config.liveActivityApns.privateKeyPem,
      ...(config.liveActivityApns.host === undefined ? {} : { host: config.liveActivityApns.host }),
    }
    store.setLiveActivityPushSender(createApnsSender(apns))
    // The same credentials send visible alerts to the App's device tokens.
    store.setIosApnsAlertSender(createApnsAlertSender(apns))
  }
  // FCM Data-only delivery is opt-in. Without a configured sender the Server still stores the
  // device tokens and permissions but fans out nothing.
  if (config.liveActivityFcm !== undefined) {
    const fcmConfig = config.liveActivityFcm
    store.setAndroidFcmPushSender(createFcmSender(fcmConfig, new FcmTokenCache(), fetch))
  }
  if (config.liveActivityApns !== undefined || config.liveActivityFcm !== undefined) {
    // The retry loop re-drives pending pushes whose backoff has elapsed, sends the delayed
    // terminal `end` once its window passes (iOS), re-drives FCM retries (Android), and prunes
    // stale delivery rows. A 1s period matches the initial backoff; the tick is a no-op until a
    // push is pending. A restart reprocesses existing pending records because the backoff state
    // is persisted with the binding.
    liveActivityRetryTimer = setInterval(() => { store.tickLiveActivityDelivery() }, 1_000)
    liveActivityRetryTimer.unref?.()
  }
  const assets = readAssets()
  const logger = new Logger('server', config.logLevel ?? 'info')
  const provider = config.identityProvider ?? new XcodexProvider(config.xcodexOrigin ?? 'https://xcodex.vip', config.xcodexSupabaseOrigin ?? 'https://ahsurstleqvxlfxmawor.supabase.co', fetch, logger.child('identity'))
  const wechat: WechatProvider | undefined = config.wechatProvider ?? (config.wechat ? new WechatOpenProvider(config.wechat, fetch, logger.child('wechat')) : undefined)
  const identities = config.authMode === 'xcodex' ? new IdentitySessions(store, provider, config.xcodexCredentialKey ?? '') : undefined
  const appleLogin = Boolean(identities && config.appleLoginEnabled && provider.oauthUrl && provider.oauthExchange)
  if (!identities && store.users().some(([, u]) => u.provider === 'xcodex')) throw new Error('External identities require xcodex mode; restore the pre-migration backup to roll back')
  const deviceLogins = new DeviceLogins(store, url.origin, config.deviceLoginRedirectUris)
  const sessions = new Map<string, { userId: string; expires: number }>()
  store.onUserInvalidate = id => { for (const [key, session] of sessions) if (session.userId === id) sessions.delete(key) }
  const limits = new Map<string, { count: number; until: number }>()
  function rate(key: string, max: number) {
    for (const [k, v] of limits) if (v.until < Date.now()) limits.delete(k)
    let entry = limits.get(key)
    if (!entry) { if (limits.size >= 4096) throw new ApiError('RATE_LIMITED', 429); entry = { count: 0, until: Date.now() + 60_000 }; limits.set(key, entry) }
    if (++entry.count > max) throw new ApiError('RATE_LIMITED', 429)
  }
  function token(req: IncomingMessage): string {
    const authorization = req.headers.authorization
    if (authorization) return authorization.startsWith('Bearer ') ? authorization.slice(7) : ''
    return /(?:^|;\s*)dsh_session=([A-Za-z0-9_-]+)/.exec(req.headers.cookie ?? '')?.[1] ?? ''
  }
  async function accountAuth(req: IncomingMessage) {
    const key = hash(token(req)), session = sessions.get(key)
    if (!session || session.expires <= Date.now()) { sessions.delete(key); throw new ApiError('ACCOUNT_AUTH_REQUIRED', 401) }
    await identities?.ensure(session.userId)
    if (sessions.get(key) !== session) throw new ApiError('ACCOUNT_AUTH_REQUIRED', 401)
    return session.userId
  }
  /**
   * Account auth that also recognizes a *device* bearer. The web login page reaches the account
   * routes with a session cookie; the plugin (Desktop/Host) authenticates with its own device
   * access token and must be able to manage the same account's devices — list, rename, and remove
   * the others. When the Bearer is a valid device credential, resolve it to the account it belongs
   * to and surface its own deviceId so a caller can be told apart from a plain login session. A
   * token that is neither a live session nor a valid device still 401s.
   */
  async function accountAuthDevice(req: IncomingMessage): Promise<{ userId: string; deviceId: string | undefined }> {
    const key = hash(token(req))
    const session = sessions.get(key)
    if (session && session.expires > Date.now()) {
      await identities?.ensure(session.userId)
      if (sessions.get(key) === session) return { userId: session.userId, deviceId: undefined }
      sessions.delete(key)
    }
    // Fall back to a device bearer; authenticate() throws DEVICE_REVOKED / AUTH_REQUIRED, which
    // the route handler maps to 401 exactly as the session path does.
    const device = store.authenticate(token(req))
    await identities?.ensure(device.ownerId)
    return { userId: device.ownerId, deviceId: device.descriptor.deviceId }
  }
  async function deviceAuth(req: IncomingMessage) {
    if (!req.headers.authorization?.startsWith('Bearer ')) throw new ApiError('AUTH_REQUIRED', 401)
    const bearer = req.headers.authorization.slice(7), device = store.authenticate(bearer)
    await identities?.ensure(device.ownerId)
    return store.authenticate(bearer)
  }
  function cookie(value: string, age: number): string { return `dsh_session=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${url.protocol === 'https:' ? '; Secure' : ''}` }
  const profile = (userId: string) => ({ userId, account: store.user(userId).account, profile: { displayName: store.user(userId).account }, isAdmin: false })
  const oauthFlows = new Map<string, { provider: SupabaseOAuthProvider; verifier: string; proofHash: string; expires: number; deviceLogin?: string }>()
  const callbackPath = '/api/v1/auth/supabase/callback'
  // Concurrent tabs must not overwrite each other's proof. The public state is
  // only a lookup key. Possession of the return URL alone cannot redeem a flow.
  function proofName(key: string) { return 'dsh_oauth_' + key.slice(0, 24) }
  function flowCookie(key: string, value: string, age: number) {
    return `${proofName(key)}=${value}; Path=${callbackPath}; HttpOnly; SameSite=Lax; Max-Age=${age}${url.protocol === 'https:' ? '; Secure' : ''}`
  }
  const wechatFlows = new Map<string, { expires: number; deviceLogin?: string; qrKey?: string }>()
  const qrSessions = new Map<string, { provider: 'wechat'; expires: number; status: 'pending' | 'complete'; token?: string }>()
  const wechatCallbackPath = '/api/v1/auth/wechat/callback'
  const qrOpenPrefix = '/api/v1/auth/oauth/qr/open/'
  function wechatFlowCookie(value: string, age: number) { return `dsh_wechat_oauth=${value}; Path=${wechatCallbackPath}; HttpOnly; SameSite=Lax; Max-Age=${age}${url.protocol === 'https:' ? '; Secure' : ''}` }
  function issueSession(userId: string) {
    for (const [key, session] of sessions) if (session.expires <= Date.now()) sessions.delete(key)
    if (sessions.size >= 256) throw new ApiError('RATE_LIMITED', 429)
    const value = secret(), expiresAt = Date.now() + 8 * 3600_000
    sessions.set(hash(value), { userId, expires: expiresAt })
    return { ...profile(userId), token: value, expiresAt }
  }
  const server = createServer({ requestTimeout: 15000, headersTimeout: 10000 }, (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
    void route(req, res).catch(error => {
      if (res.headersSent || res.destroyed) return
      const e = error instanceof ApiError ? error : error instanceof z.ZodError ? new ApiError('INVALID_MESSAGE') : new ApiError('INTERNAL_ERROR', 500)
      if (e.status === 429) res.setHeader('Retry-After', '60')
      const requestId = randomUUID()
      const details = error instanceof ExchangeValidationError ? { failures: error.failures } : undefined
      if (req.method === 'POST' && req.url?.split('?')[0] === '/api/v1/auth/device/exchange' && e.status === 400) {
        logger.warn('device_exchange_rejected', { requestId, errorCode: e.code, httpStatus: e.status,
          stage: details ? 'request_schema' : 'request_or_business_validation', ...(details ?? {}) })
      }
      json(res, e.status, { error: { code: e.code, message: e.code, requestId,
        retryable: e.status === 429 || e.status >= 500, ...(details ? { details } : {}) } })
    })
  })
  // Normalize at this boundary as well: a programmatic caller may pass NaN,
  // Infinity or a negative value straight through the Config object.
  const timing = normalizeGatewayOptions({
    helloTimeoutMs: config.helloTimeoutMs,
    heartbeatIntervalMs: config.heartbeatIntervalMs,
    heartbeatDisconnectMs: config.heartbeatDisconnectMs,
    forceTerminateGraceMs: config.forceTerminateGraceMs,
  })
  const gateway = new Gateway(server, store, url.origin, {
    ...timing,
    maxFramesPerSec: normalizeMaxFramesPerSec(config.maxFramesPerSec),
    logLevel: config.logLevel,
    logger: logger.child('gateway'),
    turnEnabled: ice.turnUrls.length > 0,
  })
  function descriptor(d: ReturnType<Store['get']>) {
    return { ...d.descriptor, membershipId: `account:${d.ownerId === store.legacyUserId ? hash(store.account).slice(0, 16) : hash(d.ownerId).slice(0, 32)}`, online: gateway.peers.has(d.descriptor.deviceId), lastSeenAt: d.lastSeenAt }
  }
  async function route(req: IncomingMessage, res: ServerResponse) {
    const requestUrl = new URL(req.url ?? '/', url)
    const path = requestUrl.pathname
    const method = req.method
    const iosLatestPath = config.iosLatestFile ?? join(dirname(config.dataFile), 'ios-latest.json')
    const androidLatestPath = config.androidLatestFile ?? join(dirname(config.dataFile), 'android-latest.json')
    const androidApkPath = config.androidApkFile ?? join(dirname(config.dataFile), 'xagent-android.apk')
    const staticAsset = path.startsWith('/assets/') || ['/icon.png', '/xcodex-mark.svg', '/brand-whale.webp', '/landing-atmosphere.webp'].includes(path)
    const publicReleasePath = ['/ios/latest.json', '/android/latest.json', '/android/latest.apk'].includes(path)
    const spaRoute = method === 'GET' && !staticAsset && !path.startsWith('/api/') && !path.startsWith('/ws/') && !['/health', '/healthz', '/ready'].includes(path) && !publicReleasePath
    // A cross-site OAuth redirect chain stays cross-site through the final document.
    // Public HTML/assets contain no account data; protected APIs retain both checks.
    const publicGet = method === 'GET' && (spaRoute || staticAsset || path === callbackPath || path === wechatCallbackPath || path.startsWith(qrOpenPrefix) || publicReleasePath)
    if (!publicGet && req.headers.origin && req.headers.origin !== url.origin) throw new ApiError('AUTH_INVALID', 403)
    if (!publicGet && req.headers['sec-fetch-site'] === 'cross-site') throw new ApiError('AUTH_INVALID', 403)
    if (method === 'GET' && path === '/ios/latest.json') {
      if (!existsSync(iosLatestPath)) {
        json(res, 404, { error: { code: 'NOT_FOUND', message: 'iOS release metadata not configured' } })
        return
      }
      try {
        const raw = JSON.parse(readFileSync(iosLatestPath, 'utf8'))
        const parsed = iosLatestSchema.safeParse(raw)
        if (!parsed.success) {
          json(res, 500, { error: { code: 'INVALID_CONFIG', message: 'Invalid iOS release metadata' } })
          return
        }
        res.setHeader('Cache-Control', 'public, max-age=300')
        json(res, 200, parsed.data)
      } catch {
        json(res, 500, { error: { code: 'INVALID_CONFIG', message: 'Unreadable iOS release metadata' } })
      }
      return
    }
    if (method === 'GET' && (path === '/android/latest.json' || path === '/android/latest.apk')) {
      const release = resolveAndroidRelease(config.androidDownloadUrl, androidLatestPath, androidApkPath)
      if (release.status === 'invalid') {
        json(res, 500, { error: { code: 'INVALID_CONFIG', message: release.message } })
        return
      }
      if (release.status === 'missing') {
        json(res, 404, { error: { code: 'NOT_FOUND', message: 'Android release not configured' } })
        return
      }
      if (path === '/android/latest.json') {
        res.setHeader('Cache-Control', 'public, max-age=60')
        json(res, 200, release.metadata)
        return
      }
      if (release.filePath) {
        res.writeHead(200, {
          'Content-Type': 'application/vnd.android.package-archive',
          'Content-Disposition': 'attachment; filename="xagent.apk"',
          'Content-Length': String(release.fileSize),
          'Cache-Control': 'no-cache',
        })
        const stream = createReadStream(release.filePath)
        stream.on('error', () => {
          if (!res.headersSent) json(res, 500, { error: { code: 'INTERNAL_ERROR', message: 'Failed to read Android APK' } })
          else res.destroy()
        })
        stream.pipe(res)
        return
      }
      const target = release.metadata.downloadUrl
      if (target === '/android/latest.apk' || target === `${url.origin}/android/latest.apk`) {
        json(res, 404, { error: { code: 'NOT_FOUND', message: 'Android APK file not found' } })
        return
      }
      res.writeHead(302, { Location: target, 'Cache-Control': 'no-cache' })
      res.end()
      return
    }
    if (method === 'GET' && path === callbackPath) {
      rate(`oauth-callback:${clientAddress(req, trustedProxyIps)}`, 30)
      // Only the initiating browser can redeem a single-use, server-held PKCE flow.
      const state = requestUrl.searchParams.get('remote_state') ?? ''
      const key = hash(state)
      const pending = /^[A-Za-z0-9_-]{43}$/.test(state) ? oauthFlows.get(key) : undefined
      const prefix = proofName(key) + '='
      const proof = (req.headers.cookie ?? '').split(/;\s*/).find(part => part.startsWith(prefix))?.slice(prefix.length)
      // A cross-site form POST followed by a redirect can omit Lax cookies.
      // Retry once from a top-level same-origin document, with the same checks.
      // Never put callback data in the HTML or issue a proof on the return path.
      if (pending?.provider === 'apple' && pending.expires > Date.now() && !proof &&
          req.headers['sec-fetch-mode'] === 'navigate' && req.headers['sec-fetch-site'] === 'cross-site' &&
          !requestUrl.searchParams.has('oauth_retry')) {
        const nonce = secret()
        res.setHeader('Content-Security-Policy', `default-src 'none'; script-src 'nonce-${nonce}'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`)
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        res.end(`<!doctype html><meta charset="utf-8"><title>Xagent</title><script nonce="${nonce}">const u=new URL(location.href);u.hash='';u.searchParams.set('oauth_retry','1');location.replace(u.href)</script>`)
        return
      }
      const flow = pending && proof && equal(hash(proof), pending.proofHash) ? pending : undefined
      let destination = '/app/remote'
      try {
        if (!identities || !provider.oauthExchange || !flow || flow.expires <= Date.now()) throw new ApiError('AUTH_FLOW_EXPIRED', 401)
        oauthFlows.delete(key)
        const code = requestUrl.searchParams.get('code')
        if (flow.provider === 'apple' && ['server_error', 'temporarily_unavailable', 'invalid_request'].includes(requestUrl.searchParams.get('error') ?? '')) {
          throw new ApiError('AUTH_SERVICE_UNAVAILABLE', 503)
        }
        if (requestUrl.searchParams.has('error') || !code || code.length > 4096) throw new ApiError('AUTH_CANCELLED', 401)
        if (flow.deviceLogin) deviceLogins.browser(flow.deviceLogin)
        const grant = await provider.oauthExchange(code, flow.verifier)
        // Apple's relay address must never trigger a legacy migration by email.
        if (flow.provider === 'apple' && (grant.provider !== 'supabase' || grant.subjectSource !== 'supabase' || !z.string().uuid().safeParse(grant.subject).success)) {
          throw new ApiError('ACCOUNT_IDENTITY_CONFLICT', 409)
        }
        const session = issueSession(identities.accept(grant, { adoptSameEmail: flow.provider !== 'apple' }))
        if (flow.deviceLogin) destination = '/app/login#device_login=' + encodeURIComponent(flow.deviceLogin)
        res.setHeader('Set-Cookie', [cookie(session.token, 8 * 3600), flowCookie(key, '', 0)])
      } catch (error) {
        const code = error instanceof ApiError ? error.code : 'AUTH_SERVICE_UNAVAILABLE'
        destination = '/app/login?auth_error=' + encodeURIComponent(code) + (flow?.deviceLogin ? '#device_login=' + encodeURIComponent(flow.deviceLogin) : '')
        if (flow) res.setHeader('Set-Cookie', flowCookie(key, '', 0))
        const stage = !pending ? 'unknown_flow' : pending.expires <= Date.now() ? 'expired'
          : !proof ? 'missing_proof' : !flow ? 'wrong_proof'
          : requestUrl.searchParams.has('error') ? 'upstream_callback' : 'exchange'
        logger.warn('oauth_callback_rejected', { stage, errorCode: code, provider: pending?.provider ?? 'unknown',
          retried: requestUrl.searchParams.has('oauth_retry') })
      }
      res.writeHead(303, { Location: destination }); res.end(); return
    }
    if (method === 'GET' && path === wechatCallbackPath) {
      rate(`wechat-callback:${clientAddress(req, trustedProxyIps)}`, 30)
      const state = requestUrl.searchParams.get('state') ?? ''
      const browserState = /(?:^|;\s*)dsh_wechat_oauth=([A-Za-z0-9_-]+)/.exec(req.headers.cookie ?? '')?.[1] ?? ''
      const flow = wechatFlows.get(hash(state))
      let destination = '/app/remote'
      try {
        if (!wechat || !state || !equal(state, browserState) || !flow || flow.expires <= Date.now()) throw new ApiError('AUTH_FLOW_EXPIRED', 401)
        wechatFlows.delete(hash(state))
        const code = requestUrl.searchParams.get('code')
        if (requestUrl.searchParams.has('error') || !code || code.length > 4096) throw new ApiError('AUTH_CANCELLED', 401)
        if (flow.deviceLogin) deviceLogins.browser(flow.deviceLogin)
        const identity = await wechat.exchangeCode(code)
        store.setWechatUser(identity.id, identity.account)
        const session = issueSession(identity.id)
        if (flow.qrKey) {
          const qr = qrSessions.get(flow.qrKey)
          if (qr && qr.expires > Date.now() && qr.status === 'pending') {
            qr.status = 'complete'
            qr.token = session.token
          }
          res.setHeader('Set-Cookie', [cookie(session.token, 8 * 3600), wechatFlowCookie('', 0)])
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
          res.end('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>微信登录成功 - Xagent</title><style>body{font-family:-apple-system,BlinkMacSystemFont,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#f7f8fa;color:#111}main{background:#fff;padding:32px;border-radius:16px;box-shadow:0 8px 30px rgba(0,0,0,.06);text-align:center;max-width:360px}h1{font-size:20px;margin:0 0 10px;color:#07C160}p{font-size:14px;color:#555;margin:0 0 20px}a{display:inline-block;padding:8px 18px;border-radius:8px;background:#111;color:#fff;text-decoration:none;font-size:14px}</style></head><body><main><h1>微信登录成功</h1><p>授权已完成，请返回 Xagent 客户端继续使用。</p><a href="/app/remote">前往网页控制台</a></main></body></html>')
          return
        }
        if (flow.deviceLogin) destination = '/app/login#device_login=' + encodeURIComponent(flow.deviceLogin)
        res.setHeader('Set-Cookie', [cookie(session.token, 8 * 3600), wechatFlowCookie('', 0)])
      } catch (error) {
        const code = error instanceof ApiError ? error.code : 'AUTH_SERVICE_UNAVAILABLE'
        destination = '/app/login?auth_error=' + encodeURIComponent(code) + (flow?.deviceLogin ? '#device_login=' + encodeURIComponent(flow.deviceLogin) : '')
        res.setHeader('Set-Cookie', wechatFlowCookie('', 0))
      }
      res.writeHead(303, { Location: destination }); res.end(); return
    }
    if (method === 'GET' && path.startsWith(qrOpenPrefix)) {
      rate(`wechat-qr-open:${clientAddress(req, trustedProxyIps)}`, 30)
      let qrId = ''
      try { qrId = decodeURIComponent(path.slice(qrOpenPrefix.length)) } catch { qrId = '' }
      const qrKey = hash(qrId)
      const qr = qrSessions.get(qrKey)
      if (!wechat || !qrId || !qr || qr.expires <= Date.now() || qr.status !== 'pending') {
        if (qr && qr.expires <= Date.now()) qrSessions.delete(qrKey)
        res.writeHead(303, { Location: '/app/login?auth_error=AUTH_FLOW_EXPIRED' }); res.end(); return
      }
      for (const [key, entry] of wechatFlows) if (entry.expires <= Date.now()) wechatFlows.delete(key)
      if (wechatFlows.size >= 256) throw new ApiError('RATE_LIMITED', 429)
      const state = secret()
      wechatFlows.set(hash(state), { expires: Math.min(qr.expires, Date.now() + 300_000), qrKey })
      res.setHeader('Set-Cookie', wechatFlowCookie(state, 300))
      res.writeHead(302, { Location: wechat.authorizeUrl(state, url.origin + wechatCallbackPath) }); res.end(); return
    }
    if (method === 'GET' && (spaRoute || staticAsset)) {
      const name = staticAsset ? path.slice(1) : 'index.html'
      const asset = assets.get(name)
      if (!asset) throw new ApiError('METHOD_NOT_FOUND', 404)
      const contentType = name.endsWith('.tgz') ? 'application/gzip' : name.endsWith('.js') ? 'text/javascript; charset=utf-8' : name.endsWith('.css') ? 'text/css; charset=utf-8' : name.endsWith('.svg') ? 'image/svg+xml' : name.endsWith('.png') ? 'image/png' : name.endsWith('.jpg') ? 'image/jpeg' : name.endsWith('.webp') ? 'image/webp' : 'text/html; charset=utf-8'
      if (!staticAsset) res.setHeader('Cache-Control', 'no-cache')
      res.setHeader('Content-Type', contentType)
      res.end(asset); return
    }
    if (method === 'GET' && (path === '/health' || path === '/healthz' || path === '/ready')) { json(res, 200, { status: 'ok' }); return }
    const client = clientAddress(req, trustedProxyIps)
    rate(`api:${client}`, 240)
    if (method === 'POST' && path.startsWith('/api/v1/auth/device/')) {
      const action = path.slice('/api/v1/auth/device/'.length)
      if (action === 'complete' && req.headers.origin !== url.origin) throw new ApiError('AUTH_INVALID', 403)
      if (action === 'start') rate(`device-start:${client}`, 10)
      const data = await body(req)
      let result: unknown
      if (action === 'start') result = deviceLogins.start(data)
      else if (action === 'poll') result = deviceLogins.poll(data)
      else if (action === 'cancel') result = deviceLogins.cancel(data)
      else if (action === 'exchange') result = await deviceLogins.exchange(data, async id => { await identities?.ensure(id) })
      else if (action === 'complete') {
        const { browserToken } = z.object({ browserToken: z.string() }).strict().parse(data)
        result = deviceLogins.complete(browserToken, await accountAuth(req))
      } else throw new ApiError('METHOD_NOT_FOUND', 404)
      json(res, 200, result); return
    }
    if (method === 'GET' && path === '/api/v1/auth/methods') {
      json(res, 200, { mode: identities ? 'supabase' : 'local', google: !!identities && !!provider.oauthUrl, apple: appleLogin, emailCode: !!identities && !!provider.sendOtp, wechat: Boolean(wechat) }); return
    }
    if (method === 'POST' && path === '/api/v1/auth/wechat/start') {
      if (!wechat) throw new ApiError('METHOD_NOT_FOUND', 404)
      // Browser-only BFF endpoint: reject login CSRF, including requests with no Origin.
      if (req.headers.origin !== url.origin) throw new ApiError('AUTH_INVALID', 403)
      rate(`login:${client}`, 20)
      for (const [key, flow] of wechatFlows) if (flow.expires <= Date.now()) wechatFlows.delete(key)
      if (wechatFlows.size >= 256) throw new ApiError('RATE_LIMITED', 429)
      const { deviceLogin } = z.object({ deviceLogin: z.string().optional() }).parse(await body(req))
      if (deviceLogin) deviceLogins.browser(deviceLogin)
      const state = secret()
      const destination = wechat.authorizeUrl(state, url.origin + wechatCallbackPath)
      wechatFlows.set(hash(state), { expires: Date.now() + 600000, deviceLogin })
      res.setHeader('Set-Cookie', wechatFlowCookie(state, 600))
      json(res, 200, { url: destination }); return
    }
    if (method === 'GET' && path === '/api/v1/auth/oauth/providers') {
      const items = wechat ? [{
        id: 'wechat',
        displayName: '微信',
        startUrl: '/api/v1/auth/wechat/start',
        qrStartUrl: '/api/v1/auth/oauth/qr/start?provider=wechat',
      }] : []
      json(res, 200, { items }); return
    }
    if (method === 'POST' && path === '/api/v1/auth/oauth/qr/start') {
      const providerId = requestUrl.searchParams.get('provider') ?? ''
      if (!wechat || providerId !== 'wechat') throw new ApiError('METHOD_NOT_FOUND', 404)
      rate(`oauth-qr-start:${client}`, 20)
      for (const [key, entry] of qrSessions) if (entry.expires <= Date.now()) qrSessions.delete(key)
      if (qrSessions.size >= 256) throw new ApiError('RATE_LIMITED', 429)
      const qrId = secret()
      qrSessions.set(hash(qrId), { provider: 'wechat', expires: Date.now() + 300_000, status: 'pending' })
      json(res, 200, {
        qrId,
        provider: 'wechat',
        scanUrl: `${url.origin}${qrOpenPrefix}${encodeURIComponent(qrId)}`,
        expiresIn: 300,
      }); return
    }
    if (method === 'GET' && path.startsWith('/api/v1/auth/oauth/qr/') && !path.startsWith(qrOpenPrefix)) {
      let qrId = ''
      try { qrId = decodeURIComponent(path.slice('/api/v1/auth/oauth/qr/'.length)) } catch { qrId = '' }
      const qrKey = hash(qrId)
      const entry = qrId ? qrSessions.get(qrKey) : undefined
      if (!entry || entry.expires <= Date.now()) {
        if (entry) qrSessions.delete(qrKey)
        json(res, 200, { status: 'expired' }); return
      }
      if (entry.status === 'complete' && entry.token) {
        const issued = entry.token
        qrSessions.delete(qrKey)
        json(res, 200, { status: 'complete', token: issued }); return
      }
      json(res, 200, { status: 'pending' }); return
    }
    if (method === 'POST' && path.startsWith('/api/v1/auth/supabase/')) {
      if (!identities) throw new ApiError('METHOD_NOT_FOUND', 404)
      // Browser-only BFF endpoints: reject login CSRF, including requests with no Origin.
      if (req.headers.origin !== url.origin) throw new ApiError('AUTH_INVALID', 403)
      rate(`login:${client}`, 20)
      const oauthProvider = path === '/api/v1/auth/supabase/google' ? 'google'
        : path === '/api/v1/auth/supabase/apple' && appleLogin ? 'apple' : undefined
      if (oauthProvider && provider.oauthUrl) {
        for (const [key, flow] of oauthFlows) if (flow.expires <= Date.now()) oauthFlows.delete(key)
        if (oauthFlows.size >= 256) throw new ApiError('RATE_LIMITED', 429)
        const { deviceLogin } = z.object({ deviceLogin: z.string().optional() }).parse(await body(req))
        if (deviceLogin) deviceLogins.browser(deviceLogin)
        const state = secret(), verifier = secret()
        const challenge = createHash('sha256').update(verifier).digest('base64url')
        const redirectTo = url.origin + callbackPath + '?remote_state=' + encodeURIComponent(state)
        const destination = await provider.oauthUrl(redirectTo, challenge, oauthProvider)
        const key = hash(state), proof = secret()
        oauthFlows.set(key, { provider: oauthProvider, verifier, proofHash: hash(proof), expires: Date.now() + 600000, deviceLogin })
        res.setHeader('Set-Cookie', flowCookie(key, proof, 600))
        json(res, 200, { url: destination }); return
      }
      if (path === '/api/v1/auth/supabase/otp/send' && provider.sendOtp) {
        const { email } = z.object({ email: z.string().trim().email().max(254) }).parse(await body(req))
        rate(`otp:${hash(email.toLowerCase())}`, 1)
        await provider.sendOtp(email.toLowerCase())
        json(res, 200, { status: 'sent' }); return
      }
      let userId: string
      if (path === '/api/v1/auth/supabase/otp/verify' && provider.verifyOtp) {
        const data = z.object({ email: z.string().trim().email().max(254), code: z.string().regex(/^\d{6,8}$/) }).parse(await body(req))
        userId = identities.accept(await provider.verifyOtp(data.email.toLowerCase(), data.code))
      } else if (path === '/api/v1/auth/supabase/password' && provider.passwordLogin) {
        const data = loginSchema.parse(await body(req))
        userId = identities.accept(await provider.passwordLogin(data.email.trim().toLowerCase(), data.password))
      } else throw new ApiError('METHOD_NOT_FOUND', 404)
      const session = issueSession(userId)
      res.setHeader('Set-Cookie', cookie(session.token, 8 * 3600))
      json(res, 200, session); return
    }
    if (method === 'POST' && (path === '/api/v1/auth/login' || path === '/api/v1/auth/account/password' || path === '/api/v1/auth/legacy/login' && config.allowLegacyLogin)) {
      rate(`login:${client}`, 20)
      const credentials = loginSchema.parse(await body(req))
      let userId: string
      if (identities && provider?.passwordLogin && path === '/api/v1/auth/account/password') {
        userId = identities.accept(await provider.passwordLogin(credentials.email.trim().toLowerCase(), credentials.password))
      } else if (identities && path !== '/api/v1/auth/legacy/login') userId = await identities.login(credentials.email.trim().toLowerCase(), credentials.password)
      else {
        if (!equal(credentials.email.trim(), store.account) || !equal(credentials.password, config.password)) throw new ApiError('AUTH_INVALID', 401)
        userId = store.legacyUserId
      }
      const session = issueSession(userId)
      res.setHeader('Set-Cookie', cookie(session.token, 8 * 3600))
      json(res, 200, session); return
    }
    if (method === 'GET' && path === '/api/v1/auth/me') { const userId = await accountAuth(req); json(res, 200, profile(userId)); return }
    if (method === 'POST' && path === '/api/v1/auth/logout') {
      sessions.delete(hash(token(req))); res.setHeader('Set-Cookie', cookie('', 0)); json(res, 200, { status: 'ok' }); return
    }
    if (method === 'GET' && path === '/api/v1/account/devices') {
      const { userId } = await accountAuthDevice(req); json(res, 200, { items: store.list(userId).map(descriptor), serverUrl: url.origin, transport: 'webrtc' }); return
    }
    if (method === 'POST' && (path === '/api/v1/devices/register' || path === '/api/v1/devices/register-owned-role')) {
      const source = path.endsWith('register-owned-role') ? await deviceAuth(req) : undefined
      const ownerId = source ? source.ownerId : await accountAuth(req)
      const { device } = deviceRegistrationRequestSchema.parse(await body(req))
      if (source && (source.descriptor.deviceId === device.deviceId || source.descriptor.role === device.role)) throw new ApiError('INVALID_MESSAGE', 409)
      json(res, 200, store.register(device, ownerId)); return
    }
    if (method === 'POST' && path === '/api/v1/auth/refresh') {
      const data = deviceRefreshRequestSchema.parse(await body(req))
      const ownerId = store.refreshOwner(data.deviceId, data.refreshToken)
      await identities?.ensure(ownerId)
      json(res, 200, store.refresh(data.deviceId, data.refreshToken)); return
    }
    if (method === 'DELETE' && path === '/api/v1/devices/self') {
      store.revoke(store.authenticate(token(req)).descriptor.deviceId); json(res, 200, { status: 'revoked' }); return
    }
    if (method === 'GET' && path === '/api/v1/me') { json(res, 200, descriptor(await deviceAuth(req))); return }
    if (method === 'GET' && path === '/api/v1/turn/credentials') {
      const source = await deviceAuth(req)
      const connectionId = requestUrl.searchParams.get('connection_id') ?? ''
      if (!connectionId || connectionId.length > 128) throw new ApiError('INVALID_MESSAGE')
      if (!gateway.authorizeIce(source.descriptor.deviceId, connectionId)) throw new ApiError('CONNECTION_NOT_FOUND', 404)
      json(res, 200, { iceServers: buildIceServers(ice, source.descriptor.deviceId) }); return
    }
    if (method === 'GET' && path === '/api/v1/devices') {
      const source = await deviceAuth(req)
      if (source.descriptor.role !== 'client') throw new ApiError('MEMBERSHIP_REQUIRED', 403)
      const items = store.list(source.ownerId).filter(d => d.descriptor.role === 'host').map(d => {
        const { identityKey: _key, ...item } = descriptor(d)
        return item
      })
      json(res, 200, { items, nextCursor: null }); return
    }
    const renameMatch = /^\/api\/v1\/devices\/([^/]+)\/name$/.exec(path)
    if (method === 'POST' && renameMatch) {
      const { userId } = await accountAuthDevice(req)
      store.owned(renameMatch[1]!, userId)
      const { name } = z.object({ name: z.string().trim().min(1).max(80) }).parse(await body(req))
      store.rename(renameMatch[1]!, name)
      json(res, 200, descriptor(store.get(renameMatch[1]!))); return
    }
    // "从账号移除": a device revokes a sibling on the same account. Self-removal stays on
    // DELETE /devices/self (checked above, literal path), so this generic route also refuses a
    // caller's own deviceId as a 409 rather than a silent success — a mis-click can't log the user
    // out of the machine they're on. Ownership is re-checked by store.owned(), so a cross-account
    // target is a 404, not a 403 that leaks the device's existence.
    const removeMatch = /^\/api\/v1\/devices\/([^/]+)$/.exec(path)
    if (method === 'DELETE' && removeMatch) {
      const { userId, deviceId } = await accountAuthDevice(req)
      const target = removeMatch[1]!
      if (target === deviceId) throw new ApiError('INVALID_MESSAGE', 409)
      store.owned(target, userId)
      store.revoke(target)
      json(res, 200, { status: 'revoked', deviceId: target }); return
    }
    const match = /^\/api\/v1\/devices\/([^/]+)(\/presence)?$/.exec(path)
    if (method === 'GET' && match) {
      const source = await deviceAuth(req), target = store.owned(match[1]!, source.ownerId)
      if (source.descriptor.role === target.descriptor.role) throw new ApiError('MEMBERSHIP_REQUIRED', 403)
      const d = descriptor(target)
      json(res, 200, match[2] ? { deviceId: d.deviceId, online: d.online, lastSeenAt: d.lastSeenAt } : d); return
    }
    if (method === 'POST' && path === '/api/v1/host/liveActivity/state') {
      const host = await deviceAuth(req)
      if (host.descriptor.role !== 'host') throw new ApiError('MEMBERSHIP_REQUIRED', 403)
      const data = await body(req)
      const report = liveActivityStateReportSchema.parse(data)
      const { stored } = store.reportLiveActivity(host.descriptor.deviceId, report)
      json(res, 200, { stored }); return
    }
    // The Host's "notify my phone" setting. GET returns the switch, event toggles and each
    // chosen phone's id, platform and whether it holds a push token (never the token). PUT
    // persists all three in one write; a phone of another account is rejected, one of this
    // account without a push token is stored and reported as not ready.
    if (path === '/api/v1/host/notification-preferences') {
      const host = await deviceAuth(req)
      if (host.descriptor.role !== 'host') throw new ApiError('MEMBERSHIP_REQUIRED', 403)
      if (method === 'GET') {
        json(res, 200, store.plainAlertPreferenceView(host.ownerId, host.descriptor.deviceId)); return
      }
      if (method === 'PUT') {
        store.setHostNotificationPreference(host.ownerId, host.descriptor.deviceId, await body(req))
        json(res, 200, store.plainAlertPreferenceView(host.ownerId, host.descriptor.deviceId)); return
      }
    }
    if (method === 'POST' && path === '/api/v1/host/liveActivity/permission') {
      const host = await deviceAuth(req)
      if (host.descriptor.role !== 'host') throw new ApiError('MEMBERSHIP_REQUIRED', 403)
      const data = await body(req)
      const { granted } = store.registerLiveActivityPermission(host.descriptor.deviceId, data)
      json(res, 200, { granted }); return
    }
    if (method === 'POST' && path === '/api/v1/ios/liveActivity/register') {
      const ios = await deviceAuth(req)
      if (ios.descriptor.role !== 'client') throw new ApiError('MEMBERSHIP_REQUIRED', 403)
      const data = await body(req) as Record<string, unknown>
      const runRef = typeof data.runRef === 'string' ? data.runRef : ''
      // The phone's own device id comes from deviceAuth, never the request body.
      const hostDeviceId = store.hostForPermission(runRef, ios.descriptor.deviceId)
      if (!hostDeviceId) throw new ApiError('RUN_NOT_OWNED_BY_HOST', 409)
      const { bound } = store.registerLiveActivityActivity(hostDeviceId, { ...data, iosDeviceId: ios.descriptor.deviceId })
      json(res, 200, { bound }); return
    }
    if (method === 'POST' && path === '/api/v1/ios/liveActivity/rotate') {
      const ios = await deviceAuth(req)
      if (ios.descriptor.role !== 'client') throw new ApiError('MEMBERSHIP_REQUIRED', 403)
      const data = await body(req) as Record<string, unknown>
      const runRef = typeof data.runRef === 'string' ? data.runRef : ''
      const hostDeviceId = store.hostForPermission(runRef, ios.descriptor.deviceId)
      if (!hostDeviceId) throw new ApiError('RUN_NOT_OWNED_BY_HOST', 409)
      const { revoked } = store.revokeLiveActivityToken(hostDeviceId, { ...data, iosDeviceId: ios.descriptor.deviceId })
      json(res, 200, { revoked }); return
    }
    if (method === 'POST' && path === '/api/v1/ios/liveActivity/end') {
      const ios = await deviceAuth(req)
      if (ios.descriptor.role !== 'client') throw new ApiError('MEMBERSHIP_REQUIRED', 403)
      const data = await body(req) as Record<string, unknown>
      const runRef = typeof data.runRef === 'string' ? data.runRef : ''
      const hostDeviceId = store.hostForPermission(runRef, ios.descriptor.deviceId)
      if (!hostDeviceId) throw new ApiError('RUN_NOT_OWNED_BY_HOST', 409)
      const { ended } = store.endLiveActivitySubscription(hostDeviceId, { ...data, iosDeviceId: ios.descriptor.deviceId })
      json(res, 200, { ended }); return
    }
    if (method === 'POST' && path === '/api/v1/android/fcm/register') {
      const android = await deviceAuth(req)
      if (android.descriptor.role !== 'client') throw new ApiError('MEMBERSHIP_REQUIRED', 403)
      const data = await body(req)
      const { registered } = store.registerAndroidFcmDevice(android.ownerId, android.descriptor.deviceId, data)
      json(res, 200, { registered }); return
    }
    if (method === 'POST' && path === '/api/v1/android/fcm/unregister') {
      const android = await deviceAuth(req)
      if (android.descriptor.role !== 'client') throw new ApiError('MEMBERSHIP_REQUIRED', 403)
      const data = await body(req)
      const { unregistered } = store.unregisterAndroidFcmDevice(android.descriptor.deviceId, data)
      json(res, 200, { unregistered }); return
    }
    if (method === 'POST' && path === '/api/v1/ios/apns/register') {
      const ios = await deviceAuth(req)
      if (ios.descriptor.role !== 'client') throw new ApiError('MEMBERSHIP_REQUIRED', 403)
      const data = await body(req)
      const { registered } = store.registerIosApnsDevice(ios.ownerId, ios.descriptor.deviceId, data)
      json(res, 200, { registered }); return
    }
    if (method === 'POST' && path === '/api/v1/ios/apns/unregister') {
      const ios = await deviceAuth(req)
      if (ios.descriptor.role !== 'client') throw new ApiError('MEMBERSHIP_REQUIRED', 403)
      const data = await body(req)
      const { unregistered } = store.unregisterIosApnsDevice(ios.descriptor.deviceId, data)
      json(res, 200, { unregistered }); return
    }
    throw new ApiError('METHOD_NOT_FOUND', 404)
  }
  return { server, store, gateway, logger, close: async () => { identities?.close(); gateway.close(); if (liveActivityRetryTimer !== undefined) clearInterval(liveActivityRetryTimer); server.closeAllConnections(); await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())) } }
}
const iosLatestSchema = z.object({
  version: z.string().min(1),
  build: z.number().int().positive(),
  notes: z.string().default(''),
  appStoreUrl: z.string().url().refine(u => u.startsWith('https://'), 'appStoreUrl must use https'),
})

const androidDownloadUrlSchema = z.string().trim().min(1).refine(
  u => u.startsWith('https://') || u.startsWith('http://') || u.startsWith('/'),
  'downloadUrl must be an http(s) URL or root-relative path',
)

const androidLatestSchema = z.object({
  version: z.string().min(1),
  build: z.number().int().positive().optional(),
  notes: z.string().default(''),
  downloadUrl: androidDownloadUrlSchema,
})

type AndroidMetadata = {
  version?: string
  build?: number
  notes?: string
  downloadUrl: string
}

type AndroidReleaseResolution =
  | { status: 'ready'; metadata: AndroidMetadata; filePath?: string; fileSize?: number }
  | { status: 'missing' }
  | { status: 'invalid'; message: string }

function resolveAndroidRelease(
  configuredUrl: string | undefined,
  latestFilePath: string,
  apkFilePath: string,
): AndroidReleaseResolution {
  const trimmedUrl = configuredUrl?.trim()
  if (trimmedUrl) {
    const parsedUrl = androidDownloadUrlSchema.safeParse(trimmedUrl)
    if (!parsedUrl.success) return { status: 'invalid', message: 'Invalid Android download URL' }
    return { status: 'ready', metadata: { downloadUrl: parsedUrl.data } }
  }
  if (existsSync(latestFilePath)) {
    try {
      const raw = JSON.parse(readFileSync(latestFilePath, 'utf8'))
      const parsed = androidLatestSchema.safeParse(raw)
      if (!parsed.success) return { status: 'invalid', message: 'Invalid Android release metadata' }
      return { status: 'ready', metadata: parsed.data }
    } catch {
      return { status: 'invalid', message: 'Unreadable Android release metadata' }
    }
  }
  if (existsSync(apkFilePath)) {
    try {
      const stats = statSync(apkFilePath)
      if (stats.isFile()) {
        return {
          status: 'ready',
          metadata: { downloadUrl: '/android/latest.apk' },
          filePath: apkFilePath,
          fileSize: stats.size,
        }
      }
    } catch {
      return { status: 'invalid', message: 'Unreadable Android APK file' }
    }
  }
  return { status: 'missing' }
}

function json(res: ServerResponse, status: number, value: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(value))
}
