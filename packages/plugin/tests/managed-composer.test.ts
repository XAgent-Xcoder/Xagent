import { describe, expect, it, vi } from 'vitest'
import { installManagedComposer, managedComposerSelector } from '../src/client/managed-composer/index.js'
import { createManagedAgentUi, type ManagedAgentUiContext } from '../src/client/managed-agent.js'
import type { ClientReact } from '../src/client/types.js'

type Node = { type: unknown; props: Record<string, any>; children: unknown[] }
function harness() {
  const values: any[] = [], deps: unknown[][] = [], effects: Array<() => void> = []
  let index = 0
  const React = {
    createElement: (type: unknown, props: Record<string, unknown> | null, ...children: unknown[]) => ({ type, props: props ?? {}, children }),
    useState(initial: unknown) {
      const i = index++
      if (!(i in values)) values[i] = typeof initial === 'function' ? initial() : initial
      return [values[i], (next: any) => { values[i] = typeof next === 'function' ? next(values[i]) : next }]
    },
    useRef(initial: unknown) { const i = index++; return values[i] ??= { current: initial } },
    useEffect(effect: () => void, next: unknown[]) {
      const i = index++
      if (!deps[i] || next.some((value, n) => value !== deps[i][n])) { deps[i] = next; effects.push(effect) }
    },
  } as unknown as ClientReact
  return { React, render(component: () => unknown) { index = 0; const result = component(); effects.splice(0).forEach(effect => effect()); return result } }
}
function nodes(root: unknown): Node[] {
  if (!root || typeof root !== 'object' || !('children' in root)) return []
  const node = root as Node
  return [node, ...node.children.flatMap(nodes)]
}

/** Minimal chain-slot service double: records the registration and the inject name. */
function slotService() {
  const injections: Array<{ name: string; factory: () => unknown }> = []
  const registrations: Array<{ options: Record<string, any>; component: any; disposed: boolean }> = []
  const slots = {
    inject(name: string, factory: () => unknown) { injections.push({ name, factory }) },
    register(options: Record<string, any>, component: unknown) {
      const entry = { options, component, disposed: false }
      registrations.push(entry)
      return () => { entry.disposed = true }
    },
  }
  return { slots, injections, registrations }
}

describe('managed composer slot', () => {
  it('matches managed sessions with a sessionId and declines every other session', () => {
    const managed = new Set(['managed-1'])
    const isManaged = (id: string) => managed.has(id)
    expect(managedComposerSelector({ sessionId: 'managed-1' }, isManaged)).toEqual({ sessionId: 'managed-1' })
    // Native sessions must fall through to DSH's own composer.
    expect(managedComposerSelector({ sessionId: 'native-1' }, isManaged)).toBeNull()
    expect(managedComposerSelector({ sessionId: '' }, isManaged)).toBeNull()
    expect(managedComposerSelector({ sessionId: undefined }, isManaged)).toBeNull()
    expect(managedComposerSelector({}, isManaged)).toBeNull()
    expect(managedComposerSelector({ sessionId: 42 }, isManaged)).toBeNull()
  })

  it('is pure: repeated calls agree and never consult or mutate outside state', () => {
    const isManaged = vi.fn((id: string) => id === 'managed-1')
    const owner = { sessionId: 'native-1' }
    expect(managedComposerSelector(owner, isManaged)).toBeNull()
    expect(managedComposerSelector(owner, isManaged)).toBeNull()
    expect(managedComposerSelector({ sessionId: 'managed-1' }, isManaged)).toEqual({ sessionId: 'managed-1' })
    expect(owner).toEqual({ sessionId: 'native-1' })
  })

  it('registers one chain entry on conversation.composer with a selector that declines native sessions', () => {
    const service = slotService()
    const { React } = harness()
    const isManaged = (id: string) => id === 'managed-1'
    const dispose = installManagedComposer(React, { slots: service.slots }, { isManaged })
    expect(service.injections.map(item => item.name)).toEqual(['conversation.composer'])
    for (const factory of service.injections.map(item => item.factory)) factory()
    expect(service.registrations).toHaveLength(1)
    const { options } = service.registrations[0]!
    expect(options.name).toBe('conversation.composer')
    expect(typeof options.select).toBe('function')
    expect(options.select({ sessionId: 'managed-1', session: {}, pendingInteraction: undefined })).toEqual({ sessionId: 'managed-1' })
    expect(options.select({ sessionId: 'native-1', session: {}, pendingInteraction: undefined })).toBeNull()
    dispose()
    expect(service.registrations[0]!.disposed).toBe(true)
  })

  it('registers behind every DSH composer panel so an approval or question keeps the composer', () => {
    // The chain elects the lowest priority first. DSH's own entries use -10 (subagent read-only),
    // -1 (application approval), 0 (questions) and 1 (approval). The plugin composer must sit after
    // all of them, or a managed session's approval panel would never be shown.
    const service = slotService()
    const { React } = harness()
    installManagedComposer(React, { slots: service.slots }, { isManaged: () => true })
    for (const factory of service.injections.map(item => item.factory)) factory()
    const priority = (service.registrations[0]!.options as { priority?: number }).priority
    expect(typeof priority).toBe('number')
    expect(priority!).toBeGreaterThan(1)
  })

  it('renders a placeholder container carrying the test id and the current sessionId', () => {
    const service = slotService()
    const h = harness()
    installManagedComposer(h.React, { slots: service.slots }, { isManaged: id => id === 'managed-1', chinese: true })
    service.injections[0]!.factory()
    const { component, options } = service.registrations[0]!
    const matched = options.select({ sessionId: 'managed-1' })
    const root = h.render(() => component({ ...matched, sessionId: 'managed-1' }))
    const container = nodes(root).find(node => node.props['data-testid'] === 'managed-composer')
    expect(container, 'placeholder container').toBeDefined()
    expect(container!.props['data-session-id']).toBe('managed-1')
    expect(nodes(root).some(node => node.children.includes('托管会话输入框'))).toBe(true)
  })

  it('unregisters even when the slot factory runs after the disposer was requested', () => {
    const service = slotService()
    const { React } = harness()
    const dispose = installManagedComposer(React, { slots: service.slots }, { isManaged: () => false })
    // Nothing registered yet: the host has not run the factory.
    expect(service.registrations).toHaveLength(0)
    dispose()
    service.injections[0]!.factory()
    expect(service.registrations).toHaveLength(1)
    expect(service.registrations[0]!.disposed).toBe(true)
  })

  it('renders English when the active locale is not Chinese', () => {
    const service = slotService()
    const { React } = harness()
    installManagedComposer(React, { slots: service.slots }, { isManaged: () => true, chinese: false })
    service.injections[0]!.factory()
    const root = harness().render(() => service.registrations[0]!.component({ sessionId: 's' }))
    expect(nodes(root).some(node => node.children.includes('Managed session composer'))).toBe(true)
    expect(nodes(root).some(node => node.children.includes('托管会话输入框'))).toBe(false)
  })
})

describe('managed session identity shared with the composer', () => {
  const flush = () => new Promise<void>(resolve => setImmediate(resolve))
  function fixture(rows: Record<string, any>, catalog: unknown[] = []) {
    const call = vi.fn(async (endpoint: string) => endpoint === 'managedAgent/catalog' ? { items: catalog } : { items: [] })
    const ctx: ManagedAgentUiContext = {
      sessions: { list: { getSnapshot: () => ({ byId: rows }), subscribe: () => () => {} }, refresh: vi.fn(async () => {}) },
      workspaces: { list: { getSnapshot: () => ({ items: [] }), subscribe: () => () => {} } },
      call, open: vi.fn(), chinese: false,
    }
    const h = harness(), ui = createManagedAgentUi(h.React, ctx)
    return { ui, call, renderLogo: (sessionId: string) => h.render(() => ui.SessionLogo({ sessionId })) }
  }
  it('reads the Host-written projection first and never needs a catalog request', () => {
    const f = fixture({ S: { id: 'S', projections: { values: { managedAgent: { agentId: 'claude' } } } } })
    expect(f.ui.isManaged('S')).toBe(true)
    expect(f.ui.isManaged('unknown')).toBe(false)
    expect(f.call).not.toHaveBeenCalled()
  })
  it('falls back to the catalog that SessionLogo already loads, without adding a request', async () => {
    const f = fixture({ S: { id: 'S' }, N: { id: 'N' } }, [{ sessionId: 'S', agentId: 'codex' }])
    // SessionLogo's subscription is what triggers the catalog fetch; the composer reuses its result.
    expect(f.renderLogo('S')).toBeNull()
    await flush()
    expect(f.call.mock.calls.filter(([endpoint]) => endpoint === 'managedAgent/catalog')).toHaveLength(1)
    expect(f.ui.isManaged('S')).toBe(true)
    expect(f.ui.isManaged('N')).toBe(false)
    expect(f.call).toHaveBeenCalledTimes(1)
  })
  it('treats native DSH identities as not managed', () => {
    const f = fixture({ A: { id: 'A', projections: { values: { managedAgent: { agentId: 'dsh' } } } }, B: { id: 'B', projections: { values: { managedAgent: { agentId: 'deepseek' } } } } })
    expect(f.ui.isManaged('A')).toBe(false)
    expect(f.ui.isManaged('B')).toBe(false)
  })
})