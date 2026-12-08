/**
 * Android FCM Data-only push delivery (protocol section 5). The Server signs an RS256 Google
 * Service Account JWT and POSTs a Data-only message over HTTPS to the FCM HTTP v1 endpoint.
 * No `notification` field is set, so the Android app's FcmPushService.kt renders the live card
 * and the system does not show a default notification. The response is classified: 200 is
 * acceptance; 404 UNREGISTERED means the token is dead (only that device is revoked); 429/5xx
 * are retryable (back off and retry); other 4xx are permanent credential/config errors.
 */
import { createSign } from 'node:crypto'
import type { LiveActivityRecord } from './store.js'

export interface FcmConfig {
  projectId: string
  clientEmail: string
  privateKeyPem: string
  tokenUrl?: string
  endpointOrigin?: string
  requestTimeoutMs?: number
}

/** The phone's notification preferences for the FCM channel. `live` is the master switch; the
 *  four state toggles let a phone keep a silent card but still alert on, e.g., an approval. */
export interface AndroidFcmPrefs {
  enabled: boolean
  live: boolean
  approval: boolean
  question: boolean
  done: boolean
  failed: boolean
}

export type FcmResult =
  | { outcome: 'accepted' }
  | { outcome: 'unregistered'; reason?: string }
  | { outcome: 'retryable'; reason?: string }
  | { outcome: 'permanent'; reason?: string }

export type FcmSender = (fcmToken: string, data: Record<string, string>) => Promise<FcmResult> | FcmResult

const DEFAULT_TOKEN_URL = 'https://oauth2.googleapis.com/token'
const DEFAULT_ENDPOINT = 'https://fcm.googleapis.com'
const FCM_REQUEST_TIMEOUT_MS = 10_000

/** The states that warrant a single alert per device. `running` is a silent content refresh. */
export const ANDROID_ALERT_STATES = new Set(['waiting_approval', 'waiting_input', 'done', 'failed'])

/** Pure single-transition alert rule (design section 3.3 / Step 3 test #2). True only when:
 *  - the current state is an alert target (running is silent);
 *  - the device's last-SEEN state differs from the current one — i.e. this is the first entry
 *    into the state. A new revision of the same state does not re-alert; re-entering a state
 *    after a different one (running → waiting_approval) does, because last-SEEN changed.
 *  - the phone's prefs enable the channel and the matching state toggle.
 *
 *  `lastSeenState` is the device's last processed state, updated on EVERY delivery (including
 *  running), which is what makes the "resume then re-alert" case work. */
export function androidShouldAlert(state: LiveActivityRecord, lastSeenState?: string, prefs?: AndroidFcmPrefs): boolean {
  if (!ANDROID_ALERT_STATES.has(state.state)) return false
  if (lastSeenState === state.state) return false
  if (prefs !== undefined) {
    if (!prefs.enabled) return false
    const key = state.state === 'waiting_approval' ? 'approval' : state.state === 'waiting_input' ? 'question' : state.state === 'done' ? 'done' : 'failed'
    if (!prefs[key]) return false
  }
  return true
}

function base64url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url')
}

/** The OAuth2 scope the Service Account JWT must request, else Google rejects the exchange
 *  with 400 invalid_scope. FCM messages are the only resource the sender touches. */
export const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging'

/** An OAuth2 token-exchange HTTP failure, carrying the status so the caller can
 *  tell a permanent credential error (4xx) from a transient one (429/5xx). */
export class FcmTokenExchangeError extends Error {
  constructor(readonly status: number) {
    super(`FCM token exchange failed: HTTP ${status}`)
    this.name = 'FcmTokenExchangeError'
  }
}

/** Build the RS256 Google Service Account JWT. The header carries alg/typ; the payload carries
 *  iss (clientEmail), aud (tokenUrl), iat, exp, and the required scope. The signature is
 *  PKCS#1 v1.5 RSA / SHA-256. */
export function fcmToken(config: FcmConfig, nowSeconds = Math.floor(Date.now() / 1000)): string {
  const tokenUrl = config.tokenUrl ?? DEFAULT_TOKEN_URL
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const payload = base64url(JSON.stringify({
    iss: config.clientEmail,
    aud: tokenUrl,
    iat: nowSeconds,
    exp: nowSeconds + 3600,
    scope: FCM_SCOPE,
  }))
  const signature = base64url(createSign('RSA-SHA256').update(`${header}.${payload}`).sign(config.privateKeyPem))
  return `${header}.${payload}.${signature}`
}

/** Exchange the RS256 JWT for a short-lived OAuth2 Bearer token. In-memory cache; refreshed 5 min
 *  before expiry. The access_token is never logged. */
export class FcmTokenCache {
  private token: string | undefined
  private expiresAt: number | undefined
  async getToken(config: FcmConfig, fetchImpl: typeof fetch = fetch): Promise<string> {
    if (this.token !== undefined && this.expiresAt !== undefined && Date.now() < this.expiresAt - 300_000) {
      return this.token
    }
    const jwt = fcmToken(config)
    const response = await fetchImpl(config.tokenUrl ?? DEFAULT_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${encodeURIComponent(jwt)}`,
    })
    if (!response.ok) throw new FcmTokenExchangeError(response.status)
    const body = (await response.json()) as { access_token: string; expires_in: number }
    this.token = body.access_token
    this.expiresAt = Date.now() + body.expires_in * 1000
    return this.token
  }
}

/** Classify an FCM response. 200 is acceptance; 404 means UNREGISTERED (dead token);
 *  400 with an INVALID_ARGUMENT reason of bad registration token is also UNREGISTERED;
 *  429/5xx are retryable; other 4xx are permanent credential errors. */
export function classifyFcmResponse(status: number, body?: unknown): FcmResult {
  const reason = (body as { error?: { message?: string; errors?: Array<{ reason?: string }> } })?.error
  const errorReason = reason?.errors?.find(e => e.reason === 'UNREGISTERED')?.reason
  if (status === 200) return { outcome: 'accepted' }
  if (status === 404 || errorReason === 'UNREGISTERED') return { outcome: 'unregistered', ...(errorReason ? { reason: errorReason } : {}) }
  if (status === 429 || status >= 500) return { outcome: 'retryable' }
  return { outcome: 'permanent', reason: reason?.message ?? `HTTP ${status}` }
}

/** Build the FCM Data-only message body. No `notification` field is set, so the Android app's
 *  FcmPushService.kt renders the live card. `collapse_key` merges out-of-order retries. */
export function buildFcmDataMessage(
  fcmToken: string,
  data: Record<string, string>,
  collapseKey: string,
  priority: 'high' | 'normal' = 'high',
): Record<string, unknown> {
  return {
    message: {
      token: fcmToken,
      android: {
        priority,
        ttl: '3600s',
        collapse_key: collapseKey,
      },
      data,
    },
  }
}

/** The terminal-state expiry window: a done/failed/stopped/ended state is valid for 1 hour
 *  (aligned with the iOS client's ENDING_TIMEOUT_MS). Non-terminal states expire after 10 min. */
export function fcmExpiresAt(state: LiveActivityRecord): number {
  const TERMINAL = new Set(['done', 'failed', 'stopped', 'ended'])
  return TERMINAL.has(state.state)
    ? state.occurredAt + 3_600_000
    : state.occurredAt + 600_000
}

/** Create the FCM sender. The caller passes the fcmToken and the data payload; the sender
 *  resolves the OAuth2 Bearer token from the cache, builds the Data-only message, and POSTs
 *  it to the FCM HTTP v1 endpoint. */
export function createFcmSender(
  config: FcmConfig,
  tokenCache: FcmTokenCache = new FcmTokenCache(),
  fetchImpl: typeof fetch = fetch,
): FcmSender {
  const endpoint = `${config.endpointOrigin ?? DEFAULT_ENDPOINT}/v1/projects/${config.projectId}/messages:send`
  return async (fcmToken, data) => {
    let bearer: string
    try { bearer = await tokenCache.getToken(config, fetchImpl) }
    catch (err) {
      // A 4xx token-exchange (bad key, missing scope, revoked service account)
      // is a permanent credential error — retrying forever masks it. 429/5xx
      // are transient; a network failure is retryable too.
      if (err instanceof FcmTokenExchangeError) {
        if (err.status === 429 || err.status >= 500) return { outcome: 'retryable', reason: `token-exchange-${err.status}` }
        return { outcome: 'permanent', reason: `token-exchange-${err.status}` }
      }
      return { outcome: 'retryable', reason: 'token-exchange-error' }
    }
    const body = buildFcmDataMessage(fcmToken, data, `live_${data.runRef}`, data.alert === '1' ? 'high' : 'normal')
    let response: Response
    try {
      response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', authorization: `Bearer ${bearer}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(config.requestTimeoutMs ?? FCM_REQUEST_TIMEOUT_MS),
      })
    } catch {
      return { outcome: 'retryable', reason: 'transport-error' }
    }
    let parsed: unknown
    try { parsed = await response.json() } catch { parsed = undefined }
    return classifyFcmResponse(response.status, parsed)
  }
}
