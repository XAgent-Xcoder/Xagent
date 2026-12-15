import { expect, it } from 'vitest'
import { en, zh } from '../src/client-locale.js'
import { renderHostIdentity } from '../src/client/settings.js'
import type { ClientReact, RemoteStatus } from '../src/client/types.js'

const react = { createElement: (_tag: string, _props: unknown, ...children: unknown[]) => children }
const host = { deviceId: 'host-id', configured: true, online: true, reconnecting: false, authorized: true, accountRequired: false } as NonNullable<RemoteStatus['host']>
function render(fingerprint?: string, locale = zh) {
  return JSON.stringify(renderHostIdentity(react as unknown as ClientReact, key => locale[key], 'Mac', { ...host, fingerprint }))
}
it('labels the local host fingerprint separately from its device ID', () => {
  for (const [locale, label] of [[zh, '本机公钥指纹'], [en, 'Local host key fingerprint']] as const) {
    const text = render('630D CD29 66C4', locale)
    expect(text).toContain('host-id')
    expect(text).toContain(label)
    expect(text).toContain('630D CD29 66C4')
  }
})
it('omits the fingerprint row for legacy or malformed status', () => {
  for (const value of [undefined, 'host-id', '630D CD29 66C4 extra', '']) {
    expect(render(value)).not.toContain('本机公钥指纹')
    expect(render(value)).toContain('host-id')
  }
})
