import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { LiveActivityStateReport } from '@dsh-remote/protocol'
import { ManagedSessionStore } from '../src/managed-session-store/index.js'
import { ManagedAgentBackend } from '../src/managed-agent-backend.js'
import { ManagedAgentRuntime } from '../src/managed-agents/runtime.js'
import { ManagedAgentRegistry } from '../src/managed-agents/registry.js'
import type { ManagedAgentAdapter, ManagedAgentEmit, ManagedAgentDispatch } from '../src/managed-agents/types.js'

const cleanups: (() => Promise<void>)[] = []
afterEach(async () => { for (const cleanup of cleanups.splice(0)) await cleanup() })

function fixture() {
  const directory = mkdtempSync(join(tmpdir(), 'managed-initiator-'))
  const store = ManagedSessionStore.open(directory)
  let emit: ManagedAgentEmit = () => {}
  const principal = { ownerId: 'owner', hostId: 'host' }
  const workspaces = [{ workspaceId: 'a', path: '/project/a' }]
  const send = vi.fn(async (_input: { messageId: string; text: string }): Promise<ManagedAgentDispatch> => ({ state: 'accepted', providerTurnId: 'turn-1' }))
  const open = vi.fn<ManagedAgentAdapter['open']>(async (input, callback) => {
    emit = callback
    return { providerSessionId: input.providerSessionId ?? 'provider-1', send, cancel: vi.fn(async () => {}), close: vi.fn(async () => {}), approve: vi.fn(async () => {}) }
  })
  const registry = new ManagedAgentRegistry([{ definition: { agent: 'codex', title: 'Codex', icon: 'codex', capabilities: {
    rewind: false, compact: false, threadGoal: false, contextUsage: false, imagePrompts: false, steering: 'queue', approvalEnforcement: 'provider',
  } }, adapter: { open } }])
  const runtime = new ManagedAgentRuntime(registry)
  const backend = new ManagedAgentBackend(store, runtime, () => principal, async () => workspaces)
  cleanups.push(async () => { await backend.close(); rmSync(directory, { recursive: true, force: true }) })
  const create = async () => {
    const result = await backend.dispatch('managedAgent/create', { args: { workspaceId: 'a', operationId: 'create-initiator', agentId: 'codex' } }, new AbortController().signal)
    if (!result.ok) throw new Error(result.error.message)
    return (result.value as { sessionId: string }).sessionId
  }
  const prompt = (sessionId: string, requestId: string, peer: unknown, extra: Record<string, unknown> = {}) => {
    const input = { sessionId, requestId, content: [{ type: 'text', text: 'hi' }], ...extra }
    return backend.dispatch('session/prompt', { args: input }, new AbortController().signal, peer)
  }
  return { backend, create, prompt, emit: (event: Parameters<ManagedAgentEmit>[0]) => emit(event) }
}

// A peer the Host authenticated as its own loopback owner: principal.kind is 'owner' and there
// is no peerDeviceId. A phone / another computer always carries a peerDeviceId.
const ownerPeer = () => ({ principal: { kind: 'owner' }, signal: new AbortController().signal })
const remotePeer = () => ({ peerDeviceId: 'phone-1', principal: { kind: 'peer' } })

describe('live activity initiator classification', () => {
  it('marks a loopback owner prompt as local and a phone prompt as remote', async () => {
    const f = fixture()
    const reports: LiveActivityStateReport[] = []
    f.backend.setLiveActivityReporter(report => reports.push(report))
    const sessionId = await f.create()

    const local = await f.prompt(sessionId, 'local-1', ownerPeer())
    expect(local).toMatchObject({ ok: true })
    f.emit({ type: 'turn-completed', status: 'completed' })
    expect(reports.map(r => r.initiator)).toEqual(['local', 'local'])

    const remote = await f.prompt(sessionId, 'remote-1', remotePeer())
    expect(remote).toMatchObject({ ok: true })
    f.emit({ type: 'turn-completed', status: 'completed' })
    expect(reports.slice(2).map(r => r.initiator)).toEqual(['remote', 'remote'])
  })

  it('treats a peer it cannot classify as unknown, never guessing local', async () => {
    const f = fixture()
    const reports: LiveActivityStateReport[] = []
    f.backend.setLiveActivityReporter(report => reports.push(report))
    const sessionId = await f.create()
    await f.prompt(sessionId, 'unknown-1', { principal: { kind: 'peer' } })
    f.emit({ type: 'turn-completed', status: 'completed' })
    expect(reports.map(r => r.initiator)).toEqual(['unknown', 'unknown'])
  })

  it('ignores an initiator forged in the request body by a remote peer', async () => {
    const f = fixture()
    const reports: LiveActivityStateReport[] = []
    f.backend.setLiveActivityReporter(report => reports.push(report))
    const sessionId = await f.create()
    await f.prompt(sessionId, 'forged-1', remotePeer(), { initiator: 'local' })
    f.emit({ type: 'turn-completed', status: 'completed' })
    expect(reports.map(r => r.initiator)).toEqual(['remote', 'remote'])
  })
})
