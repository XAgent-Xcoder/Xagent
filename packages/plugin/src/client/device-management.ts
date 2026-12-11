import type { ClientReact } from './types.js'
import type { Translate } from '../client-locale.js'
import type { AccountDevice } from './types.js'
import { groupAccountDevices, type DeviceGroup } from './device-roster.js'
import { connectionErrorMessage, formatLocalTime, formatPlatform, messageOf } from './presentation.js'

/**
 * The account's device roster — computers and phones, online or offline — with rename and removal
 * for every device but this machine's own. Self-contained so the same panel can render in the
 * main Remote page and in the settings page without duplicating the roster fetch.
 */
export function createDeviceManagement(React: ClientReact) {
  return function DeviceManagement(props: {
    control: <T>(endpoint: string, payload?: unknown) => Promise<T>
    t: Translate
    busy?: boolean
    /** This machine's own identities: the one others connect to and the one it connects with. */
    localDeviceIds?: readonly string[]
    onDevicesChanged?: () => void | Promise<void>
  }) {
    const [devices, setDevices] = React.useState<AccountDevice[] | undefined>(undefined)
    const [error, setError] = React.useState<string | undefined>(undefined)
    const [renaming, setRenaming] = React.useState<string | undefined>(undefined)
    // The devices a failed action still has to reach, so a retry sends only what is left.
    const [pendingAction, setPendingAction] = React.useState<{ kind: 'rename' | 'remove'; key: string; deviceIds: string[]; name?: string } | undefined>(undefined)
    const [actionError, setActionError] = React.useState<string | undefined>(undefined)
    const [refreshing, setRefreshing] = React.useState(false)
    const describe = (reason: unknown): string => {
      const code = typeof reason === 'object' && reason !== null && 'code' in reason ? (reason as { code: unknown }).code : undefined
      return typeof code === 'string' ? connectionErrorMessage(code, props.t) : messageOf(reason, props.t)
    }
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
        setError(describe(reason))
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
    const groups = groupAccountDevices(devices ?? [], props.localDeviceIds ?? [])
    // Devices sharing a display name are told apart by the last four characters of a device ID.
    // A name used by only one device keeps its plain label, so the suffix never appears without a reason.
    const nameCounts = new Map<string, number>()
    for (const group of groups) nameCounts.set(group.name, (nameCounts.get(group.name) ?? 0) + 1)
    const displayName = (group: DeviceGroup): string =>
      (nameCounts.get(group.name) ?? 0) > 1 ? `${group.name}（…${group.deviceIds[0]!.slice(-4)}）` : group.name
    const runAction = async (action: { kind: 'rename' | 'remove'; key: string; deviceIds: string[]; name?: string }): Promise<void> => {
      setRenaming(action.key)
      setActionError(undefined)
      const remaining = [...action.deviceIds]
      try {
        while (remaining.length > 0) {
          const deviceId = remaining[0]!
          if (action.kind === 'rename') {
            await props.control('host.account.device.rename', { deviceId, name: action.name })
          } else {
            await props.control('host.account.device.remove', { deviceId })
          }
          remaining.shift()
        }
        setPendingAction(undefined)
        await load()
        await props.onDevicesChanged?.()
      } catch (reason) {
        // Keep what is left of the action so the retry button re-sends it; the roster is left
        // untouched, so a failed rename or removal is never presented as already done.
        setPendingAction({ ...action, deviceIds: remaining })
        setActionError(props.t('deviceActionFailed', { error: describe(reason) }))
      } finally { setRenaming(undefined) }
    }
    const renameDevice = (group: DeviceGroup): void => {
      const name = window.prompt(props.t('renameDevicePrompt', { name: displayName(group) }), group.name)
      if (name === null || name.trim() === '' || name === group.name) return
      const action = { kind: 'rename' as const, key: group.key, deviceIds: [...group.deviceIds], name: name.trim() }
      setPendingAction(action)
      void runAction(action)
    }
    const removeDevice = (group: DeviceGroup): void => {
      if (!window.confirm(props.t('removeDeviceConfirm', { name: displayName(group) }))) return
      const action = { kind: 'remove' as const, key: group.key, deviceIds: [...group.deviceIds] }
      setPendingAction(action)
      void runAction(action)
    }
    return React.createElement('section', { className: 'xcodexRemoteDeviceManagement', 'aria-label': props.t('deviceManagement') },
      React.createElement('h3', null, props.t('deviceManagement'),
        React.createElement('button', { type: 'button', className: 'xcodexRemoteDeviceRefresh', disabled: refreshing, onClick: () => void load() }, props.t('refreshDevices'))),
      React.createElement('ul', { className: 'xcodexRemoteDeviceList' },
        groups.map(group => {
          const identity = React.createElement('div', { className: 'xcodexRemoteDeviceIdentity' },
            React.createElement('span', { className: `xcodexRemoteDeviceDot${group.online ? ' isOnline' : ''}` }, ''),
            React.createElement('strong', null, displayName(group)),
            group.local ? React.createElement('em', null, props.t('thisDevice')) : null,
            React.createElement('small', null,
              `${formatPlatform(group.platform)} · ${group.online ? props.t('online') : props.t('offline')}` +
              (group.lastSeenAt !== undefined && !group.online ? ` · ${props.t('lastActive', { time: formatLocalTime(group.lastSeenAt) })}` : '')))
          const pending = pendingAction?.key === group.key ? pendingAction : undefined
          const inFlight = pending !== undefined && renaming === group.key
          const failed = pending !== undefined && renaming !== group.key
          const actions = group.local ? null : React.createElement('div', { className: 'xcodexRemoteDeviceActions' },
            inFlight
              ? [React.createElement('button', { key: 'rename', type: 'button', disabled: true }, props.t('rename')),
                React.createElement('button', { key: 'remove', type: 'button', disabled: true, className: 'isDanger' }, props.t('removeDevice'))]
              : failed
                ? React.createElement('button', { type: 'button', disabled: props.busy, onClick: () => void runAction(pending) }, props.t('deviceActionRetry'))
                : [React.createElement('button', { key: 'rename', type: 'button', disabled: props.busy || renaming === group.key, onClick: () => renameDevice(group) }, props.t('rename')),
                  React.createElement('button', { key: 'remove', type: 'button', disabled: props.busy || renaming === group.key, className: 'isDanger', onClick: () => removeDevice(group) }, props.t('removeDevice'))])
          const rowError = failed && actionError !== undefined
            ? React.createElement('li', { key: `error-${group.key}`, className: 'xcodexRemoteError', role: 'alert', style: { padding: '8px 14px', margin: 0 } }, actionError)
            : null
          return [React.createElement('li', { key: group.key, className: 'xcodexRemoteDeviceRow' }, identity, actions), rowError]
        }).flat(),
        devices === undefined && error === undefined
          ? React.createElement('li', { className: 'xcodexRemoteDeviceEmpty' }, props.t('deviceListLoading')) : null,
        error !== undefined ? React.createElement('li', { className: 'xcodexRemoteDeviceEmpty', role: 'alert' }, error) : null,
        devices !== undefined && error === undefined && groups.length === 0
          ? React.createElement('li', { className: 'xcodexRemoteDeviceEmpty' }, props.t('noDevices')) : null))
  }
}
