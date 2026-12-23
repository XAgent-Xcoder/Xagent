import { useState } from 'react'
import { Alert, Button } from 'antd'
import { api } from './api'

export function DeviceLoginComplete({ browserToken, accountName, onSwitchedAccount }: { browserToken: string; accountName: string; onSwitchedAccount: () => void }) {
  const [phase, setPhase] = useState<'confirm' | 'completing' | 'result' | 'error'>('confirm')
  const [result, setResult] = useState<{ redirectUrl?: string }>()
  const [error, setError] = useState<string>()
  const [switching, setSwitching] = useState(false)
  const complete = () => {
    setPhase('completing')
    setError(undefined)
    void api<{ redirectUrl?: string }>('/auth/device/complete', { browserToken })
      .then((value) => {
        setResult(value)
        setPhase('result')
        if (value.redirectUrl) window.location.assign(value.redirectUrl)
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : '登录交接失败，请重新尝试。')
        setPhase('error')
      })
  }
  const switchAccount = () => {
    setSwitching(true)
    void api('/auth/logout', {})
      .then(onSwitchedAccount)
      .catch(() => { setSwitching(false); window.location.reload() })
  }
  return (
    <main className="auth sky">
      <section className="auth-content">
        <img src="/icon.png" width="68" height="68" alt="Xagent" />
        <h1>{phase === 'confirm' ? '连接你的设备' : phase === 'error' ? '登录交接失败' : phase === 'result' ? '登录完成' : '正在完成设备登录'}</h1>
        {phase === 'confirm' ? (
          <>
            <p>浏览器当前登录的是 <strong>{accountName}</strong>，用它授权这台设备？</p>
            <div className="auth-actions">
              <Button type="primary" block size="large" onClick={complete}>确认，用这个账号授权</Button>
              <Button type="link" loading={switching} onClick={switchAccount}>退出换账号</Button>
            </div>
          </>
        ) : phase === 'error' ? (
          <>
            <Alert type="error" message={error} />
            <Button onClick={complete}>重试</Button>
          </>
        ) : phase === 'completing' ? (
          <p>正在完成设备登录…</p>
        ) : (
          <>
            <p>可以返回插件或 App，设备会自动连接。</p>
            {result?.redirectUrl && (
              <Button type="primary" block size="large" href={result.redirectUrl}>
                返回 App
              </Button>
            )}
          </>
        )}
      </section>
    </main>
  )
}
