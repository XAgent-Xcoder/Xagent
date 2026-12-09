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
    const load = React.useCallback(async (): Promise<void> => {
      try {
        setDevices(await props.control<AccountDevice[]>('host.account.device.list'))
        setError(undefined)
      } catch (reason) {
        // The Host is not the management surface, or the Server was unreachable; the roster is
        // unavailable, not empty — an empty list means "no other devices", a failure means the
        // Server rejected the request.
        setDevices(undefined)
        setError(reason instanceof Error ? reason.message : undefined)
      }
    }, [props.control])
    React.useEffect(() => { void load() }, [load])
    const renameDevice = React.useCallback(async (device: AccountDevice): Promise<void> => {
      const name = window.prompt(props.t('renameDevicePrompt', { name: device.name }), device.name)
      if (name === null || name.trim() === '' || name === device.name) return
      setRenaming(device.deviceId)
      try {
        await props.control('host.account.device.rename', { deviceId: device.deviceId, name: name.trim() })
        await load()
        await props.onDevicesChanged?.()
      } finally { setRenaming(undefined) }
    }, [props.control, props.t, load, props.onDevicesChanged])
    const removeDevice = React.useCallback(async (device: AccountDevice): Promise<void> => {
      if (!window.confirm(props.t('removeDeviceConfirm', { name: device.name }))) return
      setRenaming(device.deviceId)
      try {
        await props.control('host.account.device.remove', { deviceId: device.deviceId })
        await load()
        await props.onDevicesChanged?.()
      } finally { setRenaming(undefined) }
    }, [props.control, props.t, load, props.onDevicesChanged])
    return React.createElement('section', { className: 'xcodexRemoteDeviceManagement', 'aria-label': props.t('deviceManagement') },
      React.createElement('h3', null, props.t('deviceManagement')),
      React.createElement('ul', { className: 'xcodexRemoteDeviceList' },
        (devices ?? []).map(device => {
          const isLocal = device.deviceId === props.localDeviceId
          const identity = React.createElement('div', { className: 'xcodexRemoteDeviceIdentity' },
            React.createElement('span', { className: `xcodexRemoteDeviceDot${device.online ? ' isOnline' : ''}` }, ''),
            React.createElement('strong', null, device.name),
            isLocal ? React.createElement('em', null, props.t('thisDevice')) : null,
            React.createElement('small', null,
              `${formatPlatform(device.platform)} · ${device.online ? props.t('online') : props.t('offline')}` +
              (device.lastSeenAt !== undefined && !device.online ? ` · ${props.t('lastActive', { time: formatLocalTime(device.lastSeenAt) })}` : '')))
          const actions = isLocal ? null : React.createElement('div', { className: 'xcodexRemoteDeviceActions' },
            React.createElement('button', { type: 'button', disabled: props.busy || renaming === device.deviceId, onClick: () => void renameDevice(device) }, props.t('rename')),
            React.createElement('button', { type: 'button', disabled: props.busy || renaming === device.deviceId, className: 'isDanger', onClick: () => void removeDevice(device) }, props.t('removeDevice')))
          return React.createElement('li', { key: device.deviceId, className: 'xcodexRemoteDeviceRow' }, identity, actions)
        }),
        devices === undefined && error === undefined
          ? React.createElement('li', { className: 'xcodexRemoteDeviceEmpty' }, props.t('deviceListLoading')) : null,
        error !== undefined ? React.createElement('li', { className: 'xcodexRemoteDeviceEmpty', role: 'alert' }, error) : null,
        devices !== undefined && error === undefined && devices.length === 0
          ? React.createElement('li', { className: 'xcodexRemoteDeviceEmpty' }, props.t('noDevices')) : null))
  }
}
