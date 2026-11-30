import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { installManagedAgentGateway } from '../src/managed-agent-gateway.js'
import { TypertGatewaySwitch } from '../src/typert-gateway-switch.js'
import { ManagedSessionStore } from '../src/managed-session-store/index.js'
import { ManagedAgentBackend } from '../src/managed-agent-backend.js'
import { ManagedAgentRuntime } from '../src/managed-agents/runtime.js'
import { ManagedAgentRegistry } from '../src/managed-agents/registry.js'
import type { ManagedAgentAdapter, ManagedAgentEmit, ManagedAgentDispatch } from '../src/managed-agents/types.js'
import type { TypertRpcResult } from '../src/typert-gateway-contract.js'

const cleanups: (() => Promise<void>)[] = []
afterEach(async () => { for (const cleanup of cleanups.splice(0)) await cleanup() })
function fixture() {
  const directory = mkdtempSync(join(tmpdir(), 'managed-live-track-'))
  const store = ManagedSessionStore.open(directory)
  let emit: ManagedAgentEmit = () => {}
  let principal: { ownerId: string; hostId: string } | undefined = { ownerId: 'owner', hostId: 'host' }
  let workspaces = [{ workspaceId: 'a', path: '/project/a' }]
  let workspaceResolver = async (): Promise<typeof workspaces> => workspaces
  const send = vi.fn(async (): Promise<ManagedAgentDispatch> => ({ state: 'accepted', providerTurnId: 'turn-1' }))
  const open = vi.fn<ManagedAgentAdapter['open']>(async (input, callback) => {
    emit = callback
    return { providerSessionId: input.providerSessionId ?? 'provider-1', send, cancel: vi.fn(async () => {}), close: vi.fn(async () => {}), approve: vi.fn(async () => {}) }
  })
  const registry = new ManagedAgentRegistry([{ definition: { agent: 'codex', title: 'Codex', icon: 'codex', capabilities: {
    rewind: false, compact: false, threadGoal: false, contextUsage: false, imagePrompts: false, steering: 'queue', approvalEnforcement: 'provider',
  } }, adapter: { open } }])
  const runtime = new ManagedAgentRuntime(registry)
  const backend = new ManagedAgentBackend(store, runtime, () => principal, async () => workspaceResolver())
  cleanups.push(async () => { await backend.close(); rmSync(directory, { recursive: true, force: true }) })
  const create = async () => {
    const result = await backend.dispatch('managedAgent/create', { args: { workspaceId: 'a', operationId: 'create-a', agentId: 'codex' } }, new AbortController().signal)
    if (!result.ok) throw new Error(result.error.message)
    return result.value as { sessionId: string }
  }
  const prompt = async (sessionId: string, requestId = 'message-1') => {
    const result = await backend.dispatch('session/prompt', { args: { sessionId, requestId, content: [{ type: 'text', text: 'hello' }] } }, new AbortController().signal)
    if (!result.ok) throw new Error(result.error.message)
    return result.value
  }
  const track = async (sessionId: string, peer: unknown, body: Record<string, unknown> = {}) => {
    const result = await backend.dispatch('managedAgent/trackLiveActivity', { args: { sessionId, ...body } }, new AbortController().signal, peer)
    if (!result.ok) throw Object.assign(new Error(result.error.message), result.error)
    return result.value as any
  }
  const owner = (peerDeviceId?: string) => ({ principal: { kind: 'owner' }, signal: new AbortController().signal, ...(peerDeviceId === undefined ? {} : { peerDeviceId }) })
  return { backend, create, prompt, track, owner, emit: (event: Parameters<ManagedAgentEmit>[0]) => emit(event) }
}

describe('managedAgent/trackLiveActivity (protocol section 3.0)', () => {
  it('returns the run snapshot for the authenticated device and registers a permission, idempotently', async () => {
    const f = fixture()
    const registrar = vi.fn(async (_runRef: string, _deviceId: string) => {})
    f.backend.setLivePermissionRegistrar(registrar)
    const { sessionId } = await f.create()
    await f.prompt(sessionId)
    const peer = f.owner('ios-device-1')
    const first = await f.track(sessionId, peer, { deviceId: 'forged-body-device' })
    // The device id comes from the peer, never the request body: the forged body value is ignored.
    expect(registrar).toHaveBeenCalledTimes(1)
    expect(registrar.mock.calls[0]![0]).toBe(first.runRef)
    expect(registrar.mock.calls[0]![1]).toBe('ios-device-1')
    expect(registrar.mock.calls[0]![1]).not.toBe('forged-body-device')
    expect(first.state).toBe('running')
    expect(first.revision).toBe(1)
    expect(typeof first.runRef).toBe('string')
    expect(typeof first.occurredAt).toBe('number')
    expect(typeof first.sinceMs).toBe('number')
    // A repeat for the same device is idempotent: the same snapshot, registrar called again for the same pair.
    const second = await f.track(sessionId, peer)
    expect(second.runRef).toBe(first.runRef)
    expect(second.revision).toBe(first.revision)
    expect(registrar).toHaveBeenCalledTimes(2)
  })
  it('rejects a call whose peer carries no authenticated device identity', async () => {
    const f = fixture()
    f.backend.setLivePermissionRegistrar(vi.fn(async () => {}))
    const { sessionId } = await f.create()
    await f.prompt(sessionId)
    // A desktop/loopback owner peer has no stamped device id.
    await expect(f.track(sessionId, f.owner())).rejects.toThrow('MANAGED_DEVICE_IDENTITY_REQUIRED')
    // A grant (non-owner) peer is rejected earlier by the gateway; here the backend sees no device.
    await expect(f.track(sessionId, { principal: { kind: 'grant' }, signal: new AbortController().signal })).rejects.toThrow('MANAGED_DEVICE_IDENTITY_REQUIRED')
  })
  it('returns TURN_CHANGED when the run changes while registering the permission', async () => {
    const f = fixture()
    const { sessionId } = await f.create()
    await f.prompt(sessionId)
    const peer = f.owner('ios-device-1')
    // The track call parks on the registrar. Inside it the current turn ends and a new
    // turn (fresh runRef) starts, so when the registrar returns the flight sees a
    // different runRef and must yield TURN_CHANGED rather than a stale snapshot.
    f.backend.setLivePermissionRegistrar(async () => {
      f.emit({ type: 'turn-completed', status: 'completed' })
      await f.prompt(sessionId, 'message-2')
    })
    const flight = f.track(sessionId, peer)
    await expect(flight).rejects.toMatchObject({ code: 'TURN_CHANGED' })
  })
  it('keeps the run snapshot stable across the approval→running→done sequence', async () => {
    const f = fixture()
    const registrar = vi.fn(async () => {})
    f.backend.setLivePermissionRegistrar(registrar)
    const { sessionId } = await f.create()
    await f.prompt(sessionId)
    const peer = f.owner('ios-device-1')
    const running = await f.track(sessionId, peer)
    f.emit({ type: 'approval', requestId: 'ap-1', title: 'Codex', choices: ['allow-once', 'reject-once', 'cancel'], data: {} })
    const waiting = await f.track(sessionId, peer)
    expect(waiting.state).toBe('waiting_approval')
    expect(waiting.revision).toBe(running.revision + 1)
    expect(waiting.runRef).toBe(running.runRef)
    await f.backend.dispatch('$events/result', { args: { eventId: `managed-agent:${sessionId}:ap-1`, outcome: { kind: 'result', value: 'allowed-once' } } }, new AbortController().signal, peer)
    const resumed = await f.track(sessionId, peer)
    expect(resumed.state).toBe('running')
    f.emit({ type: 'turn-completed', status: 'completed' })
    // The Host must surface the dedicated protocol code (not a generic
    // `managed-agent/rejected`) so the iOS tracker untracks the card; the
    // message is human-readable and the code is the machine-readable contract.
    await expect(f.track(sessionId, peer)).rejects.toMatchObject({ code: 'MANAGED_TURN_NOT_ACTIVE' })
  })
  it('threads the authenticated peer through both gateway entry points to trackLiveActivity', async () => {
    const agent: any = {
      ownsSession: () => true,
      catalog: async () => [],
      subscribeCatalog: () => () => {},
      invoke: vi.fn(),
      dispatch: vi.fn(async (): Promise<TypertRpcResult> => ({ ok: true, value: { runRef: 'r1', state: 'running', revision: 1, occurredAt: 0, sinceMs: 0 } })),
    }
    const wire: any = {
      invoke: vi.fn(async () => 'native'),
      dispatchRpc: vi.fn(async (): Promise<TypertRpcResult> => ({ ok: true, value: 'native' })),
    }
    const undo = installManagedAgentGateway(wire, agent)
    const peer = fPeer()
    const request = { namespace: 'managedAgent', method: 'trackLiveActivity', args: { sessionId: 'managed:1' }, peer }
    await wire.invoke(request)
    expect(agent.invoke).toHaveBeenCalledWith(expect.objectContaining({ peer, method: 'trackLiveActivity' }))
    await wire.dispatchRpc('managedAgent/trackLiveActivity', { args: { sessionId: 'managed:1' } }, new AbortController().signal, peer)
    expect(agent.dispatch).toHaveBeenCalledWith('managedAgent/trackLiveActivity', { args: { sessionId: 'managed:1' } }, expect.any(AbortSignal), peer)
    undo()
    function fPeer() { return { principal: { kind: 'owner' }, signal: new AbortController().signal, peerDeviceId: 'ios-device-1' } }
  })
  it('carries the per-connection stamped peer through the real carrier, and a shared fallback peer when peerless', async () => {
    const agent: any = {
      ownsSession: () => true,
      catalog: async () => [],
      subscribeCatalog: () => () => {},
      invoke: vi.fn(),
      dispatch: vi.fn(async (): Promise<TypertRpcResult> => ({ ok: true, value: { runRef: 'r1', state: 'running', revision: 1, occurredAt: 0, sinceMs: 0 } })),
    }
    const native: any = {
      invoke: vi.fn(async () => 'native'),
      dispatchRpc: vi.fn(async (): Promise<TypertRpcResult> => ({ ok: true, value: 'native' })),
    }
    // Install the managed gateway on the native carrier first, so the switch's
    // localDispatch captures the already-wrapped dispatcher that threads the peer.
    const undo = installManagedAgentGateway(native, agent)
    const sharedFallback = { principal: { kind: 'owner' }, signal: new AbortController().signal } // no peerDeviceId
    const sw = new TypertGatewaySwitch(native, () => sharedFallback)
    const payload = { args: { sessionId: 'managed:1' } }
    const signal = new AbortController().signal
    // Per-connection face: service.ts stamps the authenticated device onto this peer.
    const stamped = { principal: { kind: 'owner' }, signal: new AbortController().signal, peerDeviceId: 'ios-device-1' }
    const perConnection = sw.local(stamped)
    await perConnection.dispatch('managedAgent/trackLiveActivity', payload, signal)
    expect(agent.dispatch).toHaveBeenCalledWith('managedAgent/trackLiveActivity', payload, expect.any(AbortSignal), stamped)
    // Peerless fallback face: the shared fallback peer carries no stamped device id, so the
    // resolver rejects it with MANAGED_DEVICE_IDENTITY_REQUIRED — it cannot prove which connection
    // the request came from, and during an A→B switch it must NOT resolve to the other phone.
    agent.dispatch.mockClear()
    const peerless = sw.local()
    await peerless.dispatch('managedAgent/trackLiveActivity', payload, signal)
    expect(agent.dispatch).toHaveBeenCalledWith('managedAgent/trackLiveActivity', payload, expect.any(AbortSignal), sharedFallback)
    expect((agent.dispatch.mock.calls[0]![3] as { peerDeviceId?: string }).peerDeviceId).toBeUndefined()
    undo()
  })
  it('rejects a peerless in-flight request so it cannot register a permission for another phone', async () => {
    const f = fixture()
    const registered: Array<[string, string]> = []
    f.backend.setLivePermissionRegistrar((runRef, deviceId) => { registered.push([runRef, deviceId]); return Promise.resolve() })
    const { sessionId } = await f.create()
    await f.prompt(sessionId)
    // Phone A's request is in flight through the peerless compatibility entry: the resolver sees
    // no connection-scoped stamp and must fail closed rather than resolve to "the online device
    // now" (phone B). No permission is registered for anyone.
    await expect(f.track(sessionId, undefined)).rejects.toThrow('MANAGED_DEVICE_IDENTITY_REQUIRED')
    expect(registered).toHaveLength(0)
    // A stamped peer for phone A still resolves to A and registers for A.
    await f.track(sessionId, f.owner('device-A'))
    expect(registered).toHaveLength(1)
    // The registrar received (runRef, deviceId); deviceId is A, not "the device currently online".
    expect(registered[0]![1]).toBe('device-A')
    expect(typeof registered[0]![0]).toBe('string')
  })
})
