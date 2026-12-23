import { resolve } from 'node:path'
import {
  createRemoteServer,
  parseHelloTimeout,
  parseHeartbeatInterval,
  parseHeartbeatDisconnect,
  parseForceTerminateGrace,
  parseMaxFramesPerSec,
} from './server.js'
import { parseLogLevel } from './logger.js'
import { parseIceConfig } from './ice.js'
import { parseWechatConfig } from './wechat-auth.js'

const port = Number(process.env.DSH_SERVER_PORT ?? '8080')
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid DSH_SERVER_PORT.')

const heartbeatIntervalMs = parseHeartbeatInterval(process.env.DSH_SERVER_HEARTBEAT_INTERVAL_MS)
const heartbeatDisconnectMs = parseHeartbeatDisconnect(process.env.DSH_SERVER_HEARTBEAT_DISCONNECT_MS, heartbeatIntervalMs)
const helloTimeoutMs = parseHelloTimeout(process.env.DSH_SERVER_HELLO_TIMEOUT_MS)
const forceTerminateGraceMs = parseForceTerminateGrace(process.env.DSH_SERVER_FORCE_TERMINATE_GRACE_MS)
const maxFramesPerSec = parseMaxFramesPerSec(process.env.DSH_SERVER_MAX_FRAMES_PER_SEC)
const logLevel = parseLogLevel(process.env.DSH_SERVER_LOG_LEVEL)

const authMode = process.env.DSH_SERVER_AUTH_MODE ?? 'local'
if (authMode !== 'local' && authMode !== 'xcodex') throw new Error('Invalid DSH_SERVER_AUTH_MODE')

// APNs Live Activity delivery is opt-in. All five required fields must be present or no sender
// is wired (the Server still stores state, permissions and bindings, and fans out nothing). The
// private key is the APNs .p8 (PKCS#8 DER); it never reaches a log. A custom host (e.g. a local
// simulated APNs with a port) and rejectUnauthorized=false support a test deployment without a
// real Apple key or an iPhone.
const apnsEnvironment = process.env.DSH_APNS_ENVIRONMENT
const apnsRequired = Boolean(process.env.DSH_APNS_TEAM_ID && process.env.DSH_APNS_KEY_ID
  && process.env.DSH_APNS_BUNDLE_ID && process.env.DSH_APNS_PRIVATE_KEY)
if (apnsEnvironment !== undefined && apnsEnvironment !== 'development' && apnsEnvironment !== 'production') {
  console.warn('[apns] Invalid DSH_APNS_ENVIRONMENT (expected development or production); Live Activity delivery disabled.')
}
const apns = apnsRequired && (apnsEnvironment === 'development' || apnsEnvironment === 'production') ? {
  teamId: process.env.DSH_APNS_TEAM_ID!,
  keyId: process.env.DSH_APNS_KEY_ID!,
  ...(process.env.DSH_APNS_SUBJECT === undefined ? {} : { subject: process.env.DSH_APNS_SUBJECT }),
  bundleId: process.env.DSH_APNS_BUNDLE_ID!,
  environment: apnsEnvironment as 'development' | 'production',
  privateKeyPem: process.env.DSH_APNS_PRIVATE_KEY!,
  ...(process.env.DSH_APNS_HOST === undefined ? {} : { host: process.env.DSH_APNS_HOST }),
  ...(process.env.DSH_APNS_REJECT_UNAUTHORIZED === undefined ? {} : { rejectUnauthorized: process.env.DSH_APNS_REJECT_UNAUTHORIZED === 'false' }),
} : undefined

// Android FCM Data-only delivery is opt-in. All three required fields must be present or no
// sender is wired (the Server still stores state, permissions and FCM device tokens, and fans
// out nothing). The private key is the Service Account PKCS#8 PEM; it never reaches a log.
// A custom tokenUrl / endpointOrigin supports a test deployment without real Google credentials.
const fcmRequired = Boolean(process.env.DSH_FCM_PROJECT_ID && process.env.DSH_FCM_CLIENT_EMAIL && process.env.DSH_FCM_PRIVATE_KEY)
const fcm = fcmRequired ? {
  projectId: process.env.DSH_FCM_PROJECT_ID!,
  clientEmail: process.env.DSH_FCM_CLIENT_EMAIL!,
  privateKeyPem: process.env.DSH_FCM_PRIVATE_KEY!,
  ...(process.env.DSH_FCM_TOKEN_URL === undefined ? {} : { tokenUrl: process.env.DSH_FCM_TOKEN_URL }),
  ...(process.env.DSH_FCM_ENDPOINT_ORIGIN === undefined ? {} : { endpointOrigin: process.env.DSH_FCM_ENDPOINT_ORIGIN }),
  ...(process.env.DSH_FCM_REQUEST_TIMEOUT_MS === undefined ? {} : { requestTimeoutMs: Number(process.env.DSH_FCM_REQUEST_TIMEOUT_MS) }),
} : undefined
const app = createRemoteServer({
  authMode,
  appleLoginEnabled: process.env.DSH_SERVER_APPLE_LOGIN_ENABLED === 'true',
  deviceLoginRedirectUris: (process.env.DSH_DEVICE_LOGIN_REDIRECT_URIS ?? '').split(',').map(value => value.trim()).filter(Boolean),
  xcodexCredentialKey: process.env.DSH_XCODEX_CREDENTIAL_KEY,
  xcodexOrigin: process.env.DSH_XCODEX_ORIGIN,
  xcodexSupabaseOrigin: process.env.DSH_XCODEX_SUPABASE_ORIGIN,
  allowLegacyLogin: process.env.DSH_SERVER_ALLOW_LEGACY_LOGIN === 'true',
  account: process.env.DSH_SERVER_ACCOUNT ?? '',
  password: process.env.DSH_SERVER_PASSWORD ?? '',
  publicUrl: process.env.DSH_SERVER_PUBLIC_URL ?? `http://localhost:${port}`,
  dataFile: resolve(process.env.DSH_SERVER_DATA_FILE ?? 'data/state.json'),
  ...(process.env.DSH_IOS_LATEST_FILE ? { iosLatestFile: resolve(process.env.DSH_IOS_LATEST_FILE) } : {}),
  ...(process.env.DSH_ANDROID_LATEST_FILE ? { androidLatestFile: resolve(process.env.DSH_ANDROID_LATEST_FILE) } : {}),
  ...(process.env.DSH_ANDROID_APK_FILE ? { androidApkFile: resolve(process.env.DSH_ANDROID_APK_FILE) } : {}),
  ...(process.env.DSH_ANDROID_DOWNLOAD_URL ? { androidDownloadUrl: process.env.DSH_ANDROID_DOWNLOAD_URL } : {}),
  trustedProxyIps: (process.env.DSH_SERVER_TRUSTED_PROXY_IPS ?? '').split(',').map(value => value.trim()).filter(Boolean),
  helloTimeoutMs,
  heartbeatIntervalMs,
  heartbeatDisconnectMs,
  forceTerminateGraceMs,
  maxFramesPerSec,
  logLevel,
  ice: parseIceConfig(process.env),
  ...(parseWechatConfig(process.env) === undefined ? {} : { wechat: parseWechatConfig(process.env) }),
  ...(apns === undefined ? {} : { liveActivityApns: apns }),
  ...(fcm === undefined ? {} : { liveActivityFcm: fcm }),
})
app.server.listen(port, process.env.DSH_SERVER_HOST ?? '127.0.0.1', () => console.info(`Remote Server listening on port ${port}`))
app.server.on('error', () => { console.error('Remote Server could not listen. Check address and port.'); process.exitCode = 1; app.gateway.close() })
let stopping = false
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {
  if (stopping) return
  stopping = true
  void app.close().then(() => { process.exitCode = 0 }, () => { process.exitCode = 1 })
})
