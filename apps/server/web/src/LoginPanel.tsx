// Login methods adapted from xcodex's login page; Remote uses a same-origin BFF
// instead of Next.js/Supabase browser cookies. Upstream tokens stay on the server.
import { Alert, Button, Form, Input, Divider } from 'antd'
import { AppleFilled, ArrowLeftOutlined, ArrowRightOutlined, GoogleOutlined } from '@ant-design/icons'
import { useEffect, useRef, useState } from 'react'
import { api, authMessage, type Account } from './api'
import { ThemeToggle } from './ThemeToggle'
interface Methods {
  mode: 'local' | 'supabase'
  google: boolean
  apple?: boolean
  emailCode: boolean
}
export function LoginPanel({
  deviceLogin,
  onAuthSuccess,
  initialError,
}: {
  deviceLogin: boolean
  onAuthSuccess: (account: Account) => void
  initialError?: string
}) {
  const [methods, setMethods] = useState<Methods>()
  const [loading, setLoading] = useState(false)
  const [method, setMethod] = useState<'password' | 'code'>('code')
  const oauthStarted = useRef(false)
  const [sent, setSent] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [error, setError] = useState(initialError ?? '')
  const [form] = Form.useForm<{ email: string; password: string; code: string }>()
  useEffect(() => {
    let alive = true
    const reason = new URLSearchParams(window.location.search).get('auth_error')
    if (reason) {
      setError(authMessage(reason))
      const url = new URL(window.location.href)
      url.searchParams.delete('auth_error')
      window.history.replaceState({}, '', url.pathname + url.search + url.hash)
    }
    void api<Methods>('/auth/methods')
      .then((value) => {
        if (alive) {
          setMethods(value)
          if (!value.emailCode) setMethod('password')
        }
      })
      .catch((err) => {
        if (alive) setError(err.message)
      })
    return () => {
      alive = false
    }
  }, [])
  useEffect(() => {
    if (!cooldown) return
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])
  async function perform(action: () => Promise<void>) {
    setLoading(true)
    setError('')
    try {
      await action()
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败，请重试。')
    } finally {
      setLoading(false)
    }
  }
  async function sendCode() {
    try {
      await form.validateFields(['email'])
    } catch {
      return
    }
    await perform(async () => {
      await api('/auth/supabase/otp/send', { email: form.getFieldValue('email').trim() })
      setSent(true)
      setCooldown(60)
    })
  }
  async function submit(values: { email: string; password?: string; code?: string }) {
    if (!methods || loading) return
    if (method === 'code' && !sent) {
      if (!cooldown) await sendCode()
      return
    }
    await perform(async () => {
      const path =
        methods.mode === 'local'
          ? '/auth/login'
          : method === 'code'
            ? '/auth/supabase/otp/verify'
            : '/auth/supabase/password'
      const result = await api<Account>(path, {
        email: values.email.trim(),
        ...(method === 'code' ? { code: values.code?.trim() } : { password: values.password }),
      })
      form.resetFields(['password', 'code'])
      onAuthSuccess(result)
    })
  }
  async function oauth(provider: 'google' | 'apple') {
    await perform(async () => {
      const result = await api<{ url: string }>(`/auth/supabase/${provider}`, {
        deviceLogin: new URLSearchParams(window.location.hash.slice(1)).get('device_login') ?? undefined,
      })
      window.location.assign(result.url)
    })
  }
  useEffect(() => {
    if (!methods || oauthStarted.current || initialError) return
    const fragment = new URLSearchParams(window.location.hash.slice(1))
    const provider = fragment.get('login_provider')
    if ((provider !== 'google' && provider !== 'apple') || !methods[provider]) return
    oauthStarted.current = true
    fragment.delete('login_provider')
    window.history.replaceState(
      {},
      '',
      window.location.pathname + window.location.search + '#' + fragment.toString(),
    )
    void oauth(provider)
  }, [methods])

  const otp = method === 'code'
  const label = methods?.mode === 'local' ? '账号' : '邮箱地址'
  return (
    <div className="auth sky">
      <header className="bar wrap">
        <a href="/">
          <ArrowLeftOutlined /> 返回首页
        </a>
        <ThemeToggle />
      </header>
      <main className="auth-content">
        <img src="/icon.png" width="68" height="68" alt="Xagent" />
        <h1>{deviceLogin ? '登录并连接设备' : '登录 Xagent'}</h1>
        <p>
          {deviceLogin
            ? '登录并确认授权后，即可返回插件或 App。'
            : methods?.mode === 'supabase'
              ? '使用你的 Xcoder 账号继续'
              : '登录后查看你的设备。'}
        </p>
        {error && <Alert type="error" message={error} showIcon />}
        {!methods &&
          (error ? (
            <Button onClick={() => window.location.reload()}>重试</Button>
          ) : (
            <span role="status">正在获取登录方式…</span>
          ))}
        {methods?.google && (
          <Button block size="large" icon={<GoogleOutlined />} onClick={() => oauth('google')} disabled={loading}>
            使用 Google 继续
          </Button>
        )}
        {methods?.apple && (
          <Button
            className="apple-login"
            block
            size="large"
            icon={<AppleFilled aria-hidden />}
            onClick={() => oauth('apple')}
            disabled={loading}
          >
            通过 Apple 登录
          </Button>
        )}
        {(methods?.google || methods?.apple) && <Divider plain>或</Divider>}
        <Form form={form} layout="vertical" onFinish={submit} requiredMark={false} hidden={!methods}>
          <Form.Item
            name="email"
            rules={[
              { required: true, whitespace: true, message: '请输入邮箱或账号' },
              ...(methods?.mode === 'supabase' ? [{ type: 'email' as const, message: '请输入有效邮箱' }] : []),
              { max: 254, message: '最多 254 个字符' },
            ]}
          >
            <Input
              aria-label={label}
              placeholder={label}
              size="large"
              autoComplete="username"
              onChange={() => {
                setSent(false)
                form.resetFields(['code'])
              }}
              disabled={loading}
            />
          </Form.Item>

          {otp ? (
            sent && (
              <>
                <p>验证码已发送，请检查收件箱或垃圾邮件。</p>
                <Form.Item
                  name="code"
                  label="邮箱验证码"
                  rules={[
                    { required: true, message: '请输入验证码' },
                    { pattern: /^\d{6,8}$/, message: '请输入邮件中的 6–8 位数字验证码' },
                  ]}
                >
                  <Input
                    size="large"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={8}
                    disabled={loading}
                  />
                </Form.Item>
              </>
            )
          ) : (
            <Form.Item
              name="password"
              label="密码"
              rules={[
                { required: true, message: '请输入密码' },
                { max: 1024, message: '密码不能超过 1024 个字符' },
              ]}
            >
              <Input.Password size="large" autoComplete="current-password" disabled={loading} />
            </Form.Item>
          )}

          <Button
            block
            loading={loading}
            disabled={!methods || (otp && !sent && cooldown > 0)}
            type="primary"
            size="large"
            htmlType="submit"
          >
            {otp && !sent ? (
              cooldown ? (
                cooldown + ' 秒后可发送'
              ) : (
                <>
                  继续 <ArrowRightOutlined />
                </>
              )
            ) : (
              '登录'
            )}
          </Button>
          {otp && sent && (
            <Button type="link" disabled={loading || !!cooldown} onClick={sendCode}>
              {cooldown ? cooldown + ' 秒后可重新发送' : '重新发送验证码'}
            </Button>
          )}
          {methods?.emailCode && (
            <Button
              type="link"
              disabled={loading}
              onClick={() => {
                setMethod(otp ? 'password' : 'code')
                setError('')
                form.resetFields(['password', 'code'])
              }}
            >
              {otp ? '使用密码登录' : '使用邮箱验证码'}
            </Button>
          )}
        </Form>
        {methods?.mode === 'supabase' && (
          <small>
            注册账号或找回密码，请前往{' '}
            <a href="https://xcodex.vip/login" target="_blank" rel="noreferrer">
              Xcoder 官网 ↗
            </a>
          </small>
        )}
      </main>
      <footer className="bar wrap">
        <span>© Xagent</span>
        <a href="https://xcodex.vip/connect?editor=deepseek">连接指南</a>
      </footer>
    </div>
  )
}
