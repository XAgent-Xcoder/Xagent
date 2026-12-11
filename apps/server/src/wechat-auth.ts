import { z } from 'zod'
import { ApiError, hash } from './store.js'
import type { UpstreamLogger } from './xcodex-auth.js'

export interface WechatAuthConfig {
  appId: string
  appSecret: string
  /** Optional explicit callback URL registered in WeChat Open Platform. Defaults to `<publicUrl>/api/v1/auth/wechat/callback`. */
  redirectUri?: string
  /** Override WeChat QR authorize origin. Defaults to `https://open.weixin.qq.com`. */
  openOrigin?: string
  /** Override WeChat OAuth API origin. Defaults to `https://api.weixin.qq.com`. */
  apiOrigin?: string
}

export interface WechatIdentity {
  /** Stable local user ID (`wechat:<sha256(unionid|openid)>`). */
  id: string
  openid: string
  unionid?: string
  /** Human-readable account label shown in UI/profile. */
  account: string
  nickname?: string
}

export interface WechatProvider {
  readonly redirectUri?: string
  authorizeUrl(state: string, redirectUri: string): string
  exchangeCode(code: string): Promise<WechatIdentity>
}

const DEFAULT_OPEN_ORIGIN = 'https://open.weixin.qq.com'
const DEFAULT_API_ORIGIN = 'https://api.weixin.qq.com'
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/gu

const tokenResponseSchema = z.object({
  access_token: z.string().min(1).max(4096),
  openid: z.string().min(1).max(256),
  unionid: z.string().min(1).max(256).optional(),
})

const userInfoSchema = z.object({
  nickname: z.string().max(256).optional(),
  unionid: z.string().min(1).max(256).optional(),
})

function httpsOrigin(value: string, label: string): string {
  const u = new URL(value)
  if (u.protocol !== 'https:' || u.username || u.password || u.pathname !== '/' || u.search || u.hash) {
    throw new Error(`${label} must be an HTTPS origin.`)
  }
  return u.origin
}

function sanitizeDisplay(value: string | undefined, openid: string): { account: string; nickname?: string } {
  const cleaned = value?.replace(CONTROL_CHARS, '').trim().slice(0, 64)
  if (cleaned) return { account: cleaned, nickname: cleaned }
  const suffix = openid.replace(/[^a-zA-Z0-9]/g, '').slice(-6) || hash(openid).slice(0, 6)
  return { account: `微信用户_${suffix}` }
}

/**
 * WeChat Open Platform Web Application OAuth2 (`snsapi_login`, qrconnect).
 * Independent WeChat user identity (`wechat:<sha256>`), never sends `appSecret` to clients or logs.
 */
export class WechatOpenProvider implements WechatProvider {
  readonly appId: string
  private readonly appSecret: string
  readonly redirectUri?: string
  readonly openOrigin: string
  readonly apiOrigin: string

  constructor(
    config: WechatAuthConfig,
    private readonly request: typeof fetch = fetch,
    private readonly log?: UpstreamLogger,
  ) {
    const appId = config.appId.trim()
    const appSecret = config.appSecret.trim()
    if (!appId || !appSecret) throw new Error('WeChat Open Platform appId and appSecret are required.')
    if (config.redirectUri !== undefined) {
      const parsed = new URL(config.redirectUri)
      if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.hash) {
        throw new Error('DSH_SERVER_WECHAT_REDIRECT_URI must be a valid HTTP(S) URL.')
      }
      this.redirectUri = parsed.href
    }
    this.appId = appId
    this.appSecret = appSecret
    this.openOrigin = httpsOrigin(config.openOrigin ?? DEFAULT_OPEN_ORIGIN, 'DSH_SERVER_WECHAT_OPEN_ORIGIN')
    this.apiOrigin = httpsOrigin(config.apiOrigin ?? DEFAULT_API_ORIGIN, 'DSH_SERVER_WECHAT_API_ORIGIN')
  }

  authorizeUrl(state: string, redirectUri: string): string {
    const target = this.redirectUri ?? redirectUri
    const params = new URLSearchParams({
      appid: this.appId,
      redirect_uri: target,
      response_type: 'code',
      scope: 'snsapi_login',
      state,
    })
    return `${this.openOrigin}/connect/qrconnect?${params.toString()}#wechat_redirect`
  }

  private async fetchJson(url: string, stage: string): Promise<Record<string, unknown>> {
    let response: Response
    try {
      response = await this.request(url, {
        method: 'GET',
        redirect: 'error',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(5000),
      })
    } catch (error) {
      this.log?.warn('wechat_upstream_unreachable', { stage, message: error instanceof Error ? error.message : 'fetch failed' })
      throw new ApiError('AUTH_SERVICE_UNAVAILABLE', 503)
    }
    try {
      const text = await response.text()
      if (text.length > 262144) throw new Error('response too large')
      const parsed = JSON.parse(text) as unknown
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('unexpected response shape')
      if (response.status !== 200) {
        this.log?.warn('wechat_upstream_http_error', { stage, httpStatus: response.status })
        throw new ApiError('AUTH_SERVICE_UNAVAILABLE', 503)
      }
      return parsed as Record<string, unknown>
    } catch (error) {
      if (error instanceof ApiError) throw error
      this.log?.warn('wechat_upstream_invalid_response', { stage, httpStatus: response.status })
      throw new ApiError('AUTH_SERVICE_UNAVAILABLE', 503)
    }
  }

  async exchangeCode(code: string): Promise<WechatIdentity> {
    const tokenParams = new URLSearchParams({
      appid: this.appId,
      secret: this.appSecret,
      code,
      grant_type: 'authorization_code',
    })
    const rawToken = await this.fetchJson(`${this.apiOrigin}/sns/oauth2/access_token?${tokenParams.toString()}`, 'access_token')
    const errcode = typeof rawToken.errcode === 'number' ? rawToken.errcode : 0
    if (errcode !== 0) {
      this.log?.warn('wechat_oauth_rejected', { stage: 'access_token', errcode })
      // 40029 = invalid code, 40163 = code already used
      if (errcode === 40029 || errcode === 40163) throw new ApiError('AUTH_FLOW_EXPIRED', 401)
      throw new ApiError('AUTH_SERVICE_UNAVAILABLE', 503)
    }
    const token = tokenResponseSchema.safeParse(rawToken)
    if (!token.success) {
      this.log?.warn('wechat_oauth_malformed_token', {})
      throw new ApiError('AUTH_SERVICE_UNAVAILABLE', 503)
    }

    let unionid = token.data.unionid
    let rawNickname: string | undefined
    try {
      const infoParams = new URLSearchParams({
        access_token: token.data.access_token,
        openid: token.data.openid,
        lang: 'zh_CN',
      })
      const rawInfo = await this.fetchJson(`${this.apiOrigin}/sns/userinfo?${infoParams.toString()}`, 'userinfo')
      const infoErrcode = typeof rawInfo.errcode === 'number' ? rawInfo.errcode : 0
      if (infoErrcode === 0) {
        const info = userInfoSchema.safeParse(rawInfo)
        if (info.success) {
          rawNickname = info.data.nickname
          unionid ??= info.data.unionid
        }
      }
    } catch {
      // Best-effort profile enrichment: a transient userinfo failure never blocks sign-in.
    }

    const subject = unionid ? `unionid:${unionid}` : `openid:${token.data.openid}`
    const { account, nickname } = sanitizeDisplay(rawNickname, token.data.openid)
    return {
      id: `wechat:${hash(subject)}`,
      openid: token.data.openid,
      ...(unionid ? { unionid } : {}),
      account,
      ...(nickname ? { nickname } : {}),
    }
  }
}

export function parseWechatConfig(env: NodeJS.ProcessEnv): WechatAuthConfig | undefined {
  const appId = env.DSH_SERVER_WECHAT_APP_ID?.trim()
  const appSecret = env.DSH_SERVER_WECHAT_APP_SECRET?.trim()
  if (!appId && !appSecret) return undefined
  if (!appId || !appSecret) {
    console.warn('[wechat] Both DSH_SERVER_WECHAT_APP_ID and DSH_SERVER_WECHAT_APP_SECRET must be set; WeChat login disabled.')
    return undefined
  }
  return {
    appId,
    appSecret,
    ...(env.DSH_SERVER_WECHAT_REDIRECT_URI?.trim() ? { redirectUri: env.DSH_SERVER_WECHAT_REDIRECT_URI.trim() } : {}),
    ...(env.DSH_SERVER_WECHAT_OPEN_ORIGIN?.trim() ? { openOrigin: env.DSH_SERVER_WECHAT_OPEN_ORIGIN.trim() } : {}),
    ...(env.DSH_SERVER_WECHAT_API_ORIGIN?.trim() ? { apiOrigin: env.DSH_SERVER_WECHAT_API_ORIGIN.trim() } : {}),
  }
}
