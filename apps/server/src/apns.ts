/**
 * APNs Live Activity delivery (protocol section 4). The Server signs an ES256 APNs token from
 * the configured team/key/private-key, then POSTs a `liveactivity` push whose mutable
 * content-state is exactly the three keys state/revision/occurredAt — runRef is NOT in the body
 * (it lives in the immutable ActivityAttributes on the iOS side). A 200 acceptance advances the
 * binding's delivered revision; a 4xx/5xx is a retryable failure and leaves the pending revision
 * intact so a later retry can proceed.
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
const TERMINAL_STATES = new Set(['done', 'failed', 'stopped', 'ended'])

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

/** The full `aps` object for one delivery: three-key content-state, plus the stale-date that
 *  Apple requires on a terminal `end`. */
export function liveActivityAps(state: LiveActivityRecord): Record<string, unknown> {
  const terminal = TERMINAL_STATES.has(state.state)
  return buildLiveActivityAps(contentState(state), terminal ? 'end' : 'update', terminal ? Math.floor(state.occurredAt / 1000) : undefined)
}

export type ApnsSender = (binding: LiveActivityBinding, state: LiveActivityRecord) => Promise<boolean>

/** Create the APNs sender. Returns true only on a 200 acceptance (the binding's delivered
 *  revision may advance); any other outcome is a retryable failure (false). */
export function createApnsSender(config: ApnsConfig, fetchImplementation: typeof fetch = fetch): ApnsSender {
  const host = config.host ?? (config.environment === 'development' ? 'api.sandbox.push.apple.com' : 'api.push.apple.com')
  return async (binding, state) => {
    const body = JSON.stringify({ aps: liveActivityAps(state) })
    const response = await fetchImplementation(`https://${host}/3/device/${binding.pushToken}`, {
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
    return response.status === 200
  }
}
