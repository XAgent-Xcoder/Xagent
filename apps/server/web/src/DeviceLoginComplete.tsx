import { useEffect, useState } from 'react'
import { Alert, Button } from 'antd'
import { api } from './api'

export function DeviceLoginComplete({ browserToken }: { browserToken: string }) {
  const [result, setResult] = useState<{ redirectUrl?: string }>()
  const [error, setError] = useState<string>()
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    setError(undefined)
    setResult(undefined)
    void api<{ redirectUrl?: string }>('/auth/device/complete', { browserToken })
      .then((value) => {
        if (!active) return
        setResult(value)
        if (value.redirectUrl) window.location.assign(value.redirectUrl)
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : '登录交接失败，请重新尝试。')
      })
    return () => {
      active = false
    }
  }, [browserToken, attempt])
  return (
    <main className="auth sky">
      <section className="auth-content">
        <img src="/icon.png" width="48" height="48" alt="Xagent" />
        <h1>{error ? '登录交接失败' : result ? '登录完成' : '连接你的设备'}</h1>
        {error ? (
          <>
            <Alert type="error" message={error} />
            <Button onClick={() => setAttempt((n) => n + 1)}>重试</Button>
          </>
        ) : (
          <p>{result ? '可以返回插件或 App，设备会自动连接。' : '正在完成设备登录…'}</p>
        )}
        {result?.redirectUrl && (
          <Button type="primary" href={result.redirectUrl}>
            返回 App
          </Button>
        )}
      </section>
    </main>
  )
}
