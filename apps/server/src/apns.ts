/**
 * APNs Live Activity delivery (protocol section 4). The Server signs an ES256 APNs token from
 * the configured team/key/private-key, then POSTs a `liveactivity` push whose mutable
 * content-state is exactly the three keys state/revision/occurredAt — runRef is NOT in the body
 * (it lives in the immutable ActivityAttributes on the iOS side). The response is classified:
 * 200 is an acceptance (the binding's delivered revision may advance); 410 Unregistered means the
 * push token is dead and only that binding is revoked; 429/5xx are retryable (back off and retry);
 * other 4xx are permanent credential/config errors that must not be retried but are logged with
 * the APNs reason so an operator can locate a bad key/topic. No token or key ever reaches a log.
 */
import { createSign } from 'node:crypto'
import { buildLiveActivityAps, type LiveActivityContentState } from '@dsh-remote/protocol'
import type { LiveActivityBinding, LiveActivityRecord } from './store.js'

export interface ApnsConfig {
  teamId: string
  keyId: string
  subject: string
  bundleId: string
  environment: 'development' | 'production'
  /** Private-key DER (PKCS#8). */
  privateKeyPem: string
  /** Override for tests / self-hosted APNs; defaults to the Apple endpoints. */
  host?: 'api.push.apple.com' | 'api.sandbox.push.apple.com'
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

/** Build the ES256 APNs token. The payload carries only iss/iat/aud — no secret material. The
 *  signature is ECDSA P-256 / SHA-256, DER-encoded by Node and re-encoded to the raw R||S bytes
 *  a JWT ES256 signature requires. */
export function apnsToken(config: ApnsConfig, nowSeconds = Math.floor(Date.now() / 1000)): string {
  const header = base64url(JSON.stringify({ alg: 'ES256', typ: 'JWT' }))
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

/** Classify an APNs response by status. 200 is acceptance; 410 means the push token is dead
 *  (only that binding is revoked); 429/5xx are transient (back off and retry); other 4xx are
 *  permanent credential/config errors (TopicDisallowed, ExpiredProviderToken, …) that must not be
 *  retried but are surfaced with the APNs reason so an operator can locate a bad key or topic.
 *  The reason is a machine category from the JSON error body and never contains the token or key. */
export async function classifyApnsResponse(response: Response): Promise<ApnsResult> {
  const reason = await readApnsReason(response)
  if (response.status === 200) return { outcome: 'accepted' }
  if (response.status === 410) return { outcome: 'unregistered', ...(reason === undefined ? {} : { reason }) }
  if (response.status === 429 || response.status >= 500) return { outcome: 'retryable', ...(reason === undefined ? {} : { reason }) }
  return { outcome: 'permanent', ...(reason === undefined ? {} : { reason }) }
}

async function readApnsReason(response: Response): Promise<string | undefined> {
  try {
    const data = JSON.parse(await response.text()) as { reason?: unknown }
    return typeof data.reason === 'string' ? data.reason : undefined
  } catch { return undefined }
}

/** Create the APNs sender. The caller passes the `aps` for this push (a display `update`, or the
 *  delayed terminal `end` the scheduler emits after a terminal display is accepted); the default is
 *  the dispatcher in `liveActivityAps`. A transport error is a retryable failure. */
export function createApnsSender(config: ApnsConfig, fetchImplementation: typeof fetch = fetch): ApnsSender {
  const host = config.host ?? (config.environment === 'development' ? 'api.sandbox.push.apple.com' : 'api.push.apple.com')
  return async (binding, state, aps = liveActivityAps(state)) => {
    const body = JSON.stringify({ aps })
    let response: Response
    try {
      response = await fetchImplementation(`https://${host}/3/device/${binding.pushToken}`, {
        method: 'POST',
        headers: {
          authorization: `bearer ${apnsToken(config)}`,
          'apns-push-type': 'liveactivity',
          'apns-topic': `${config.bundleId}.push-type.liveactivity`,
          'apns-expiration': '0',
          'apns-priority': '10',
          'content-type': 'application/json',
        },
        body,
      })
    } catch (error) {
      return { outcome: 'retryable', reason: error instanceof Error ? error.message : 'transport-error' }
    }
    return classifyApnsResponse(response)
  }
}
