import { describe, expect, it } from 'vitest'
import { groupAccountDevices, isPhone } from '../src/client/device-roster.js'
import { formatPlatform } from '../src/client/presentation.js'

describe('device roster grouping', () => {
  it('tells the phone app apart from computers by its platform', () => {
    expect(isPhone('dsh-app-ios')).toBe(true)
    expect(isPhone('dsh-app-android')).toBe(true)
    expect(isPhone('win32')).toBe(false)
    expect(isPhone('darwin')).toBe(false)
  })

  it('merges the two identities of this machine into one local row named after the controlled one', () => {
    const groups = groupAccountDevices([
      { deviceId: 'client-id', name: 'MacBook-Air.local', platform: 'darwin', role: 'client', online: true },
      { deviceId: 'host-id', name: '我的 Mac', platform: 'darwin', role: 'host', online: false, lastSeenAt: 10 },
    ], ['host-id', 'client-id'])
    expect(groups).toHaveLength(1)
    expect(groups[0]).toMatchObject({ key: 'local', local: true, name: '我的 Mac', online: true, lastSeenAt: 10 })
    expect(groups[0]!.deviceIds).toEqual(['client-id', 'host-id'])
  })

  it('merges another computer identities of the same name and keeps every pair after a re-login', () => {
    const groups = groupAccountDevices([
      { deviceId: 'old-host', name: 'DESKTOP-01', platform: 'win32', role: 'host', online: false, lastSeenAt: 1 },
      { deviceId: 'old-client', name: 'DESKTOP-01', platform: 'win32', role: 'client', online: false, lastSeenAt: 2 },
      { deviceId: 'new-host', name: 'DESKTOP-01', platform: 'win32', role: 'host', online: true, lastSeenAt: 9 },
    ], ['mine'])
    expect(groups).toHaveLength(1)
    expect(groups[0]).toMatchObject({ key: 'computer:win32:DESKTOP-01', local: false, online: true, lastSeenAt: 9 })
    expect(groups[0]!.deviceIds).toEqual(['old-host', 'old-client', 'new-host'])
  })

  it('keeps computers of different names or platforms, and a desktop identity without a partner, as their own rows', () => {
    const groups = groupAccountDevices([
      { deviceId: 'a', name: 'Office', platform: 'linux', role: 'client', online: true },
      { deviceId: 'b', name: 'Office', platform: 'darwin', role: 'client', online: true },
      { deviceId: 'c', name: 'Laptop', platform: 'darwin', role: 'client', online: false },
    ], [])
    expect(groups.map(group => group.key)).toEqual(['computer:linux:Office', 'computer:darwin:Office', 'computer:darwin:Laptop'])
    expect(groups.every(group => !group.local)).toBe(true)
  })

  it('gives each phone its own row, however it is named', () => {
    const groups = groupAccountDevices([
      { deviceId: 'p1', name: 'Joseph', platform: 'dsh-app-ios', role: 'client', online: true },
      { deviceId: 'p2', name: 'Joseph', platform: 'dsh-app-android', role: 'client', online: false },
    ], [])
    expect(groups.map(group => group.key)).toEqual(['phone:p1', 'phone:p2'])
  })

  it('labels the phone app platforms like the computer ones', () => {
    expect(formatPlatform('dsh-app-ios')).toBe('iOS')
    expect(formatPlatform('dsh-app-android')).toBe('Android')
    expect(formatPlatform('win32')).toBe('Windows')
  })
})
