import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { z } from 'zod'
import { ApiError, hash, type Store } from './store.js'

const grantSchema = z.object({
  issuer: z.string(), subject: z.string().min(1).max(320), email: z.string().email(),
  // Where the subject came from: 'supabase' = the Supabase account id returned by GoTrue,
  // 'email' = the portal-validated email itself. Grants minted before this field existed
  // (legacy /me identities) stay parseable so the server boots, but fail verification
  // retryable until the account logs in again.
  subjectSource: z.enum(['supabase', 'email']).optional(),
  provider: z.enum(['local', 'supabase']), token: z.string().min(1).max(16384),
  refreshToken: z.string().min(1).max(16384).optional(), expiresAt: z.number().finite(),
})
export type IdentityGrant = z.infer<typeof grantSchema>
export type SupabaseOAuthProvider = 'google' | 'apple'
export interface IdentityProvider {
  login(email: string, password: string): Promise<IdentityGrant>
  verify(grant: IdentityGrant, checkpoint?: (grant: IdentityGrant) => void): Promise<IdentityGrant>
  oauthUrl?(redirectTo: string, challenge: string, provider?: SupabaseOAuthProvider): Promise<string>
  oauthExchange?(code: string, verifier: string): Promise<IdentityGrant>
  sendOtp?(email: string): Promise<void>
  verifyOtp?(email: string, code: string): Promise<IdentityGrant>
  passwordLogin?(email: string, password: string): Promise<IdentityGrant>
}
const unavailable = () => new ApiError('AUTH_SERVICE_UNAVAILABLE', 503)
/** Server-side diagnostics sink; upstream detail goes to logs, never to clients. */
export interface UpstreamLogger {
  warn(event: string, meta?: Record<string, unknown>): void
}
function origin(value: string) {
  const u = new URL(value)
  if (u.protocol !== 'https:' || u.username || u.password || u.pathname !== '/' || u.search || u.hash) throw Error('Identity endpoints must be HTTPS origins')
  return u.origin
}
/** Fixed destinations only. Never forward passwords to a caller-supplied origin or redirect. */
export class XcodexProvider implements IdentityProvider {
  readonly issuer: string
  readonly supabase: string
  constructor(portalOrigin: string, supabaseOrigin: string, private readonly request: typeof fetch = fetch, private readonly log?: UpstreamLogger) {
    this.issuer = origin(portalOrigin); this.supabase = origin(supabaseOrigin)
  }
  private excerpt(data: Record<string, unknown> | undefined): string {
    const raw = data?.error ?? data?.error_code ?? data?.msg
    return typeof raw === 'string' ? raw.slice(0, 200) : ''
  }
  private async call(url: string, body?: unknown, headers: Record<string, string> = {}) {
    let response: Response
    try {
      response = await this.request(url, { method: body === undefined ? 'GET' : 'POST', redirect: 'error',
        headers: { 'Content-Type': 'application/json', ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(5000) })
    } catch (error) {
      this.log?.warn('identity_upstream_unreachable', { url, message: error instanceof Error ? error.message : 'fetch failed' })
      throw unavailable()
    }
    let text: string
    try {
      text = await response.text()
      if (text.length > 262144) throw Error('response too large')
      const data = JSON.parse(text) as Record<string, unknown>
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('unexpected response shape')
      return { status: response.status, data }
    } catch (error) {
      this.log?.warn('identity_upstream_invalid_response', { url, httpStatus: response.status,
        message: error instanceof Error ? error.message : 'parse failed' })
      throw unavailable()
    }
  }
  /** `verifying` marks a token-refresh failure; `code` marks an email-code exchange, whose bad
   * credential is a code rather than a password and must not be reported as a wrong password. */
  private failure(status: number, data: Record<string, unknown>, verifying = false, code = false): never {
    this.log?.warn('identity_upstream_rejected', { stage: verifying ? 'verify' : 'login', httpStatus: status, upstreamError: this.excerpt(data) })
    // Upstream will not send an email code for this request. That is not a transient outage. Codes
    // are requested with create_user: false, so this answer also covers an email that has no
    // account; it does not prove the channel is off, so the page offers the other login methods.
    if (status === 422 && data.error_code === 'otp_disabled') throw new ApiError('AUTH_CODE_UNAVAILABLE', 401)
    if (status === 429) throw new ApiError('RATE_LIMITED', 429)
    if (code && (status === 403 || status === 400) && ['otp_expired', 'invalid_credentials'].includes(String(data.error_code))) throw new ApiError('AUTH_CODE_INVALID', 401)
    if (['flow_state_expired', 'flow_state_not_found', 'bad_code_verifier'].includes(String(data.error_code)) && status >= 400 && status < 500) throw new ApiError('AUTH_FLOW_EXPIRED', 401)
    if (status >= 500 || status >= 300 && status < 400) throw unavailable()
    if (status === 409) throw new ApiError('ACCOUNT_IDENTITY_CONFLICT', 409)
    if ((status === 403 && data.error === '计费账户未启用') || data.error_code === 'user_banned') throw new ApiError('ACCOUNT_DISABLED', 403)
    if ((status === 403 && data.error === '请先完成邮箱验证') || data.error_code === 'email_not_confirmed') throw new ApiError('EMAIL_NOT_VERIFIED', 403)
    if (status === 403) throw new ApiError('AUTH_ACCESS_DENIED', 403)
    if (status === 400 || status === 401 || status === 422) throw new ApiError(verifying ? 'REAUTH_REQUIRED' : code ? 'AUTH_CODE_INVALID' : 'AUTH_INVALID', 401)
    throw unavailable()
  }
  private async settings() {
    const { status, data } = await this.call(this.issuer + '/api/portal/config')
    if (status !== 200) this.failure(status, data)
    const parsed = z.object({ local_auth: z.boolean(), supabase: z.object({ enabled: z.boolean(), url: z.string(), publishable_key: z.string() }) }).safeParse(data)
    if (!parsed.success) throw unavailable()
    const cfg = parsed.data
    if (cfg.supabase.enabled && (cfg.supabase.url.replace(/\/$/, '') !== this.supabase || !cfg.supabase.publishable_key)) throw unavailable()
    return cfg
  }
  /** GoTrue token responses carry the authenticated account directly; identity never depends on the portal. */
  private userFrom(data: Record<string, unknown>) {
    const parsed = z.object({ user: z.object({ id: z.string().uuid(), email: z.string().email() }) }).safeParse(data)
    return parsed.success ? parsed.data.user : undefined
  }
  private tokens(data: Record<string, unknown>) {
    const p = z.object({ access_token: z.string().min(1).max(16384), refresh_token: z.string().min(1).max(16384), expires_in: z.number().int().positive().max(86400) }).safeParse(data)
    if (!p.success) throw unavailable()
    return { token: p.data.access_token, refreshToken: p.data.refresh_token, expiresAt: Date.now() + p.data.expires_in * 1000 }
  }
  private async supabaseRequest(path: string, body: unknown, code = false) {
    const cfg = await this.settings()
    if (!cfg.supabase.enabled) throw unavailable()
    const r = await this.call(this.supabase + '/auth/v1/' + path, body, { apikey: cfg.supabase.publishable_key })
    if (r.status !== 200) this.failure(r.status, r.data, false, code)
    return r.data
  }
  private grantFromTokens(data: Record<string, unknown>): IdentityGrant {
    const tokens = this.tokens(data), user = this.userFrom(data)
    if (!user) {
      this.log?.warn('identity_gotrue_response_without_user', {})
      throw unavailable()
    }
    return { issuer: this.issuer, subject: user.id, email: user.email, provider: 'supabase', subjectSource: 'supabase', ...tokens }
  }
  async passwordLogin(email: string, password: string): Promise<IdentityGrant> {
    return this.grantFromTokens(await this.supabaseRequest('token?grant_type=password', { email, password }))
  }
  async oauthUrl(redirectTo: string, challenge: string, provider: SupabaseOAuthProvider = 'google'): Promise<string> {
    const cfg = await this.settings()
    if (!cfg.supabase.enabled) throw unavailable()
    if (provider === 'apple') {
      // Keep users on the device login page when the upstream provider isn't configured.
      const result = await this.call(this.supabase + '/auth/v1/settings', undefined, { apikey: cfg.supabase.publishable_key })
      const settings = z.object({ external: z.object({ apple: z.boolean() }) }).safeParse(result.data)
      if (result.status !== 200 || !settings.success) throw unavailable()
      if (!settings.data.external.apple) throw new ApiError('AUTH_APPLE_NOT_ENABLED', 503)
    }
    const url = new URL(this.supabase + '/auth/v1/authorize')
    url.search = new URLSearchParams({ provider, redirect_to: redirectTo, code_challenge: challenge, code_challenge_method: 's256' }).toString()
    return url.href
  }
  async oauthExchange(code: string, verifier: string): Promise<IdentityGrant> {
    return this.grantFromTokens(await this.supabaseRequest('token?grant_type=pkce', { auth_code: code, code_verifier: verifier }))
  }
  async sendOtp(email: string): Promise<void> {
    // Match the website's email-code login, without implicitly registering accounts.
    await this.supabaseRequest('otp', { email, create_user: false })
  }
  async verifyOtp(email: string, code: string): Promise<IdentityGrant> {
    return this.grantFromTokens(await this.supabaseRequest('verify', { email, token: code, type: 'email' }, true))
  }
  async login(email: string, password: string): Promise<IdentityGrant> {
    const cfg = await this.settings()
    if (cfg.local_auth) {
      const r = await this.call(this.issuer + '/api/portal/auth/login', { email, password })
      if (r.status === 200) {
        const token = r.data.token, confirmed = z.string().email().safeParse(r.data.email)
        if (typeof token !== 'string' || !/^local_[a-f0-9]{64}$/.test(token) || !confirmed.success) throw unavailable()
        // The portal just validated the credential; the confirmed email is the stable identity.
        return { issuer: this.issuer, subject: confirmed.data.toLowerCase(), email: confirmed.data, provider: 'local', subjectSource: 'email', token, expiresAt: Date.now() + 7 * 86400_000 }
      }
      // A route 404 or a different business error must never trigger another login provider.
      if (!(r.status === 404 && r.data.error === '该邮箱不是本地账户')) this.failure(r.status, r.data)
    }
    if (!cfg.supabase.enabled) throw new ApiError('AUTH_INVALID', 401)
    const r = await this.call(this.supabase + '/auth/v1/token?grant_type=password', { email, password }, { apikey: cfg.supabase.publishable_key })
    if (r.status !== 200) this.failure(r.status, r.data)
    return this.grantFromTokens(r.data)
  }
  async verify(value: IdentityGrant, checkpoint?: (grant: IdentityGrant) => void): Promise<IdentityGrant> {
    let grant = grantSchema.parse(value)
    if (grant.issuer !== this.issuer) throw new ApiError('ACCOUNT_IDENTITY_CONFLICT', 409)
    if (grant.provider === 'local' && grant.expiresAt <= Date.now()) throw new ApiError('REAUTH_REQUIRED', 401)
    let refreshedUser: { id: string; email: string } | undefined
    if (grant.provider === 'supabase' && grant.expiresAt <= Date.now() + 60000) {
      if (!grant.refreshToken) throw new ApiError('REAUTH_REQUIRED', 401)
      const cfg = await this.settings()
      if (!cfg.supabase.enabled) throw new ApiError('REAUTH_REQUIRED', 401)
      const r = await this.call(this.supabase + '/auth/v1/token?grant_type=refresh_token', { refresh_token: grant.refreshToken }, { apikey: cfg.supabase.publishable_key })
      if (r.status !== 200) this.failure(r.status, r.data, true)
      grant = { ...grant, ...this.tokens(r.data) }
      refreshedUser = this.userFrom(r.data)
      // Preserve a rotated refresh credential even if the subsequent identity confirmation is unavailable.
      // This checkpoint does not authorize the account or renew its validation lease.
      checkpoint?.(grant)
    }
    // Identity confirmation by subject source. A refresh token only refreshes its own account,
    // so for 'supabase' subjects a successful refresh already proves the credential binding.
    const source = grant.subjectSource
    if (source === 'supabase') {
      if (refreshedUser) {
        if (refreshedUser.id !== grant.subject) throw new ApiError('ACCOUNT_IDENTITY_CONFLICT', 409)
        grant = { ...grant, email: refreshedUser.email }
      }
    } else if (source === 'email') {
      // The local credential exchange confirmed the email; the 7-day lease bounds exposure.
    } else {
      // Grants minted before subject sources existed cannot re-derive their identity; keep
      // sessions and devices intact and let the next login merge them via adoptSameEmail.
      this.log?.warn('identity_legacy_grant_requires_relogin', {})
      throw unavailable()
    }
    return grant
  }
}

export const externalUserId = (g: IdentityGrant) => 'xcodex:' + hash(JSON.stringify([g.issuer, g.subject]))
const terminal = (e: ApiError) => ['ACCOUNT_DISABLED', 'EMAIL_NOT_VERIFIED', 'AUTH_ACCESS_DENIED', 'ACCOUNT_IDENTITY_CONFLICT', 'REAUTH_REQUIRED'].includes(e.code)
/** Upstream credentials are encrypted at rest; the key is supplied outside the data file. */
export class IdentitySessions {
  private readonly key: Buffer
  private cache = new Map<string, { until: number; error?: ApiError }>()
  private lastUsed = new Map<string, number>()
  private pending = new Map<string, Promise<void>>()
  private closed = false
  private timer: ReturnType<typeof setInterval>
  constructor(private readonly store: Store, private readonly provider: IdentityProvider, key: string) {
    if (!/^[a-f0-9]{64}$/i.test(key)) throw Error('DSH_XCODEX_CREDENTIAL_KEY must be 32 bytes encoded as hex')
    this.key = Buffer.from(key, 'hex')
    // Fail startup if the configured key cannot decrypt persisted grants; never silently erase identities.
    for (const [id, user] of store.users()) if (user.provider === 'xcodex') this.open(id)
    store.checkUser = id => this.requireCached(id)
    this.timer = setInterval(() => {
      for (const [id, u] of store.users()) if (u.provider === 'xcodex' && Date.now() - (this.lastUsed.get(id) ?? 0) < 90000 && this.pending.size < 8 && (this.cache.get(id)?.until ?? 0) - Date.now() < 30000) void this.ensure(id, true, false).catch(() => {})
    }, 10000)
    this.timer.unref()
  }
  close() { this.closed = true; clearInterval(this.timer) }
  private seal(id: string, grant: IdentityGrant) {
    const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', this.key, iv)
    cipher.setAAD(Buffer.from(id))
    const data = Buffer.concat([cipher.update(JSON.stringify(grant)), cipher.final()])
    return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64url')
  }
  private open(id: string): IdentityGrant {
    try {
      const data = Buffer.from(this.store.user(id).grant ?? '', 'base64url')
      const decipher = createDecipheriv('aes-256-gcm', this.key, data.subarray(0, 12))
      decipher.setAAD(Buffer.from(id)); decipher.setAuthTag(data.subarray(12, 28))
      const grant = grantSchema.parse(JSON.parse(Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString()))
      if (externalUserId(grant) !== id) throw Error('identity mismatch')
      return grant
    } catch { throw new ApiError('AUTH_SERVICE_UNAVAILABLE', 503) }
  }
  async login(email: string, password: string) {
    return this.accept(await this.provider.login(email, password))
  }
  accept(value: IdentityGrant, options: { adoptSameEmail?: boolean } = {}) {
    const grant = grantSchema.parse(value), id = externalUserId(grant)
    if (this.closed) throw unavailable()
    this.store.setUser(id, grant.email, this.seal(id, grant))
    if (options.adoptSameEmail !== false) this.adoptSameEmail(grant, id)
    this.cache.set(id, { until: Math.min(Date.now() + 60000, grant.expiresAt) })
    return id
  }
  /** A re-login can derive a different subject than a pre-existing grant (subject-source change);
   * the same person's devices follow the newest identity instead of stranding on a stale one. */
  private adoptSameEmail(grant: IdentityGrant, id: string) {
    const email = grant.email.toLowerCase()
    for (const [uid, u] of this.store.users()) {
      if (uid === id || u.provider !== 'xcodex') continue
      let old: IdentityGrant
      try { old = this.open(uid) } catch { continue }
      // A later Google or password login must not absorb a separate Apple UUID.
      if (old.subjectSource === 'supabase' && grant.subjectSource === 'supabase') continue
      if (old.email.toLowerCase() === email) this.store.migrateUser(uid, id)
    }
  }
  requireCached(id: string) {
    this.lastUsed.set(id, Date.now())
    if (this.store.user(id).provider !== 'xcodex') return
    const c = this.cache.get(id)
    if (c && c.until > Date.now()) { if (c.error) throw c.error; return }
    void this.ensure(id).catch(() => {})
    throw unavailable()
  }
  ensure(id: string, force = false, active = true): Promise<void> {
    if (active) this.lastUsed.set(id, Date.now())
    if (this.store.user(id).provider !== 'xcodex') return Promise.resolve()
    const c = this.cache.get(id)
    if (!force && c && c.until > Date.now()) return c.error ? Promise.reject(c.error) : Promise.resolve()
    const existing = this.pending.get(id)
    if (existing) return existing
    let original = this.store.user(id).grant
    const work = (async () => {
      try {
        const before = this.open(id), grant = await this.provider.verify(before, candidate => {
          if (this.closed || this.store.user(id).grant !== original) return
          if (externalUserId(candidate) !== id) throw new ApiError('ACCOUNT_IDENTITY_CONFLICT', 409)
          this.store.setUser(id, candidate.email, this.seal(id, candidate))
          original = this.store.user(id).grant
        })
        // A new login supersedes an in-flight verification; stale results cannot overwrite it.
        if (this.closed || this.store.user(id).grant !== original) return
        this.store.setUser(id, grant.email, this.seal(id, grant))
        this.cache.set(id, { until: Math.min(Date.now() + 60000, grant.expiresAt) })
      } catch (error) {
        if (this.closed || this.store.user(id).grant !== original) return
        const e = error instanceof ApiError ? error : unavailable()
        this.cache.set(id, { until: Date.now() + 10000, error: e })
        if (terminal(e)) this.store.invalidateUser(id)
        throw e
      }
    })().finally(() => this.pending.delete(id))
    this.pending.set(id, work)
    return work
  }
}
