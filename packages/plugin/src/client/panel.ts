import { brandIcon } from './brand.js'
import type { ClientReact, PluginSettingsView, RemoteDevice, RemoteStatus } from './types.js'
import type { Translate } from '../client-locale.js'
import type { StatusFeed } from '../status-stream.js'
import { createBrowserLogin } from './browser-login.js'
import { createDeviceManagement } from './device-management.js'
import { isPhone } from './device-roster.js'
import { compareVersions } from '../version-compare.js'

type Call = <T>(endpoint: string, payload?: unknown) => Promise<T>
interface Session { sessionId: string; title: string; agent: string }
interface Workspace { workspaceId: string; title: string; path: string; sessions: Session[] }
interface Selection { provider: string; model: string }
interface Models { groups: { id: string; name: string; models: { id: string; name: string }[] }[]; current?: Selection }
interface Message { seq: number; role: string; text: string }
interface History { messages: Message[]; cursor: { beforeSeq: number; throughSeq: number } | null }
const reason = (e: unknown) => e instanceof Error ? e.message : String(e)
const badge = (id: string) => ['claude', 'claude-code'].includes(id) ? 'CC' : id === 'dsh' ? 'DSH' : id === 'codex' ? 'Codex' : id

export function createXagentPanel(React: ClientReact, call: Call, feed: StatusFeed<RemoteStatus>, t: Translate, chinese: boolean) {
  const h = React.createElement
  const l = (zh: string, en: string) => chinese ? zh : en
  const Login = createBrowserLogin(React)
  const DeviceManagement = createDeviceManagement(React)
  const errorBox = (error: string) => error ? h('p', { role: 'alert', className: 'xaError' }, error) : null
  const button = (label: string, click: () => void, disabled = false, className = '') =>
    h('button', { type: 'button', onClick: click, disabled, className }, label)
  const back = (label: string, click: () => void) => button('‹  ' + label, click, false, 'xaBack')
  const icon = (phone = false) => h('svg', { viewBox: '0 0 24 24', width: 25, height: 25, fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, 'aria-hidden': true },
    h('rect', phone ? { x: 6, y: 2, width: 12, height: 20, rx: 2 } : { x: 2, y: 3, width: 20, height: 14, rx: 2 }),
    h('path', { d: phone ? 'M10 19h4' : 'M12 17v4m-5 0h10' }))
  const state = (online: boolean, label?: string) => h('small', { className: 'xaState', 'data-online': online }, label ?? (online ? t('online') : t('offline')))
  const retry = (action: () => void) => button(l('重试', 'Retry'), action)
  function useRead<T>(read: () => Promise<T>, deps: unknown[]) {
    const [data, setData] = React.useState<T | undefined>(undefined)
    const [error, setError] = React.useState('')
    const [version, setVersion] = React.useState(0)
    React.useEffect(() => {
      let active = true
      setError(''); setData(undefined)
      void read().then(value => { if (active) setData(value) }, e => { if (active) setError(reason(e)) })
      return () => { active = false }
    }, [...deps, version])
    return { data, error, reload: () => setVersion(n => n + 1) }
  }
  function Chat({ host, workspace, session }: { host: RemoteDevice; workspace: Workspace; session: Session }) {
    const target = { hostId: host.deviceId, workspaceId: workspace.workspaceId, sessionId: session.sessionId }
    const models = useRead(() => call<Models>('panel.models', target), [])
    const [history, setHistory] = React.useState<Message[]>([])
    const [cursor, setCursor] = React.useState<History['cursor']>(null)
    const [loaded, setLoaded] = React.useState(false)
    const [draft, setDraft] = React.useState('')
    const [error, setError] = React.useState('')
    const [historyError, setHistoryError] = React.useState('')
    const [refresh, setRefresh] = React.useState(0)
    const [busy, setBusy] = React.useState(false)
    const [paging, setPaging] = React.useState(false)
    const [chosen, setChosen] = React.useState<Selection | undefined>(undefined)
    const sending = React.useRef(false)
    const attempt = React.useRef<{ text: string; requestId: string } | null>(null)
    const firstPage = React.useRef(true)
    const merge = (messages: Message[]) => setHistory(old => [...new Map([...old, ...messages].map(m => [m.seq, m])).values()].sort((a, b) => a.seq - b.seq))
    React.useEffect(() => {
      let active = true
      let timer: ReturnType<typeof setTimeout>
      const load = async () => {
        try {
          const page = await call<History>('panel.history', target)
          if (!active) return
          merge(page.messages)
          if (firstPage.current) { setCursor(page.cursor); firstPage.current = false }
          setLoaded(true); setHistoryError('')
          timer = setTimeout(() => { if (active) void load() }, 5000)
        } catch (e) { if (active) setHistoryError(reason(e)) }
      }
      void load()
      return () => { active = false; clearTimeout(timer) }
    }, [refresh])
    const reconnect = async () => {
      if (busy) return
      setBusy(true); setError('')
      try {
        await call('panel.reconnect', { hostId: host.deviceId })
        setChosen(undefined)
        models.reload()
        setRefresh(n => n + 1)
      } catch (e) { setHistoryError(reason(e)) } finally { setBusy(false) }
    }
    const older = async () => {
      if (!cursor || paging) return
      setPaging(true)
      try { const page = await call<History>('panel.history', { ...target, cursor }); merge(page.messages); setCursor(page.cursor) }
      catch (e) { setError(reason(e)) } finally { setPaging(false) }
    }
    const send = async () => {
      const text = draft.trim()
      if (!text || sending.current) return
      sending.current = true; setBusy(true); setError('')
      if (attempt.current?.text !== text) attempt.current = { text, requestId: crypto.randomUUID() }
      try { await call('panel.send', { ...target, ...attempt.current }); attempt.current = null; setDraft(''); setRefresh(n => n + 1) }
      catch (e) { setError(reason(e)) } finally { sending.current = false; setBusy(false) }
    }
    const select = async (value: string) => {
      if (!value) return
      const [provider, model] = JSON.parse(value) as [string, string]
      setBusy(true); setError('')
      try { const result = await call<{ selected: Selection }>('panel.selectModel', { ...target, provider, model }); setChosen(result.selected) }
      catch (e) { setError(reason(e)) } finally { setBusy(false) }
    }
    const selected = chosen ?? models.data?.current
    return h('section', { className: 'xaChat' },
      h('h2', null, session.title || l('未命名对话', 'Untitled conversation')),
      h('div', { className: 'xaTranscript' }, cursor && button(l('加载更早的消息', 'Earlier messages'), () => void older(), paging),
        !loaded && !historyError && h('p', null, l('读取对话中…', 'Loading conversation…')),
        loaded && !history.length && h('p', null, l('还没有消息', 'No messages yet')),
        ...history.map(m => h('article', { key: m.seq, 'data-role': m.role }, h('small', null, m.role === 'user' ? l('我', 'You') : m.role === 'tool' ? l('工具', 'Tool') : badge(session.agent)), h('p', null, m.text))),
        errorBox(historyError), historyError && button(l('重新连接这台电脑', 'Reconnect to this computer'), () => void reconnect(), busy)),
      errorBox(error), h('div', { className: 'xaComposer' },
        h('textarea', { value: draft, disabled: busy, placeholder: l('继续这段对话…', 'Continue this conversation…'), 'aria-label': l('消息', 'Message'),
          onChange: (e: Event) => setDraft((e.target as HTMLTextAreaElement).value) }),
        h('div', { className: 'xaRow' }, h('small', null, host.name + ' · ' + badge(session.agent)),
          h('select', { 'aria-label': l('远程模型', 'Remote model'), disabled: busy || !models.data?.groups.length,
            value: selected ? JSON.stringify([selected.provider, selected.model]) : '', onChange: (e: Event) => void select((e.target as HTMLSelectElement).value) },
          h('option', { value: '' }, models.error ? l('模型读取失败', 'Model lookup failed') : models.data ? l('选择模型', 'Choose model') : l('读取模型中…', 'Loading models…')),
          ...(models.data?.groups ?? []).map(g => h('optgroup', { key: g.id, label: g.name }, ...g.models.map(m => h('option', { key: m.id, value: JSON.stringify([g.id, m.id]) }, m.name))))),
          models.error && retry(models.reload), button(l('发送', 'Send'), () => void send(), busy || !loaded || !draft.trim() || !!historyError, 'xaPrimary')),
        errorBox(models.error)))
  }
  function Tree({ host, open, selected }: { host: RemoteDevice; selected?: string; open: (w: Workspace, s: Session) => void }) {
    const catalog = useRead(() => call<Workspace[]>('panel.catalog', { hostId: host.deviceId }), [])
    const [adding, setAdding] = React.useState(false)
    const [path, setPath] = React.useState('')
    const [busy, setBusy] = React.useState(false)
    const [error, setError] = React.useState('')
    const create = async () => {
      setBusy(true); setError('')
      try { await call('panel.createWorkspace', { hostId: host.deviceId, path: path.trim() }); setAdding(false); catalog.reload() }
      catch (e) { setError(reason(e)) } finally { setBusy(false) }
    }
    return h('section', { className: 'xaCard xaTree' },
      h('header', { className: 'xaRow' }, icon(), h('h2', null, host.name), state(!catalog.error && host.online)),
      h('div', { className: 'xaRow' }, h('h3', null, l('工作区', 'Workspaces')), button(l('刷新', 'Refresh'), catalog.reload, busy || !catalog.data), button(l('＋ 新建工作区', '+ Workspace'), () => setAdding(!adding), busy || !catalog.data)),
      adding && h('form', { onSubmit: (e: Event) => { e.preventDefault(); if (path.trim() && !busy) void create() } },
        h('input', { value: path, autoFocus: true, placeholder: l('远程电脑上的绝对路径', 'Absolute path on remote computer'), 'aria-label': l('工作目录', 'Working directory'), onChange: (e: Event) => setPath((e.target as HTMLInputElement).value) }),
        h('button', { disabled: busy || !path.trim() }, l('创建', 'Create'))),
      errorBox(error), catalog.error && h('div', null, h('strong', null, l('无法连接这台电脑', 'Unable to reach this computer')), errorBox(catalog.error), retry(catalog.reload)),
      !catalog.data && !catalog.error && h('p', null, l('正在读取远程工作区…', 'Loading remote workspaces…')),
      catalog.data?.length === 0 && h('p', null, l('这台电脑还没有工作区', 'No workspaces on this computer')),
      ...(catalog.data ?? []).map((w, i) => h('details', { key: w.workspaceId, open: selected ? w.sessions.some(s => s.sessionId === selected) : i === 0 || undefined },
        h('summary', { title: w.path }, w.title, h('small', null, String(w.sessions.length))),
        !w.sessions.length && h('p', null, l('这个工作区还没有对话', 'No conversations in this workspace')),
        ...w.sessions.map(s => h('button', { type: 'button', className: 'xaSession', key: s.sessionId, 'aria-current': selected === s.sessionId ? 'page' : undefined, onClick: () => open(w, s) },
          h('span', null, s.title || l('未命名对话', 'Untitled conversation')), h('small', { 'data-agent': s.agent }, badge(s.agent)))))))
  }
  function Devices({ onBack, localId, targets }: { targets: string[]; onBack: () => void; localId?: string }) {
    const devices = useRead(() => call<RemoteDevice[]>('devices'), [])
    const hosts = devices.data?.filter(d => d.deviceId !== localId) ?? []
    const [id, setId] = React.useState('')
    // An explicit row selection must never fall back to a different online computer.
    const matches = hosts.filter(d => targets.includes(d.deviceId))
    const host = id ? hosts.find(d => d.deviceId === id) : targets.length
      ? (matches.length === 1 ? matches[0] : undefined)
      : hosts.find(d => d.online) ?? hosts[0]
    const [chat, setChat] = React.useState<{ host: RemoteDevice; w: Workspace; s: Session } | null>(null)
    const tree = host?.online ? h(Tree, { key: host.deviceId, host, selected: chat?.s.sessionId,
      open: (w: Workspace, s: Session) => setChat({ host, w, s }) }) : null
    if (chat) return h(React.Fragment, null,
      back(chat.host.name + ' / ' + chat.w.title, () => setChat(null)),
      h('div', { className: 'xaConversation' }, tree, h(Chat, { key: chat.s.sessionId, host: chat.host, workspace: chat.w, session: chat.s })))
    return h(React.Fragment, null, back('Xagent', onBack), h('h1', null, l('连接其他电脑', 'Connect to a computer')),
      h('div', { className: 'xaSplit' }, h('nav', { className: 'xaCard xaHosts' },
        h('div', { className: 'xaRow' }, h('h3', null, l('设备', 'Devices')), button(l('刷新', 'Refresh'), devices.reload)),
        errorBox(devices.error), !hosts.length && !devices.error && h('p', null, devices.data ? l('没有其他电脑', 'No other computers') : l('正在查找设备…', 'Finding devices…')),
        ...hosts.map(d => h('button', { type: 'button', key: d.deviceId, 'aria-pressed': host?.deviceId === d.deviceId, onClick: () => setId(d.deviceId) }, icon(), h('span', null, d.name, state(d.online))))),
        !host && hosts.length > 0 && h('p', null, l('请重新选择电脑', 'Select a computer again')),
        host && (host.online ? tree :
          h('section', { className: 'xaCard' }, h('h2', null, host.name), state(false), h('p', null, l('请确认远程电脑已开机并登录 Xagent。', 'Check that the computer is on and signed in to Xagent.')), retry(devices.reload)))))
  }
  /** The Host's "notify my phone" setting. The phone roster comes from the same account-device
   *  endpoint as the management card, filtered to phones; the switch and event toggles come from
   *  the notification-preference endpoints. A save failure keeps the edited values in the form so
   *  nothing the user picked is lost. */
  function PhoneNotificationSettings({ control, t, rosterVersion = 0 }: { control: Call; t: Translate; rosterVersion?: number }) {
    type Phone = { deviceId: string; name: string; platform: string; online: boolean }
    interface Preference { enabled: boolean; events: { approval: boolean; question: boolean; done: boolean; failed: boolean }; devices: { deviceId: string; platform: string; pushReady?: boolean }[] }
    const [preference, setPreference] = React.useState<Preference | undefined>(undefined)
    const [phones, setPhones] = React.useState<Phone[]>([])
    const [loadError, setLoadError] = React.useState('')
    const [draft, setDraft] = React.useState<Preference | undefined>(undefined)
    const [saveError, setSaveError] = React.useState('')
    const [saving, setSaving] = React.useState(false)
    const load = React.useCallback(() => {
      setLoadError(''); setSaveError('')
      Promise.all([
        control<{ enabled: boolean; events: { approval: boolean; question: boolean; done: boolean; failed: boolean }; devices: { deviceId: string; platform: string }[] }>('host.notification.preferences.get'),
        control<(Phone & { role?: string })[]>('host.account.device.list'),
      ]).then(([pref, devices]) => {
        setPreference(pref)
        setDraft(pref)
        setPhones(devices.filter(d => isPhone(d.platform)))
      }).catch(e => setLoadError(reason(e)))
    }, [control])
    React.useEffect(() => { load() }, [load])
    const [refreshing, setRefreshing] = React.useState(false)
    // Re-read the phones alone, so edits not saved yet in this card are kept. A ticked phone that
    // is gone from the roster can no longer be saved. A failed read keeps the previous roster.
    const refreshRoster = React.useCallback(async (): Promise<string | undefined> => {
      try {
        const devices = await control<(Phone & { role?: string })[]>('host.account.device.list')
        const roster = devices.filter(d => isPhone(d.platform))
        setPhones(roster)
        setDraft(prev => prev && { ...prev, devices: prev.devices.filter(d => roster.some(p => p.deviceId === d.deviceId)) })
        return undefined
      } catch (e) { return reason(e) }
    }, [control])
    // A device removed or renamed in the management card changes the roster.
    const loadedRosterVersion = React.useRef(rosterVersion)
    React.useEffect(() => {
      if (loadedRosterVersion.current === rosterVersion) return
      loadedRosterVersion.current = rosterVersion
      void refreshRoster()
    }, [rosterVersion, refreshRoster])
    // A phone that signed out, was removed elsewhere, or joined the account changes the roster
    // while the panel is open; re-read it when the user comes back to the window.
    React.useEffect(() => {
      const refresh = (): void => { void refreshRoster() }
      const onVisible = (): void => { if (document.visibilityState === 'visible') refresh() }
      window.addEventListener('focus', refresh)
      document.addEventListener('visibilitychange', onVisible)
      return () => { window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', onVisible) }
    }, [refreshRoster])
    const refreshPhones = async () => {
      if (saving || refreshing) return
      setRefreshing(true); setSaveError('')
      try {
        const failure = await refreshRoster()
        if (failure !== undefined) setSaveError(failure)
      } finally { setRefreshing(false) }
    }
    const set = (patch: Partial<Preference> | ((prev: Preference) => Partial<Preference>)) => setDraft(prev => prev && { ...prev, ...(typeof patch === 'function' ? patch(prev) : patch) })
    const togglePhone = (deviceId: string) => set((prev: Preference) => {
      const current = prev.devices.map(d => d.deviceId)
      return { devices: current.includes(deviceId) ? prev.devices.filter(d => d.deviceId !== deviceId) : [...prev.devices, { deviceId, platform: (phones.find(p => p.deviceId === deviceId)?.platform === 'dsh-app-android' ? 'android' : 'ios') as 'ios' | 'android' }] }
    })
    const save = async () => {
      if (!draft || saving) return
      setSaving(true); setSaveError('')
      try {
        const updated = await control<Preference>('host.notification.preferences.set', {
          enabled: draft.enabled,
          deviceIds: draft.devices.map(d => d.deviceId),
          events: draft.events,
        })
        setPreference(updated); setDraft(updated); load()
      } catch (e) { setSaveError(t(reason(e) === 'MEMBERSHIP_REQUIRED' ? 'phoneNotificationsIneligible' : 'phoneNotificationsSaveFailed', { error: reason(e) })) }
      finally { setSaving(false) }
    }
    if (loadError && !preference) return h('section', { className: 'xaCard' }, h('h3', null, t('phoneNotifications')), errorBox(loadError), retry(load))
    if (!draft) return h('p', { role: 'status' }, t('loadingSettings'))
    const events: { key: 'approval' | 'question' | 'done' | 'failed'; label: string }[] = [
      { key: 'approval', label: t('phoneNotificationsEventApproval') },
      { key: 'question', label: t('phoneNotificationsEventQuestion') },
      { key: 'done', label: t('phoneNotificationsEventDone') },
      { key: 'failed', label: t('phoneNotificationsEventFailed') },
    ]
    const clean = JSON.stringify(draft) === JSON.stringify(preference)
    return h('section', { className: 'xaPreferences' },
      h('label', { className: 'xaRow' }, h('h2', null, t('phoneNotificationsTitle')),
        h('span', { className: 'xaSwitch' }, h('input', { type: 'checkbox', role: 'switch', checked: draft.enabled, disabled: saving,
          onChange: (e: Event) => set({ enabled: (e.target as HTMLInputElement).checked }) }))),
      h('p', null, t('phoneNotificationsHint')),
      draft.enabled && h(React.Fragment, null,
        h('div', { className: 'xaPhoneListHead' }, h('h3', null, t('phoneNotificationsChoose')),
          button(t('refreshDevices'), () => void refreshPhones(), refreshing || saving, 'xaLink')),
        phones.length ? phones.map(phone => h('label', { key: phone.deviceId, className: 'xaCheck' },
          h('input', { type: 'checkbox', checked: draft.devices.some(d => d.deviceId === phone.deviceId), disabled: saving, onChange: () => togglePhone(phone.deviceId) }),
          icon(true), phone.name, h('small', null, '…' + phone.deviceId.slice(-4)),
          preference?.devices.find(d => d.deviceId === phone.deviceId)?.pushReady === false && h('small', null, t('phoneNotificationsNotReady'))))
          : h('p', null, t('phoneNotificationsNone')),
        h('h3', null, l('通知事件', 'Events')),
        events.map(e => h('label', { key: e.key, className: 'xaCheck' }, e.label,
          h('input', { type: 'checkbox', checked: draft.events[e.key], disabled: saving,
            onChange: () => set(prev => ({ events: { ...prev.events, [e.key]: !prev.events[e.key] } })) })))),
      errorBox(saveError || loadError),
      h('footer', null,
        button(l('取消', 'Cancel'), () => {
          setDraft(preference && { ...preference, devices: preference.devices.filter(d => phones.some(p => p.deviceId === d.deviceId)) })
          setSaveError('')
        }, saving || refreshing || clean),
        button(t('phoneNotificationsSave'), () => void save(), saving || refreshing || clean, 'xaPrimary')))
  }
  return function Panel() {
    const [status, setStatus] = React.useState<RemoteStatus | undefined>(undefined)
    React.useEffect(() => feed.subscribe(setStatus), [])
    const info = useRead(() => call<PluginSettingsView>('settings.get'), [status?.serverUrl, status?.deviceId, status?.host?.account, status?.host?.authorized])
    const [remote, setRemote] = React.useState<string[] | null>(null)
    const [tab, setTab] = React.useState('devices')
    // Bumped whenever the management card renames or removes a device, so the cards beside it
    // re-read the roster instead of keeping the list they read when the panel opened.
    const [rosterVersion, setRosterVersion] = React.useState(0)
    const [busy, setBusy] = React.useState(false)
    const [error, setError] = React.useState('')
    const invoke = async (action: string, payload?: unknown) => {
      setError(''); setBusy(true)
      try {
        await call(action, payload)
        if (action === 'settings.logout') setTab('devices')
        setStatus(await call<RemoteStatus>('status'))
        info.reload()
      }
      catch (e) { setError(reason(e)) } finally { setBusy(false) }
    }
    const enterDevices = async (targets: string[] = []) => {
      setError(''); setBusy(true)
      try {
        if (!info.data?.associations?.client && info.data?.associations?.host) await call('settings.role.set', { role: 'client' })
        setRemote(targets)
      } catch (e) { setError(reason(e)) } finally { setBusy(false) }
    }
    const account = info.data?.associations?.client ?? info.data?.associations?.host ?? info.data?.association
    const name = status?.deviceName || info.data?.deviceName || l('本机', 'This computer')
    const clients = status?.host?.connectedClients ?? []
    const loading = !info.data || !status
    // Self-update: the phase is merged into `status` by the control runtime; a controller is
    // only present for the GitHub-link install, so the button reads `status.selfUpdate` to know
    // whether it can actually apply an update or must keep the manual release link. The button is
    // always rendered: never-checked shows "Check for updates", up-to-date shows "Up to date",
    // and a newer release shows "Update" (click prompts, then installs). Click re-checks manually.
    const selfUpdatePhase = status?.selfUpdate?.phase ?? 'idle'
    const updateInfo = status?.update
    const localUpdateAvailable = updateInfo !== undefined && compareVersions(updateInfo.currentVersion, updateInfo.latestVersion) < 0
    const [updateBusy, setUpdateBusy] = React.useState(false)
    const selfUpdateActive = selfUpdatePhase !== 'idle' && selfUpdatePhase !== 'failed'
    const onUpdateClick = async () => {
      if (updateBusy || selfUpdateActive) return
      if (localUpdateAvailable) {
        const latest = updateInfo?.latestVersion ?? ''
        if (!window.confirm(l(`更新到 ${latest}？（当前 ${updateInfo?.currentVersion ?? ''}）`, `Update to ${latest}? (current ${updateInfo?.currentVersion ?? ''})`))) return
        setUpdateBusy(true)
        try { await call('update.start', { version: latest }); setStatus(await call<RemoteStatus>('status')) }
        catch { /* phase surfaced via the status stream */ }
        finally { setUpdateBusy(false) }
        return
      }
      setUpdateBusy(true)
      try { await call('update.check'); setStatus(await call<RemoteStatus>('status')) }
      catch { /* no update info, or network failure */ }
      finally { setUpdateBusy(false) }
    }
    const updateButton = (() => {
      if (selfUpdatePhase === 'downloading' || selfUpdatePhase === 'verifying' || selfUpdatePhase === 'installing') return button(l('安装中…', 'Installing…'), () => undefined, true, 'xaLink')
      if (selfUpdatePhase === 'awaiting_restart') return button(l('重启后生效', 'Restart to apply'), () => undefined, true, 'xaLink')
      if (selfUpdatePhase === 'active') return button(l('已更新', 'Updated'), () => undefined, true, 'xaLink')
      if (status?.selfUpdate === undefined) return localUpdateAvailable ? h('a', { className: 'xaLink', href: 'https://github.com/XAgent-Xcoder/Xagent/releases', target: '_blank', rel: 'noreferrer' }, l('有新版本', 'Update available')) : null
      if (selfUpdatePhase === 'failed') {
        const reason = status?.selfUpdate?.failure
        return button(l('更新失败', 'Update failed') + (reason === undefined ? '' : ` (${reason})`), () => void onUpdateClick(), updateBusy)
      }
      if (localUpdateAvailable) return button(l('更新', 'Update'), () => void onUpdateClick(), updateBusy)
      return button(updateInfo !== undefined ? l('已是最新版', 'Up to date') : l('检查更新', 'Check for updates'), () => void onUpdateClick(), updateBusy)
    })()
    const brand = h('header', { className: 'xaBrand' }, h('img', { src: brandIcon, alt: '', width: 32, height: 32 }), 'Xagent')
    const guide = h('details', { className: 'xaGuide' },
      h('summary', null, l('手机连接指南', 'Connect a phone')),
      h('p', null, l('在手机上登录同一账号，选择「' + name + '」即可连接。', 'Sign in on your phone and select ' + name + '.')))
    const tabs = [['devices', l('设备', 'Devices')], ['notifications', t('phoneNotifications')], ['settings', t('settings')]] as const
    return h('main', { className: 'xaPanel' }, h('div', { className: 'xaContent' },
      loading ? h('div', null, info.error ? errorBox(info.error) : l('正在读取设备信息…', 'Loading device…'), info.error && retry(info.reload)) :
      status.startupError || status.controlUnavailable ? h('section', {className: 'xaCard'}, errorBox(status.startupError?.message || t('remoteControlUnavailable')), retry(() => void invoke('settings.startup.retry'))) :
      !account && !status.host?.account ? h('section', { className: 'xaWelcome' }, brand,
        h(Login, { t, welcome: true, control: call, serverUrl: status.serverUrl, hostOnly: status.host?.pairingHostOnly === true, onComplete: info.reload }),
        h('small', null, name, ' · ', l('未登录', 'Signed out'))) :
      remote ? h(Devices, { targets: remote, localId: status.host?.deviceId ?? status.deviceId, onBack: () => setRemote(null) }) :
      h('div', { className: 'xaHome' },
        h('div', { className: 'xaRow' }, brand,
          !status.host?.pairingHostOnly && button(l('连接其他电脑 ↗', 'Connect to a computer ↗'), () => void enterDevices(), busy, 'xaPrimary')),
        h('nav', null, tabs.map(([key, label]) => h('button', { type: 'button', key, 'aria-pressed': tab === key, onClick: () => setTab(key) }, label))),
        errorBox(error),
        h('section', { hidden: tab !== 'devices' },
          h('div', { className: 'xaRow xaMachine' }, icon(), h('h2', null, name), state(!!status.host?.online),
            status.hostAuthorizationAvailable && h('label', { className: 'xaSwitch' }, l('允许其他设备连接', 'Allow other devices to connect'),
              h('input', { type: 'checkbox', role: 'switch', checked: !!status.host?.authorized, disabled: busy,
                onChange: (e: Event) => void invoke('host.authorization.set', { enabled: (e.target as HTMLInputElement).checked }) }))),
          h('h3', null, l('已连接设备', 'Connected devices') + ' · ' + clients.length),
          clients.length ? clients.map(d => h('div', { className: 'xaClient', key: d.deviceId }, icon(/android|ios|iphone|ipad/i.test(d.platform ?? '')), h('span', null, d.name), state(true, d.mode ?? t('connected')))) :
            h('p', null, l('暂无设备连接本机', 'No devices connected')),
          h(DeviceManagement, { control: call, t, busy, localDeviceIds: [status.host?.deviceId, status.deviceId].filter(id => !!id),
            onConnect: status.host?.pairingHostOnly ? undefined : enterDevices, onDevicesChanged: () => setRosterVersion(v => v + 1) }),
          h('footer', null, guide, updateButton)),
        h('section', { hidden: tab !== 'notifications' }, h(PhoneNotificationSettings, { control: call, t, rosterVersion })),
        h('section', { hidden: tab !== 'settings' },
          h('div', { className: 'xaRow xaMachine' }, l('账号', 'Account'), account?.account ?? status.host?.account ?? t('connected'),
            button(l('退出登录', 'Sign out'), () => void invoke('settings.logout'), busy)),
          h('div', { className: 'xaRow xaMachine' }, t('serverUrl'), status.serverUrl),
          updateButton && h('div', { className: 'xaRow xaMachine' }, l('插件更新', 'Plugin update'), updateInfo?.currentVersion, updateButton),
          status.mode === 'remote' && button(l('退出旧版远程模式', 'Leave remote desktop mode'), () => { void call('mode.set', { mode: 'local' }).then(() => window.location.reload(), e => setError(reason(e))) })))))
  }
}
