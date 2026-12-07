/**
 * APNs Live Activity delivery (protocol section 4). The Server signs an ES256 APNs token from
 * the configured team/key/private-key (the JWT header carries the key `kid` Apple's token
 * exchange requires) and POSTs a `liveactivity` push over HTTP/2 whose mutable content-state is
 * exactly the three keys state/revision/occurredAt — runRef is NOT in the body (it lives in the
 * immutable ActivityAttributes on the iOS side). The response is classified: 200 is an acceptance
 * (the binding's delivered revision may advance); 410 Unregistered means the push token is dead
 * and only that binding is revoked; 429/5xx are retryable (back off and retry); other 4xx are
 * permanent credential/config errors that must not be retried but are logged with the APNs reason
 * so an operator can locate a bad key/topic. No token or key ever reaches a log.
 */
import { createSign } from 'node:crypto'
import { connect as connectHttp2, type ClientHttp2Session, type IncomingHttpHeaders } from 'node:http2'
import { buildLiveActivityAps, type LiveActivityContentState } from '@dsh-remote/protocol'
import type { LiveActivityBinding, LiveActivityRecord } from './store.js'

export interface ApnsConfig {
  teamId: string
  /** The APNs key ID; carried as the JWT `kid` in the authorization bearer. */
  keyId: string
  /** The key's subject (the APNs capability identifier). Optional; retained for config symmetry —
   *  the JWT payload only needs teamId/aud, so a missing subject is harmless. */
  subject?: string
  bundleId: string
  environment: 'development' | 'production'
  /** Private-key DER (PKCS#8). */
  privateKeyPem: string
  /** The APNs authority, with an optional port for a local simulated APNs. Defaults to the Apple
   *  endpoints by environment. */
  host?: string
  /** Accept a self-signed / untrusted APNs TLS cert. Defaults to true (Apple); a self-hosted or
   *  local simulated APNs runs with false. */
  rejectUnauthorized?: boolean
  /** Override the request timeout. Defaults to APNS_REQUEST_TIMEOUT_MS. A shorter value lets a
   *  test observe the timeout path without waiting the production window. */
  requestTimeoutMs?: number
}

/** The four terminal states that terminate a Live Activity and therefore use an `end` push. */
export const TERMINAL_STATES = new Set(['done', 'failed', 'stopped', 'ended'])

function base64url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url')
}

/** Convert a DER-encoded ECDSA signature to the fixed-size R||S form a JWT ES256 signature
 *  requires: 32-byte R concatenated with 32-byte S for P-256, both zero-padded on the left. */
function derToRawSignature(der: Buffer): Buffer {
  let pos = 0
  if (der[pos] !== 0x30) throw new Error('Invalid DER signature: missing SEQUENCE')
  pos += 1
  if (der[pos] === 0x81) pos += 1 // long-form sequence length (defensive; 64-byte sigs use short form)
  pos += 1 // sequence length byte
  const readInteger = (): Buffer => {
    if (der[pos] !== 0x02) throw new Error('Invalid DER signature: missing INTEGER')
    const length = der[pos + 1]!
    const bytes = der.subarray(pos + 2, pos + 2 + length)
    pos += 2 + length
    return bytes
  }
  const r = readInteger()
  const s = readInteger()
  // A DER INTEGER may carry a leading 0x00 when its high bit is set — strip it so the value is
  // exactly its magnitude (at most 32 bytes for P-256).
  const stripLeadingZero = (value: Buffer): Buffer => (value.length > 1 && value[0] === 0x00 ? value.subarray(1) : value)
  const raw = Buffer.alloc(64)
  const rValue = stripLeadingZero(r)
  const sValue = stripLeadingZero(s)
  if (rValue.length > 32 || sValue.length > 32) throw new Error('Invalid DER signature: coordinate too long')
  rValue.copy(raw, 32 - rValue.length) // right-align R in the first 32 bytes (big-endian zero-pad)
  sValue.copy(raw, 64 - sValue.length) // right-align S in the second 32 bytes
  return raw
}

/** Build the ES256 APNs token. The header carries alg/typ and the APNs `kid` (the key ID Apple's
 *  token exchange uses to look up the public key); the payload carries only iss/iat/aud — no
 *  secret material. The signature is ECDSA P-256 / SHA-256, DER-encoded by Node and re-encoded to
 *  the raw R||S bytes a JWT ES256 signature requires. */
export function apnsToken(config: ApnsConfig, nowSeconds = Math.floor(Date.now() / 1000)): string {
  const header = base64url(JSON.stringify({ alg: 'ES256', typ: 'JWT', kid: config.keyId }))
  const payload = base64url(JSON.stringify({ iss: config.teamId, iat: nowSeconds, aud: 'apns' }))
  const signature = derToRawSignature(createSign('sha256').update(`${header}.${payload}`).sign(config.privateKeyPem))
  return `${header}.${payload}.${base64url(signature)}`
}

/** Content-state for a stored state: exactly state/revision/occurredAt. */
function contentState(state: LiveActivityRecord): LiveActivityContentState {
  return { state: state.state, revision: state.revision, occurredAt: state.occurredAt }
}

/** The display `aps` for a state change: always an `update`. A terminal state is first DISPLAYED
 *  as an update (protocol section 4: "first send the update that shows the terminal state"); the
 *  `end` that actually terminates the activity is a separate, delayed push (see
 *  `liveActivityEndAps`). This keeps the iOS card showing the final state in the stale window. */
export function liveActivityAps(state: LiveActivityRecord): Record<string, unknown> {
  return buildLiveActivityAps(contentState(state), 'update')
}

/** The delayed `end` `aps` that terminates a terminal Live Activity. Only terminal states reach
 *  here (the dispatcher schedules it after a terminal display is accepted); it carries the
 *  captured terminal state and the stale-date Apple requires. */
export function liveActivityEndAps(state: LiveActivityRecord): Record<string, unknown> {
  if (!TERMINAL_STATES.has(state.state)) return liveActivityAps(state)
  return buildLiveActivityAps(contentState(state), 'end', Math.floor(state.occurredAt / 1000))
}

/** The classified outcome of one APNs push. The Server stores this verdict to decide whether to
 *  advance the binding's delivered revision (accepted), revoke the dead-token binding
 *  (unregistered), back off and retry (retryable), or stop retrying this push and log the reason
 *  (permanent credential/config error). */
export type ApnsResult =
  | { outcome: 'accepted' }
  | { outcome: 'unregistered'; reason?: string }
  | { outcome: 'retryable'; reason?: string }
  | { outcome: 'permanent'; reason?: string }

export type ApnsSender = (binding: LiveActivityBinding, state: LiveActivityRecord, aps?: Record<string, unknown>) => Promise<ApnsResult>

/** Classify an APNs response by status and body. 200 is acceptance; 410 means the push token is
 *  dead (only that binding is revoked); 429/5xx are transient (back off and retry); other 4xx are
 *  permanent credential/config errors (TopicDisallowed, ExpiredProviderToken, …) that must not be
 *  retried but are surfaced with the APNs reason so an operator can locate a bad key or topic.
 *  The reason is a machine category from the JSON error body and never contains the token or key. */
export function classifyApnsResponse(status: number, bodyText?: string): ApnsResult {
  let reason: string | undefined
  if (bodyText !== undefined) {
    try { reason = (JSON.parse(bodyText) as { reason?: unknown }).reason as string | undefined } catch { /* non-JSON body */ }
  }
  if (status === 200) return { outcome: 'accepted' }
  if (status === 410) return { outcome: 'unregistered', ...(reason === undefined ? {} : { reason }) }
  if (status === 429 || status >= 500) return { outcome: 'retryable', ...(reason === undefined ? {} : { reason }) }
  return { outcome: 'permanent', ...(reason === undefined ? {} : { reason }) }
}

/** A push that has not received its full response within this window is treated as a retryable
 *  transport failure. A live-but-silent connection must not hold the binding's in-flight slot
 *  forever (that would block every later approval/completion state from being sent). */
export const APNS_REQUEST_TIMEOUT_MS = 10_000

/** POST one push over a real HTTP/2 connection to the APNs authority. Returns the :status and the
 *  response body. A TLS or connection failure rejects (the caller classifies it as retryable).
 *  The request is aborted if no full response arrives within `timeoutMs`, so a live-but-silent
 *  connection cannot hold the binding's in-flight slot indefinitely. The authority is
 *  scheme-aware: an `http://host:port` endpoint is a cleartext HTTP/2 (h2c) endpoint (a local
 *  simulated APNs that runs over plain TCP, no TLS — this is how the acceptance test verifies the
 *  real HTTP/2 transport without an Apple key or iPhone); a bare or `https://` authority uses TLS
 *  with `rejectUnauthorized` (true for Apple, false for a self-signed cert). */
export async function postApnsPush(
  host: string,
  pushToken: string,
  headers: Record<string, string>,
  body: string,
  connect: typeof connectHttp2 = connectHttp2,
  rejectUnauthorized = true,
  timeoutMs = APNS_REQUEST_TIMEOUT_MS,
): Promise<{ status: number; body: string }> {
  const cleartext = host.startsWith('http://')
  const url = cleartext ? host : `https://${host.startsWith('https://') ? host.slice('https://'.length) : host}`
  let session: ClientHttp2Session
  try { session = connect(url, cleartext ? {} : { rejectUnauthorized }) } catch (error) { throw error }
  return await new Promise((resolve, reject) => {
    const request = session.request({
      ':method': 'POST',
      ':path': `/3/device/${pushToken}`,
      'content-type': 'application/json',
      ...headers,
    })
    let timer: ReturnType<typeof setTimeout> | undefined
    const fail = (error: Error) => {
      if (timer !== undefined) clearTimeout(timer)
      try { request.destroy() } catch { /* already gone */ }
      session.close()
      reject(error)
    }
    if (timeoutMs > 0) timer = setTimeout(() => fail(new Error(`apns request timed out after ${timeoutMs}ms`)), timeoutMs)
    request.end(body)
    request.on('response', (response: IncomingHttpHeaders) => {
      const chunks: Buffer[] = []
      request.on('data', chunk => chunks.push(chunk as Buffer))
      request.on('end', () => {
        if (timer !== undefined) clearTimeout(timer)
        session.close()
        const status = Number(response[':status'])
        resolve({ status: Number.isFinite(status) ? status : 0, body: Buffer.concat(chunks).toString('utf8') })
      })
    })
    request.on('error', error => fail(error))
    session.on('error', error => fail(error))
  })
}

/** The APNs authority for the configured environment; a custom `host` (e.g. a local simulated APNs
 *  with a port) is used verbatim for testing. */
function apnsHost(config: ApnsConfig): string {
  return config.host ?? (config.environment === 'development' ? 'api.sandbox.push.apple.com' : 'api.push.apple.com')
}

/** Create the APNs sender. The caller passes the `aps` for this push (a display `update`, or the
 *  delayed terminal `end` the scheduler emits after a terminal display is accepted); the default is
 *  the dispatcher in `liveActivityAps`. A transport error is a retryable failure. */
export function createApnsSender(config: ApnsConfig, connect: typeof connectHttp2 = connectHttp2): ApnsSender {
  const host = apnsHost(config)
  return async (binding, state, aps = liveActivityAps(state)) => {
    const body = JSON.stringify({ aps })
    const headers = {
      authorization: `bearer ${apnsToken(config)}`,
      'apns-push-type': 'liveactivity',
      'apns-topic': `${config.bundleId}.push-type.liveactivity`,
      'apns-expiration': '0',
      'apns-priority': '10',
    }
    let outcome: { status: number; body: string }
    try { outcome = await postApnsPush(host, binding.pushToken, headers, body, connect, config.rejectUnauthorized ?? true, config.requestTimeoutMs ?? APNS_REQUEST_TIMEOUT_MS) }
    catch (error) {
      return { outcome: 'retryable', reason: error instanceof Error ? error.message : 'transport-error' }
    }
    return classifyApnsResponse(outcome.status, outcome.body)
  }
}

/** A visible alert (banner, lock-screen notification). It targets the App's own APNs device token,
 * not an ActivityKit token, so the system shows it while the App is suspended or force-quit. */
export interface ApnsAlert {
  title: string
  body: string
  /** Routing keys for the App, sent as top-level custom keys of the payload. */
  data?: Record<string, string>
}
export type ApnsAlertSender = (deviceToken: string, alert: ApnsAlert) => Promise<ApnsResult>

/** How long APNs keeps an alert for a phone that is offline. */
export const APNS_ALERT_TTL_SECONDS = 3600

const ALERT_TEXT: Record<string, string> = {
  waiting_approval: '任务等待你的确认',
  waiting_input: '任务需要你回答一个问题',
  done: '任务已完成',
  failed: '任务失败',
}

export function apnsAlertFor(runRef: string, state: LiveActivityRecord): ApnsAlert {
  return {
    title: 'Xagent',
    body: ALERT_TEXT[state.state] ?? `任务状态：${state.state}`,
    data: { hostDeviceId: state.hostDeviceId, runRef, state: state.state, revision: String(state.revision), source: state.source ?? 'dsh' },
  }
}

export function alertAps(alert: ApnsAlert): Record<string, unknown> {
  return { aps: { alert: { title: alert.title, body: alert.body }, sound: 'default' }, ...(alert.data ?? {}) }
}

/** Create the alert sender. Same credentials and response classification as the Live Activity
 *  sender; the push type and topic differ (an alert's topic is the bare bundle id). */
export function createApnsAlertSender(config: ApnsConfig, connect: typeof connectHttp2 = connectHttp2, nowSeconds: () => number = () => Math.floor(Date.now() / 1000)): ApnsAlertSender {
  const host = apnsHost(config)
  return async (deviceToken, alert) => {
    const headers = {
      authorization: `bearer ${apnsToken(config)}`,
      'apns-push-type': 'alert',
      'apns-topic': config.bundleId,
      'apns-expiration': String(nowSeconds() + APNS_ALERT_TTL_SECONDS),
      'apns-priority': '10',
    }
    let outcome: { status: number; body: string }
    try { outcome = await postApnsPush(host, deviceToken, headers, JSON.stringify(alertAps(alert)), connect, config.rejectUnauthorized ?? true, config.requestTimeoutMs ?? APNS_REQUEST_TIMEOUT_MS) }
    catch (error) {
      return { outcome: 'retryable', reason: error instanceof Error ? error.message : 'transport-error' }
    }
    return classifyApnsResponse(outcome.status, outcome.body)
  }
}
