import type { ClientReact } from './types.js'
import type { Translate } from '../client-locale.js'
import type { AccountDevice } from './types.js'
import { formatLocalTime, formatPlatform } from './presentation.js'

/**
 * The account's device roster — hosts and phones, online or offline — with rename and removal
 * for every device but the caller's own. Self-contained so the same panel can render in the
 * main Remote page and in the settings page without duplicating the roster fetch.
 */
export function createDeviceManagement(React: ClientReact) {
  return function DeviceManagement(props: {
    control: <T>(endpoint: string, payload?: unknown) => Promise<T>
    t: Translate
    busy?: boolean
    localDeviceId?: string
    onDevicesChanged?: () => void | Promise<void>
  }) {
    const [devices, setDevices] = React.useState<AccountDevice[] | undefined>(undefined)
    const [error, setError] = React.useState<string | undefined>(undefined)
    const [renaming, setRenaming] = React.useState<string | undefined>(undefined)
    const [pendingAction, setPendingAction] = React.useState<{ kind: 'rename' | 'remove'; deviceId: string; name?: string } | undefined>(undefined)
    const [actionError, setActionError] = React.useState<string | undefined>(undefined)
    const [refreshing, setRefreshing] = React.useState(false)
    const load = React.useCallback(async (): Promise<void> => {
      setRefreshing(true)
      try {
        setDevices(await props.control<AccountDevice[]>('host.account.device.list'))
        setError(undefined)
      } catch (reason) {
        // The Host is not the management surface, or the Server was unreachable; the roster is
        // unavailable, not empty — an empty list means "no other devices", a failure means the
        // Server rejected the request.
        setDevices(undefined)
        setError(reason instanceof Error ? reason.message : undefined)
      } finally { setRefreshing(false) }
    }, [props.control])
    React.useEffect(() => { void load() }, [load])
    // A phone that signed out, was removed elsewhere, or joined the account changes the roster
    // while this page is open; re-read it when the user comes back to the window.
    React.useEffect(() => {
      const refresh = (): void => { void load() }
      const onVisible = (): void => { if (document.visibilityState === 'visible') refresh() }
      window.addEventListener('focus', refresh)
      document.addEventListener('visibilitychange', onVisible)
      return () => { window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', onVisible) }
    }, [load])
    // Devices sharing a display name are told apart by the last four characters of the device ID.
    // A name used by only one device keeps its plain label, so the suffix never appears without a reason.
    const nameCounts = new Map<string, number>()
    for (const device of devices ?? []) nameCounts.set(device.name, (nameCounts.get(device.name) ?? 0) + 1)
    const displayName = (device: AccountDevice): string =>
      (nameCounts.get(device.name) ?? 0) > 1 ? `${device.name}（…${device.deviceId.slice(-4)}）` : device.name
    const runAction = async (action: { kind: 'rename' | 'remove'; deviceId: string; name?: string }): Promise<void> => {
      setRenaming(action.deviceId)
      setActionError(undefined)
      try {
        if (action.kind === 'rename') {
          await props.control('host.account.device.rename', { deviceId: action.deviceId, name: action.name })
        } else {
          await props.control('host.account.device.remove', { deviceId: action.deviceId })
        }
        setPendingAction(undefined)
        await load()
        await props.onDevicesChanged?.()
      } catch (reason) {
        // Keep the pending action so the retry button re-sends the exact same request; the roster
        // is left untouched, so a failed rename or removal is never presented as already done.
        setPendingAction(action)
        setActionError(props.t('deviceActionFailed', { error: reason instanceof Error ? reason.message : String(reason) }))
      } finally { setRenaming(undefined) }
    }
    const renameDevice = (device: AccountDevice): void => {
      const name = window.prompt(props.t('renameDevicePrompt', { name: displayName(device) }), device.name)
      if (name === null || name.trim() === '' || name === device.name) return
      const action = { kind: 'rename' as const, deviceId: device.deviceId, name: name.trim() }
      setPendingAction(action)
      void runAction(action)
    }
    const removeDevice = (device: AccountDevice): void => {
      if (!window.confirm(props.t('removeDeviceConfirm', { name: displayName(device) }))) return
      const action = { kind: 'remove' as const, deviceId: device.deviceId }
      setPendingAction(action)
      void runAction(action)
    }
    return React.createElement('section', { className: 'xcodexRemoteDeviceManagement', 'aria-label': props.t('deviceManagement') },
      React.createElement('h3', null, props.t('deviceManagement'),
        React.createElement('button', { type: 'button', className: 'xcodexRemoteDeviceRefresh', disabled: refreshing, onClick: () => void load() }, props.t('refreshDevices'))),
      React.createElement('ul', { className: 'xcodexRemoteDeviceList' },
        (devices ?? []).map(device => {
          const isLocal = device.deviceId === props.localDeviceId
          const identity = React.createElement('div', { className: 'xcodexRemoteDeviceIdentity' },
            React.createElement('span', { className: `xcodexRemoteDeviceDot${device.online ? ' isOnline' : ''}` }, ''),
            React.createElement('strong', null, displayName(device)),
            isLocal ? React.createElement('em', null, props.t('thisDevice')) : null,
            React.createElement('small', null,
              `${formatPlatform(device.platform)} · ${device.online ? props.t('online') : props.t('offline')}` +
              (device.lastSeenAt !== undefined && !device.online ? ` · ${props.t('lastActive', { time: formatLocalTime(device.lastSeenAt) })}` : '')))
          const pending = pendingAction?.deviceId === device.deviceId ? pendingAction : undefined
          const inFlight = pending !== undefined && renaming === device.deviceId
          const failed = pending !== undefined && renaming !== device.deviceId
          const actions = isLocal ? null : React.createElement('div', { className: 'xcodexRemoteDeviceActions' },
            inFlight
              ? [React.createElement('button', { key: 'rename', type: 'button', disabled: true }, props.t('rename')),
                React.createElement('button', { key: 'remove', type: 'button', disabled: true, className: 'isDanger' }, props.t('removeDevice'))]
              : failed
                ? React.createElement('button', { type: 'button', disabled: props.busy, onClick: () => void runAction(pending) }, props.t('deviceActionRetry'))
                : [React.createElement('button', { key: 'rename', type: 'button', disabled: props.busy || renaming === device.deviceId, onClick: () => renameDevice(device) }, props.t('rename')),
                  React.createElement('button', { key: 'remove', type: 'button', disabled: props.busy || renaming === device.deviceId, className: 'isDanger', onClick: () => removeDevice(device) }, props.t('removeDevice'))])
          const rowError = failed && actionError !== undefined
            ? React.createElement('li', { key: `error-${device.deviceId}`, className: 'xcodexRemoteError', role: 'alert', style: { padding: '8px 14px', margin: 0 } }, actionError)
            : null
          return [React.createElement('li', { key: device.deviceId, className: 'xcodexRemoteDeviceRow' }, identity, actions), rowError]
        }).flat(),
        devices === undefined && error === undefined
          ? React.createElement('li', { className: 'xcodexRemoteDeviceEmpty' }, props.t('deviceListLoading')) : null,
        error !== undefined ? React.createElement('li', { className: 'xcodexRemoteDeviceEmpty', role: 'alert' }, error) : null,
        devices !== undefined && error === undefined && devices.length === 0
          ? React.createElement('li', { className: 'xcodexRemoteDeviceEmpty' }, props.t('noDevices')) : null))
  }
}
