import type { AccountDevice } from './types.js'

/** Whether a device is the phone app. Phones report `dsh-app-ios` / `dsh-app-android`; computers report their OS. */
export function isPhone(platform: string): boolean {
  return platform.toLowerCase().startsWith('dsh-app')
}

/** One row of the device list: a phone, or every identity one computer has on the account. */
export interface DeviceGroup {
  key: string
  name: string
  platform: string
  online: boolean
  lastSeenAt?: number
  local: boolean
  deviceIds: string[]
}

/**
 * A computer signs in with two identities of the same name — one to be controlled, one to control
 * others — and each sign-in after a revoked identity adds a pair. Listing them as separate devices
 * showed every computer twice and let the user remove the identity this very plugin connects with.
 * This machine's identities are told apart by ID (their names can differ); another computer's are
 * merged by name, and a desktop identity with no partner keeps its own row so it can still be removed.
 */
export function groupAccountDevices(devices: readonly AccountDevice[], localDeviceIds: readonly string[]): DeviceGroup[] {
  const localIds = new Set(localDeviceIds)
  const groups = new Map<string, DeviceGroup>()
  for (const device of devices) {
    const local = localIds.has(device.deviceId)
    const key = local ? 'local' : isPhone(device.platform) ? `phone:${device.deviceId}` : `computer:${device.platform}:${device.name}`
    const group = groups.get(key)
    if (group === undefined) {
      groups.set(key, { key, name: device.name, platform: device.platform, online: device.online, ...(device.lastSeenAt === undefined ? {} : { lastSeenAt: device.lastSeenAt }), local, deviceIds: [device.deviceId] })
      continue
    }
    // The row takes the name of the identity that is controlled, which is the one other devices see.
    if (local && device.role === 'host') group.name = device.name
    group.online = group.online || device.online
    if (device.lastSeenAt !== undefined && (group.lastSeenAt === undefined || device.lastSeenAt > group.lastSeenAt)) group.lastSeenAt = device.lastSeenAt
    group.deviceIds.push(device.deviceId)
  }
  return [...groups.values()]
}
