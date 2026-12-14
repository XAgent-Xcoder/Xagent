import { afterEach, describe, expect, it, vi } from 'vitest'
import { createBrowserLogin } from '../src/client/browser-login.js'

import { createRemoteWorkspaceAction } from '../src/client/workspaces.js'
import type { ClientReact, PluginSettingsView } from '../src/client/types.js'

function createTestHarness() {
  let stateSlots: any[] = []
  let stateIndex = 0
  let prevDeps: any[][] = []
  let effectCleanups: (((() => void) | void))[] = []
  let effectIndex = 0

  const React: ClientReact = {
    Fragment: Symbol('Fragment'),
    createElement(type: any, props: any, ...children: any[]) {
      return { type, props: props || {}, children }
    },
    useEffect(effect: any, deps?: any[]) {
      const slot = effectIndex++
      const oldDeps = prevDeps[slot]
      const hasChanged = !oldDeps || !deps || deps.some((d, i) => !Object.is(d, oldDeps[i]))
      if (hasChanged) {
        if (typeof effectCleanups[slot] === 'function') {
          effectCleanups[slot]!()
        }
        prevDeps[slot] = deps || []
        effectCleanups[slot] = effect()
      }
    },
    useCallback(cb: any) { return cb },
    useMemo(factory: any) { return factory() },
    useRef(initial: any) {
      const slot = stateIndex++
      if (stateSlots[slot] === undefined) stateSlots[slot] = { current: initial }
      return stateSlots[slot]
    },
    useState(initial: any) {
      const slot = stateIndex++
      if (stateSlots[slot] === undefined) {
        stateSlots[slot] = typeof initial === 'function' ? initial() : initial
      }
      const setState = (val: any) => {
        stateSlots[slot] = typeof val === 'function' ? val(stateSlots[slot]) : val
      }
      return [stateSlots[slot], setState]
    },
    useSyncExternalStore(subscribe: any, getSnapshot: any) {
      return typeof getSnapshot === 'function' ? getSnapshot() : undefined
    },
  }

  const unmount = () => {
    for (const cleanup of effectCleanups) {
      if (typeof cleanup === 'function') cleanup()
    }
    effectCleanups = []
  }

  const resetRender = () => {
    stateIndex = 0
    effectIndex = 0
  }

  return { React, resetRender, unmount }
}

const findElement = (node: any, predicate: (n: any) => boolean): any => {
  if (!node || typeof node !== 'object') return null
  if (predicate(node)) return node
  if (node.children || Array.isArray(node)) {
    for (const child of Array.isArray(node) ? node : node.children) {
      const found = findElement(child, predicate)
      if (found) return found
    }
  }
  return null
}


afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
const t = ((key: string) => key) as any
function setup(control: any, onComplete = vi.fn(), hostOnly = false) {
  const h = createTestHarness(), Component = createBrowserLogin(h.React)
  const render = () => { h.resetRender(); return Component({ control, onComplete, t, hostOnly, serverUrl: 'https://agent.xcodex.vip' }) }
  return { ...h, render, onComplete }
}
it('starts browser login, opens external URL, and cancels pending flow on unmount', async () => {
  const open = vi.fn(() => null)
  vi.stubGlobal('window', { open })
  const control = vi.fn(async (method: string) => method.endsWith('start') ? { requestId: 'request', loginUrl: 'https://agent.xcodex.vip/app/remote#device_login=browser-proof', expiresAt: Date.now() + 600000 } : {})
  const h = setup(control)
  findElement(h.render(), n => n.type === 'button' && n.children.includes('browserLoginOpen')).props.onClick()
  await new Promise(r => setTimeout(r, 0))
  const tree = h.render()
  expect(open).toHaveBeenCalledWith('https://agent.xcodex.vip/app/remote#device_login=browser-proof', '_blank', 'noopener,noreferrer')
  const reopen = findElement(tree, n => n.type === 'a' && n.children.includes('browserReopen'))
  expect(reopen?.props.href).toBe('https://agent.xcodex.vip/app/remote#device_login=browser-proof')
  h.unmount()
  expect(control).toHaveBeenLastCalledWith('account.browser.cancel', { requestId: 'request' })
})
it('surfaces start errors and allows retrying browser login', async () => {
  const open = vi.fn(() => null)
  vi.stubGlobal('window', { open })
  const control = vi.fn()
    .mockRejectedValueOnce(Error('AUTH_UNAVAILABLE'))
    .mockResolvedValueOnce({ requestId: 'request-2', loginUrl: 'https://agent.xcodex.vip/app/remote#device_login=retry', expiresAt: Date.now() + 600000 })
  const h = setup(control)
  findElement(h.render(), n => n.type === 'button' && n.children.includes('browserLoginOpen')).props.onClick()
  await new Promise(r => setTimeout(r, 0))
  expect(findElement(h.render(), n => n.props.role === 'alert').children).toContain('AUTH_UNAVAILABLE')
  expect(h.onComplete).not.toHaveBeenCalled()
  findElement(h.render(), n => n.type === 'button' && n.children.includes('browserLoginOpen')).props.onClick()
  await new Promise(r => setTimeout(r, 0))
  expect(open).toHaveBeenCalledWith('https://agent.xcodex.vip/app/remote#device_login=retry', '_blank', 'noopener,noreferrer')
  h.unmount()
})
