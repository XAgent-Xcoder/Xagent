import type { ClientReact } from './types.js'
import type { Translate } from '../client-locale.js'

export function createBrowserLogin(React: ClientReact) {
  return function BrowserLogin(props: {
    control: <T>(endpoint: string, payload?: unknown) => Promise<T>
    onComplete: () => void | Promise<void>
    t: Translate
    disabled?: boolean
    welcome?: boolean
    hostOnly?: boolean
    serverUrl?: string
  }) {
    const [flow, setFlow] = React.useState<{ requestId: string; loginUrl: string; expiresAt: number } | undefined>(undefined)
    const [copyStatus, setCopyStatus] = React.useState('')
    const [busy, setBusy] = React.useState(false)
    const [error, setError] = React.useState<string | undefined>(undefined)
    const run = React.useRef(0)
    const prefix = props.hostOnly ? 'host.browser.' : 'account.browser.'
    const callbacks = React.useRef(props)
    callbacks.current = props
    React.useEffect(() => {
      run.current++
      setFlow(undefined); setBusy(false); setError(undefined)
      return () => { run.current++ }
    }, [props.serverUrl, props.disabled, prefix])
    React.useEffect(() => {
      if (!flow) return
      let active = true, timer: ReturnType<typeof setTimeout>, delay = 2000, finished = false
      const poll = async () => {
        try {
          if (Date.now() >= flow.expiresAt) throw Error(props.t('browserLoginExpired'))
          const result = await props.control<{ status: string }>(prefix + 'poll', { requestId: flow.requestId })
          if (!active) return
          if (result.status === 'complete') {
            finished = true
            await callbacks.current.onComplete()
            if (active) setFlow(undefined)
            return
          }
          if (result.status !== 'pending') {
            setError(props.t('browserLoginExpired'))
            setFlow(undefined)
            return
          }
          setError(undefined)
          delay = 2000
        } catch (reason) {
          if (!active) return
          setError(reason instanceof Error ? reason.message : String(reason))
          delay = Math.min(delay * 2, 30000)
          if (finished || Date.now() >= flow.expiresAt) { setFlow(undefined); return }
        }
        if (active) timer = setTimeout(() => void poll(), delay)
      }
      timer = setTimeout(() => void poll(), 2000)
      return () => {
        active = false; clearTimeout(timer)
        if (!finished) void props.control(prefix + 'cancel', { requestId: flow.requestId }).catch(() => {})
      }
    }, [flow, prefix])
    const start = async () => {
      if (busy || flow || props.disabled) return
      const generation = ++run.current
      setBusy(true); setError(undefined); setCopyStatus('')
      try {
        const result = await props.control<{ requestId: string; loginUrl: string; expiresAt: number }>(prefix + 'start', {})
        if (generation !== run.current) {
          void props.control(prefix + 'cancel', { requestId: result.requestId }).catch(() => {})
          return
        }
        const url = new URL(result.loginUrl)
        if (url.protocol !== 'https:' && url.protocol !== 'http:') {
          void props.control(prefix + 'cancel', { requestId: result.requestId }).catch(() => {})
          throw Error(props.t('browserLoginExpired'))
        }
        // DSH can intercept external navigation without returning a Window.
        // Keep a real link to this same request for popup-blocking browsers.
        setFlow(result)
        window.open(url.href, '_blank', 'noopener,noreferrer')
      } catch (reason) {
        if (generation === run.current) setError(reason instanceof Error ? reason.message : String(reason))
      } finally { if (generation === run.current) setBusy(false) }
    }
    const h = React.createElement
    return h('div', { className: 'xcodexRemoteBrowserLogin' },
      props.welcome && h('svg', { viewBox: '0 0 220 88', width: 204, fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, 'aria-hidden': true },
        h('path', { d: 'M64 28 Q110 -8 163 26', strokeDasharray: '1 6', strokeLinecap: 'round' }),
        h('rect', { x: 12, y: 33, width: 84, height: 46, rx: 4 }),
        h('path', { d: 'M3 79h102l-5 5H8Z' }),
        h('rect', { x: 161, y: 25, width: 32, height: 59, rx: 5 }),
        h('path', { d: 'M172 30h10m-12 49h14' })),
      flow ? h(React.Fragment, null,
        h('strong', { role: 'status' }, props.t('browserLoginWaiting')),
        h('div', { className: 'xaLoginActions' },
          h('a', { href: flow.loginUrl, target: '_blank', rel: 'noopener noreferrer' }, props.t('browserReopen')),
          h('button', { type: 'button', onClick: () => { setError(undefined); setFlow(undefined) } }, props.t('browserLoginCancel'))),
        h('details', null, h('summary', null, props.t('browserHelp')),
          h('button', { type: 'button', onClick: async () => {
            try {
              await navigator.clipboard.writeText(flow.loginUrl)
              setCopyStatus(props.t('loginCopied'))
            } catch { setCopyStatus(props.t('loginCopyFailed')) }
          } }, props.t('copyLoginLink')),
          h('span', { role: 'status' }, copyStatus)))
        : h(React.Fragment, null,
          props.welcome && h('h1', null, props.t('linkDevices')),
          props.welcome && h('p', null, props.t('linkDevicesHint')),
          h('button', { type: 'button', className: 'xaPrimary', disabled: busy || props.disabled, onClick: () => void start() },
            props.t(busy ? 'signingIn' : 'browserLoginOpen'))),
      error && h('p', { role: 'alert', className: 'xcodexRemoteError' }, error))
  }
}
