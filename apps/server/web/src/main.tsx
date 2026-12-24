import { createRoot } from 'react-dom/client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ConfigProvider, theme as antdTheme } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import { ThemeProvider, useColorTheme } from './theme'
import { DeviceLoginComplete } from './DeviceLoginComplete'
import { LoginPanel } from './LoginPanel'
import { DevicesPage } from './DevicesPage'
import { HomePage } from './HomePage'
import { PrivacyPage } from './PrivacyPage'
import { api, RequestError, type Account } from './api'
import 'antd/dist/reset.css'
import './brand.css'

function App() {
  const { colorTheme } = useColorTheme()
  const dark = colorTheme === 'dark'
  const [account, setAccount] = useState<Account | null>()
  const [error, setError] = useState<string>()
  const [location, setLocation] = useState(() => window.location.href)
  const deviceLogin = new URLSearchParams(new URL(location).hash.slice(1)).get('device_login')
  const [path, setPath] = useState(() => window.location.pathname)
  // Keep route state and URL in sync without dispatching popstate: dispatching synchronously makes
  // React commit the route change separately, so an auth transition can render an intermediate
  // unauthenticated route and the guard below bounces /app/remote back to /app/login.
  const justLoggedIn = useRef(false)
  const go = useCallback((next: string) => {
    if (window.location.pathname !== next) window.history.pushState({}, '', next)
    setPath(next)
    setLocation(window.location.href)
  }, [])
  const signedOut = useCallback(() => {
    setAccount(null)
    go('/')
  }, [go])
  useEffect(() => {
    const onPopState = () => {
      setPath(window.location.pathname)
      setLocation(window.location.href)
    }
    window.addEventListener('popstate', onPopState)
    window.addEventListener('hashchange', onPopState)
    return () => {
      window.removeEventListener('popstate', onPopState)
      window.removeEventListener('hashchange', onPopState)
    }
  }, [])
  useEffect(() => {
    api<Account>('/auth/me')
      .then(setAccount)
      .catch((err) => {
        if (!(err instanceof RequestError && err.status === 401))
          setError(err instanceof Error ? err.message : '无法连接服务。')
        setAccount(null)
      })
  }, [])
  useEffect(() => {
    if (justLoggedIn.current) {
      justLoggedIn.current = false
      return
    }
    if (account === null && path === '/app/remote') go('/app/login')
  }, [account, path, go])
  const login = useCallback(
    (next: Account) => {
      justLoggedIn.current = true
      setAccount(next)
      if (!deviceLogin) go('/app/remote')
    },
    [go, deviceLogin],
  )
  const content =
    account === undefined ? (
      <div className="route-loading auth-route-loading" role="status">
        正在检查登录状态…
      </div>
    ) : deviceLogin && account ? (
      <DeviceLoginComplete browserToken={deviceLogin} accountName={account.account} onSwitchedAccount={() => { setAccount(null); go('/app/login') }} />
    ) : path === '/app/remote' && account ? (
      <DevicesPage account={account.account} onSignedOut={signedOut} />
    ) : path === '/app/login' ? (
      <LoginPanel deviceLogin={!!deviceLogin} onAuthSuccess={login} initialError={error} />
    ) : path === '/privacy' ? (
      <PrivacyPage signedIn={!!account} />
    ) : (
      <HomePage signedIn={!!account} />
    )
  return (
    <ConfigProvider
      locale={zhCN}
      theme={{
        algorithm: dark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
        token: {
          colorPrimary: dark ? '#90b6ff' : '#0959ed',
          colorTextLightSolid: dark ? '#10131a' : '#fff',
          colorBgContainer: dark ? '#161a22' : '#fff',
          controlHeight: 40,
          controlHeightLG: 48,
          borderRadius: 9,
          fontSize: 15,
        },
        components: { Button: { primaryShadow: 'none' } },
      }}
    >
      <div className="site">{content}</div>
    </ConfigProvider>
  )
}
createRoot(document.getElementById('root')!).render(
  <ThemeProvider>
    <App />
  </ThemeProvider>,
)
