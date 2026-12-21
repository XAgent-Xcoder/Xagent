import { describe, expect, it, vi } from 'vitest'
import { installManagedAgentGateway, mergeManagedWorkspaces, type ManagedAgentNativeBackend } from '../src/managed-agent-gateway.js'
import { AsyncValueQueue } from '../src/codex/virtual-contract.js'
import type { TypertGatewayLike, TypertRpcResult } from '../src/typert-gateway-contract.js'

const owner = () => ({ principal: { kind: 'owner' }, signal: new AbortController().signal })
const entries = [{ sessionId: 'managed:1', workspaceId: 'w1', agentId: 'codex', summary: { sessionId: 'managed:1' } }]
function backend(): ManagedAgentNativeBackend {
  return {
    ownsSession: id => id === 'managed:1', catalog: async () => entries, subscribeCatalog: () => () => {},
    invoke: vi.fn(async () => 'managed'), dispatch: vi.fn(async () => ({ ok: true as const, value: 'managed' })),
    open: vi.fn(async () => ({ async *[Symbol.asyncIterator]() {} })),
  }
}
describe('managed Agent native gateway authority', () => {
  it('declines managed blank reuse for native create through both entry points without mutating the draft', async () => {
    const agent = backend()
    let loaded = false
    agent.ownsSession = id => loaded && id === 'managed:1'
    agent.catalog = async () => { loaded = true; return entries }
    const native = vi.fn(async (_request: any) => 'new-native')
    const dispatch = vi.fn(async (..._args: any[]): Promise<TypertRpcResult> => ({ ok: true, value: 'new-native' }))
    const wire = { invoke: native, dispatchRpc: dispatch }
    const undo = installManagedAgentGateway(wire, agent)
    const peer = owner(), signal = new AbortController().signal
    const request = { sessionId: 'managed:1', workspaceId: 'w1', agentPreset: 'my-preset' }
    expect(await wire.invoke({ namespace: 'session', method: 'create', args: { request }, peer, signal })).toBe('new-native')
    expect(native).toHaveBeenCalledWith({ namespace: 'session', method: 'create', args: { request: { workspaceId: 'w1', agentPreset: 'my-preset' } }, peer, signal })
    loaded = false
    const extra = {}
    await wire.dispatchRpc('session/create', { args: request }, signal, peer, extra)
    expect(dispatch).toHaveBeenCalledWith('session/create', { args: { workspaceId: 'w1', agentPreset: 'my-preset' } }, signal, peer, extra)
    expect(request.sessionId).toBe('managed:1')
    expect(agent.invoke).not.toHaveBeenCalled()
    expect(agent.dispatch).not.toHaveBeenCalled()
    // Ordinary native draft reuse remains exactly as before.
    const nativeRequest = { ...request, sessionId: 'native-blank' }
    await wire.invoke({ namespace: 'session', method: 'create', args: nativeRequest, peer, signal })
    expect(native.mock.calls.at(-1)?.[0].args).toBe(nativeRequest)
    // The special case cannot bypass the managed owner gate.
    await expect(wire.invoke({ namespace: 'session', method: 'create', args: request, peer: undefined, signal })).rejects.toMatchObject({ code: 'remote-access/denied' })
    expect(await wire.dispatchRpc('session/create', { args: request }, signal, { principal: { kind: 'grant' }, signal })).toMatchObject({ ok: false, error: { code: 'remote-access/denied' } })
    undo()
  })

  it('resolves persisted membership before a phone resumes without listing after Host restart', async () => {
    const agent = backend()
    let loaded = false
    agent.ownsSession = id => loaded && id === 'managed:1'
    const catalog = vi.fn(async () => { loaded = true; return entries })
    agent.catalog = catalog
    const native = vi.fn(async (_request?: unknown) => 'native')
    const wire = { invoke: native, openWireStream: async (_endpoint: string, _payload: unknown, _uplink: unknown, _peer: unknown, _signal: AbortSignal) => ({ async *[Symbol.asyncIterator]() {} }) }
    const undo = installManagedAgentGateway(wire, agent)
    await wire.openWireStream('session/follow', { args: { sessionId: 'managed:1' } }, {}, owner(), new AbortController().signal)
    expect(agent.open).toHaveBeenCalledTimes(1)
    expect(catalog).toHaveBeenCalledTimes(1)
    loaded = false
    expect(await wire.invoke({ namespace: 'session', method: 'projections', args: { sessionId: 'managed:1' }, peer: owner() } as never)).toBe('managed')
    expect(native).not.toHaveBeenCalled()
    loaded = false; catalog.mockClear()
    await wire.invoke({ namespace: 'session', method: 'projections', args: { sessionId: 'managed:1' }, peer: { principal: { kind: 'guest' } } } as never)
    expect(catalog).not.toHaveBeenCalled()
    undo()
  })

  it('unions native and managed archive sets in snapshots and native mutations', async () => {
    const agent = backend()
    agent.catalog = async () => entries.map(entry => ({ ...entry, archived: true }))
    expect(mergeManagedWorkspaces({ items: [], archivedSessionIds: ['native'] }, await agent.catalog(new AbortController().signal))).toMatchObject({ archivedSessionIds: ['native', 'managed:1'] })
    const gateway = { invoke: vi.fn(async (_request: any): Promise<any> => ({ archivedSessionIds: ['native'] })) }
    const dispose = installManagedAgentGateway(gateway, agent)
    const result = await gateway.invoke({ namespace: 'workspace', method: 'archiveSession', args: { sessionId: 'native' }, peer: owner(), signal: new AbortController().signal } as any)
    expect(result).toEqual({ archivedSessionIds: ['native', 'managed:1'] })
    dispose()
  })

  it('merges registry membership only into its exact existing workspace without mutating native data', () => {
    const original = { items: [{ workspaceId: 'w1', sessionIds: ['dsh1'] }, { workspaceId: 'w2', sessionIds: ['dsh2'] }] }
    expect(mergeManagedWorkspaces(original, [...entries, { ...entries[0]!, sessionId: 'orphan', workspaceId: 'missing' }])).toEqual({ items: [
      { workspaceId: 'w1', sessionIds: ['dsh1', 'managed:1'] }, { workspaceId: 'w2', sessionIds: ['dsh2'] },
    ], archivedSessionIds: [] })
    expect(original.items[0]!.sessionIds).toEqual(['dsh1'])
  })
  it('preserves native dispatch peer and uplink while routing only registry-owned sessions', async () => {
    const agent = backend()
    const peer = owner()
    const invoke = vi.fn(async () => 'native')
    const dispatchRpc = vi.fn(async (): Promise<TypertRpcResult> => ({ ok: true, value: 'native' }))
    const gateway: TypertGatewayLike & { dispatchRpc: (...args: unknown[]) => Promise<TypertRpcResult> } = { invoke, dispatchRpc }
    const dispose = installManagedAgentGateway(gateway, agent)
    const signal = new AbortController().signal
    const payload = { args: { request: { sessionId: 'dsh1', content: [] } } }
    await gateway.dispatchRpc('session/prompt', payload, signal, peer)
    expect(dispatchRpc).toHaveBeenLastCalledWith('session/prompt', payload, signal, peer)
    expect(await gateway.invoke({ namespace: 'session', method: 'prompt', args: { request: { sessionId: 'managed:1' } }, peer })).toBe('managed')
    expect(await gateway.invoke({ namespace: 'session', method: 'prompt', args: { request: { sessionId: 'managed:spoof' } }, peer })).toBe('native')
    dispose()
    expect(gateway.invoke).toBe(invoke)
    expect(gateway.dispatchRpc).toBe(dispatchRpc)
  })
  it('merges list results without replacing native entries', async () => {
    const gateway = { invoke: async () => ({ items: [{ sessionId: 'dsh1' }] }) } as TypertGatewayLike
    const dispose = installManagedAgentGateway(gateway, backend())
    expect(await gateway.invoke({ namespace: 'session', method: 'list', args: {}, peer: owner() })).toEqual({ items: [{ sessionId: 'dsh1' }, { sessionId: 'managed:1' }] })
    dispose()
  })
  it('preserves rc1 carrier arity and refreshes managed membership with replace frames', async () => {
    const lifetime = new AbortController()
    const source = new AsyncValueQueue(lifetime.signal)
    let changed = () => {}
    const agent = backend()
    agent.subscribeCatalog = listener => { changed = listener; return () => {} }
    let received: unknown[] = []
    async function openWireStream(endpoint: string, payload: unknown, uplink: unknown, peer: unknown, signal: AbortSignal, control: unknown): Promise<AsyncIterable<unknown>> {
      received = [endpoint, payload, uplink, peer, signal, control]
      return source
    }
    const gateway: TypertGatewayLike & { openWireStream: typeof openWireStream } = { invoke: async () => undefined, openWireStream }
    const dispose = installManagedAgentGateway(gateway, agent)
    expect(gateway.openWireStream.length).toBe(6)
    const peer = owner(), uplink = {}, control = {}
    const result = await gateway.openWireStream('workspace/follow', { args: {} }, uplink, peer, lifetime.signal, control)
    source.push({ type: 'baseline', value: { items: [{ workspaceId: 'w1', sessionIds: ['dsh1'] }], archivedSessionIds: [], pinnedSessionIds: [] } })
    const iterator = result[Symbol.asyncIterator]()
    expect((await iterator.next()).value).toMatchObject({ type: 'baseline', value: { items: [{ sessionIds: ['dsh1', 'managed:1'] }] } })
    expect(received[2]).toBe(uplink)
    expect(received[3]).toBe(peer)
    expect(received[5]).toBe(control)
    agent.catalog = async () => entries.map(entry => ({ ...entry, archived: true }))
    source.push({ type: 'archived', archivedSessionIds: ['native-archived'] })
    expect((await iterator.next()).value).toEqual({ type: 'archived', archivedSessionIds: ['native-archived', 'managed:1'] })
    changed()
    expect((await iterator.next()).value).toMatchObject({ type: 'replace', value: { items: [{ sessionIds: ['dsh1', 'managed:1'] }] } })
    lifetime.abort()
    await iterator.return?.()
    dispose()
  })

  it('denies unknown or disposed peers and does not leak catalog to native grants', async () => {
    const agent = backend()
    const gateway: TypertGatewayLike = { invoke: async () => ({ items: [{ sessionId: 'dsh1' }] }) }
    const dispose = installManagedAgentGateway(gateway, agent)
    for (const peer of [undefined, { principal: { kind: 'grant' }, signal: new AbortController().signal }, { principal: { kind: 'owner' }, signal: AbortSignal.abort() }]) {
      await expect(gateway.invoke({ namespace: 'managedAgent', method: 'create', args: {}, peer })).rejects.toMatchObject({ code: 'remote-access/denied' })
      expect(await gateway.invoke({ namespace: 'session', method: 'list', args: {}, peer })).toEqual({ items: [{ sessionId: 'dsh1' }] })
    }
    expect(agent.invoke).not.toHaveBeenCalled()
    dispose()
  })

  it('merges owner global model catalog while preserving native default and native model definitions', async () => {
    const agent = backend()
    agent.managedModelCatalog = vi.fn(async () => ({ groups: [{ id: 'codex', models: [{ id: 'gpt-local' }] }], routableProviders: ['codex'], failures: [], default: { provider: 'codex', model: 'gpt-local' } }))
    const native = { default: { provider: 'dsh', model: 'native-default' }, groups: [{ id: 'dsh', models: [{ id: 'native-default' }] }], routableProviders: ['dsh'], failures: [{ id: 'offline', message: 'offline' }] }
    const gateway: TypertGatewayLike = { invoke: async () => native }
    const dispose = installManagedAgentGateway(gateway, agent)
    const result = await gateway.invoke({ namespace: 'session', method: 'modelCatalog', args: {}, peer: owner() }) as typeof native
    expect(result.default).toEqual(native.default)
    expect(result.groups).toEqual([...native.groups, { id: 'codex', models: [{ id: 'gpt-local' }] }])
    expect(result.routableProviders).toEqual(['dsh', 'codex'])
    expect(result.failures).toEqual(native.failures)
    expect(await gateway.invoke({ namespace: 'session', method: 'modelCatalog', args: {}, peer: { principal: { kind: 'grant' }, signal: new AbortController().signal } })).toBe(native)
    expect(agent.managedModelCatalog).toHaveBeenCalledTimes(1)
    expect(native.groups).toHaveLength(1)
    dispose()
  })
  it('offers usable managed catalog after native failure while exposing a safe failure indication', async () => {
    const agent = backend()
    const local = { groups: [{ id: 'codex', models: [{ id: 'gpt-local' }] }], routableProviders: ['codex'], failures: [], default: { provider: 'codex', model: 'gpt-local' } }
    agent.managedModelCatalog = vi.fn(async () => local)
    const failure = new Error('private-path-and-token-must-not-leak')
    const gateway: TypertGatewayLike & { dispatchRpc: (...args: any[]) => Promise<TypertRpcResult> } = {
      invoke: async () => { throw failure }, dispatchRpc: async () => ({ ok: false, error: { code: 'FAILED', message: failure.message, details: {} } }),
    }
    const dispose = installManagedAgentGateway(gateway, agent)
    const value = await gateway.invoke({ namespace: 'session', method: 'modelCatalog', args: {}, peer: owner() })
    expect(value).toMatchObject({ default: local.default, groups: local.groups, failures: [{ id: 'native' }] })
    expect(JSON.stringify(value)).not.toContain(failure.message)
    expect(await gateway.dispatchRpc('session/modelCatalog', { args: {} }, new AbortController().signal, owner())).toMatchObject({ ok: true, value: { groups: local.groups, failures: [{ id: 'native' }] } })
    // DSH 0.3 renamed the global selector catalog; the same merge must happen there.
    expect(await gateway.invoke({ namespace: 'models', method: 'catalog', args: {}, peer: owner() })).toMatchObject({ groups: local.groups, failures: [{ id: 'native' }] })
    expect(await gateway.dispatchRpc('models/catalog', { args: {} }, new AbortController().signal, owner())).toMatchObject({ ok: true, value: { groups: local.groups, failures: [{ id: 'native' }] } })
    agent.managedModelCatalog = async () => ({ groups: [], routableProviders: [], failures: [] })
    await expect(gateway.invoke({ namespace: 'session', method: 'modelCatalog', args: {}, peer: owner() })).rejects.toBe(failure)
    dispose()
  })
  it('notifies model refresh only when managed session membership changes and never replays pre-existing sessions on first refresh', async () => {
    const agent = backend()
    let current = [...entries], changed = () => {}, catalogCalls = 0
    agent.catalog = async () => { catalogCalls += 1; return current }
    agent.subscribeCatalog = callback => { changed = callback; return () => {} }
    const events: any[] = []
    const secondLifetime = new AbortController(), secondSource = new AsyncValueQueue(secondLifetime.signal)
    const wire = { invoke: async () => undefined, openWireStream: async (_endpoint: string, _payload: unknown, _uplink: unknown, _peer: unknown, _signal: AbortSignal) => secondSource as AsyncIterable<unknown> }
    const undo = installManagedAgentGateway(wire, agent)
    const mapped = await wire.openWireStream('$events', { args: {} }, {}, owner(), secondLifetime.signal)
    const collecting = (async () => { for await (const event of mapped) events.push(event) })()
    const settle = async () => {
      const target = catalogCalls + 1
      changed()
      await vi.waitFor(() => expect(catalogCalls).toBe(target))
      await new Promise(resolve => setTimeout(resolve, 0))
    }
    // Pre-existing sessions present at stream open are seeded as baseline: an unchanged
    // first catalog refresh must emit 0 frames (prevents relay RATE_LIMITED bursts).
    await settle()
    expect(events).toHaveLength(0)
    current = current.map(entry => ({ ...entry, summary: { ...entry.summary, running: true } }))
    await settle()
    await vi.waitFor(() => expect(events.filter(event => event.event === 'api-session/status').at(-1).args[1]).toBe(true))
    expect(events.filter(event => event.event === 'llm/models-updated')).toHaveLength(0)
    current = current.map(entry => ({ ...entry, summary: { ...entry.summary, running: false } }))
    await settle()
    await vi.waitFor(() => expect(events.filter(event => event.event === 'api-session/status').at(-1).args[1]).toBe(false))
    current = [...current, { ...entries[0]!, sessionId: 'managed:2', summary: { ...entries[0]!.summary, sessionId: 'managed:2' } }]
    await settle()
    await vi.waitFor(() => expect(events.filter(event => event.event === 'llm/models-updated')).toHaveLength(1))
    expect(events.filter(event => event.event === 'api-session/added' && event.args[0]?.sessionId === 'managed:2')).toHaveLength(1)
    expect(events.filter(event => event.event === 'api-session/added' && event.args[0]?.sessionId === 'managed:1')).toHaveLength(2)
    const beforeRepeated = events.length
    await settle()
    expect(events).toHaveLength(beforeRepeated)
    expect(events.filter(event => event.event === 'llm/models-updated')).toHaveLength(1)
    secondLifetime.abort(); await collecting; undo()
  })

  it('emits only the newly added session on first refresh when many sessions already exist at stream open', async () => {
    const agent = backend()
    const existing = Array.from({ length: 200 }, (_, i) => ({
      sessionId: `managed:${i}`,
      workspaceId: 'w1',
      agentId: i % 2 === 0 ? 'codex' : 'claude',
      summary: {
        sessionId: `managed:${i}`,
        updatedAt: 1000 + i,
        running: false,
        projections: { kind: 'sequenced', asOfSeq: 1, values: { sessionListMetadata: { blank: false, lastPromptAt: 1000 + i } } },
      },
    }))
    let current: any[] = [...existing], changed = () => {}, catalogCalls = 0
    agent.catalog = async () => { catalogCalls += 1; return current }
    agent.subscribeCatalog = callback => { changed = callback; return () => {} }
    const events: any[] = []
    const lifetime = new AbortController(), source = new AsyncValueQueue(lifetime.signal)
    const wire = { invoke: async () => undefined, openWireStream: async (_endpoint: string, _payload: unknown, _uplink: unknown, _peer: unknown, _signal: AbortSignal) => source as AsyncIterable<unknown> }
    const undo = installManagedAgentGateway(wire, agent)
    const mapped = await wire.openWireStream('$events', { args: {} }, {}, owner(), lifetime.signal)
    const collecting = (async () => { for await (const event of mapped) events.push(event) })()
    const created = {
      sessionId: 'managed:new',
      workspaceId: 'w1',
      agentId: 'codex',
      summary: { sessionId: 'managed:new', updatedAt: 5000, running: false, projections: { kind: 'sequenced', asOfSeq: 0, values: { sessionListMetadata: { blank: true, lastPromptAt: null } } } },
    }
    current = [...current, created]
    const target = catalogCalls + 1
    changed()
    await vi.waitFor(() => expect(catalogCalls).toBe(target))
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(events.filter(e => e.event === 'api-session/added').map(e => e.args[0].sessionId)).toEqual(['managed:new'])
    expect(events.filter(e => e.event === 'api-session/status')).toEqual([{ type: 'emit', event: 'api-session/status', args: ['managed:new', false] }])
    expect(events.filter(e => e.event === 'api-session/activity')).toHaveLength(0)
    expect(events.filter(e => e.event === 'llm/models-updated')).toHaveLength(1)
    lifetime.abort(); await collecting; undo()
  })

  it('uses fast ownsPersistedSession for native requests and skips catalog work on session/control streams', async () => {
    const agent = backend()
    const catalog = vi.fn(async () => entries)
    const ownsPersistedSession = vi.fn(async (id: string) => id === 'managed:1')
    agent.catalog = catalog
    agent.ownsPersistedSession = ownsPersistedSession
    let changed = () => {}
    agent.subscribeCatalog = callback => { changed = callback; return () => {} }
    const lifetime = new AbortController(), source = new AsyncValueQueue(lifetime.signal)
    const wire = {
      invoke: vi.fn(async (_request?: unknown) => 'native'),
      openWireStream: async (_endpoint: string, _payload: unknown, _uplink: unknown, _peer: unknown, _signal: AbortSignal) => source as AsyncIterable<unknown>,
    }
    const undo = installManagedAgentGateway(wire, agent)
    expect(await wire.invoke({ namespace: 'session', method: 'projections', args: { sessionId: 'native-1' }, peer: owner() } as never)).toBe('native')
    expect(ownsPersistedSession).toHaveBeenCalledWith('native-1', expect.any(AbortSignal))
    expect(catalog).not.toHaveBeenCalled()
    const control = await wire.openWireStream('session/control', { args: {} }, {}, owner(), lifetime.signal)
    changed()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(catalog).not.toHaveBeenCalled()
    const iterator = control[Symbol.asyncIterator]()
    lifetime.abort()
    await iterator.return?.()
    undo()
  })

  it('emits api-session/activity only for the session whose last user prompt advances, carrying the message time', async () => {
    const agent = backend()
    const summary = (updatedAt: number, lastPromptAt: number, running: boolean) => ({ sessionId: 'managed:1', updatedAt, running, projections: { kind: 'sequenced', asOfSeq: 1, values: { sessionListMetadata: { blank: false, lastPromptAt } } } })
    let current: any[] = []
    let changed = () => {}, catalogCalls = 0
    agent.catalog = async () => { catalogCalls += 1; return current }
    agent.subscribeCatalog = callback => { changed = callback; return () => {} }
    const events: any[] = []
    const lifetime = new AbortController(), source = new AsyncValueQueue(lifetime.signal)
    const wire = { invoke: async () => undefined, openWireStream: async (_endpoint: string, _payload: unknown, _uplink: unknown, _peer: unknown, _signal: AbortSignal) => source as AsyncIterable<unknown> }
    const undo = installManagedAgentGateway(wire, agent)
    const mapped = await wire.openWireStream('$events', { args: {} }, {}, owner(), lifetime.signal)
    const collecting = (async () => { for await (const event of mapped) events.push(event) })()
    const settle = async () => {
      const target = catalogCalls + 1
      changed()
      await vi.waitFor(() => expect(catalogCalls).toBe(target))
      await new Promise(resolve => setTimeout(resolve, 0))
    }
    // Auth hydration / blank session created after stream open: publishes added/status but no activity.
    current = [{ sessionId: 'managed:1', workspaceId: 'w1', agentId: 'codex', summary: summary(0, 0, false) }]
    await settle()
    await vi.waitFor(() => expect(events.some(event => event.event === 'api-session/added')).toBe(true))
    expect(events.filter(event => event.event === 'api-session/activity')).toHaveLength(0)
    // A phone message: store bumps updatedAt and lastPromptAt to the message time.
    const messageAt = 1765795200000
    current = current.map(entry => ({ ...entry, summary: summary(messageAt + 50, messageAt, true) }))
    await settle()
    await vi.waitFor(() => expect(events.filter(event => event.event === 'api-session/activity').length).toBe(1))
    expect(events.filter(event => event.event === 'api-session/activity').at(0).args).toEqual(['managed:1', messageAt])
    // Assistant replies and tool events keep advancing updatedAt but not lastPromptAt: no new activity.
    for (const replyAt of [messageAt + 2000, messageAt + 4000, messageAt + 6000]) {
      current = current.map(entry => ({ ...entry, summary: summary(replyAt, messageAt, replyAt < messageAt + 5000) }))
      await settle()
    }
    await vi.waitFor(() => expect(events.filter(event => event.event === 'api-session/status').map(event => event.args[1])).toEqual([false, true, false]))
    expect(events.filter(event => event.event === 'api-session/activity')).toHaveLength(1)
    // A second user message stamps again, with its own time.
    current = current.map(entry => ({ ...entry, summary: summary(messageAt + 8000, messageAt + 7000, true) }))
    await settle()
    await vi.waitFor(() => expect(events.filter(event => event.event === 'api-session/activity').length).toBe(2))
    expect(events.filter(event => event.event === 'api-session/activity').at(1).args).toEqual(['managed:1', messageAt + 7000])
    // A sibling session must never be re-stamped by managed:1's traffic.
    const sibling = { sessionId: 'managed:2', workspaceId: 'w2', agentId: 'claude', summary: { sessionId: 'managed:2', updatedAt: messageAt + 1, running: false, projections: { kind: 'sequenced', asOfSeq: 0, values: { sessionListMetadata: { blank: true, lastPromptAt: null } } } } }
    const managedAddedBeforeSibling = events.filter(event => event.event === 'api-session/added' && event.args[0]?.sessionId === 'managed:1').length
    current = [...current, sibling]
    await settle()
    await vi.waitFor(() => expect(events.filter(event => event.event === 'api-session/added' && event.args[0]?.sessionId === 'managed:2').length).toBe(1))
    expect(events.filter(event => event.event === 'api-session/added' && event.args[0]?.sessionId === 'managed:1')).toHaveLength(managedAddedBeforeSibling)
    expect(events.filter(event => event.event === 'api-session/activity')).toHaveLength(2)
    lifetime.abort(); await collecting; undo()
  })

  it('survives a transient catalog refresh error on $events without closing the live stream, while closing on auth change', async () => {
    const agent = backend()
    let current = [...entries], changed = () => {}, failTransient = false, failAuth = false
    agent.catalog = async () => {
      if (failAuth) throw new Error('MANAGED_AUTH_CHANGED')
      if (failTransient) throw new Error('workspace snapshot timed out')
      return current
    }
    agent.subscribeCatalog = callback => { changed = callback; return () => {} }
    const events: any[] = []
    const lifetime = new AbortController(), source = new AsyncValueQueue(lifetime.signal)
    const wire = { invoke: async () => undefined, openWireStream: async (_endpoint: string, _payload: unknown, _uplink: unknown, _peer: unknown, _signal: AbortSignal) => source as AsyncIterable<unknown> }
    const undo = installManagedAgentGateway(wire, agent)
    const mapped = await wire.openWireStream('$events', { args: {} }, {}, owner(), lifetime.signal)
    const collecting = (async () => { for await (const event of mapped) events.push(event) })()
    failTransient = true
    changed()
    await new Promise(resolve => setTimeout(resolve, 10))
    failTransient = false
    current = [...current, { ...entries[0]!, sessionId: 'managed:after-blip', summary: { ...entries[0]!.summary, sessionId: 'managed:after-blip' } }]
    changed()
    await vi.waitFor(() => expect(events.some(e => e.event === 'api-session/added' && e.args[0]?.sessionId === 'managed:after-blip')).toBe(true))
    // Auth change must still close the stream fail-closed.
    failAuth = true
    changed()
    await collecting
    undo()
  })
})
