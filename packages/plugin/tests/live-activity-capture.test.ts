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
  const directory = mkdtempSync(join(tmpdir(), 'managed-live-'))
  const store = ManagedSessionStore.open(directory)
  let emit: ManagedAgentEmit = () => {}
  let principal: { ownerId: string; hostId: string } | undefined = { ownerId: 'owner', hostId: 'host' }
  let workspaces = [{ workspaceId: 'a', path: '/project/a' }]
  let workspaceResolver = async (): Promise<typeof workspaces> => workspaces
  const send = vi.fn(async (_input: { messageId: string; text: string }): Promise<ManagedAgentDispatch> => ({ state: 'accepted', providerTurnId: 'turn-1' }))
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
  const call = async (endpoint: string, request: Record<string, unknown>) => {
    const result = await backend.dispatch(endpoint, { args: request }, new AbortController().signal)
    if (!result.ok) throw new Error(result.error.message)
    return result.value as any
  }
  const create = async (workspaceId = 'a', operationId = 'create-a') => (await call('managedAgent/create', { workspaceId, operationId, agentId: 'codex' })).sessionId as string
  const prompt = (sessionId: string, requestId = 'message-1', text = 'hello') => call('session/prompt', { sessionId, requestId, content: [{ type: 'text', text }] })
  return {
    backend,
    create,
    prompt,
    call,
    emit: (event: Parameters<ManagedAgentEmit>[0]) => emit(event),
  }
}

describe('live activity turn capture', () => {
  it('emits running, waiting_approval, recovery and completion with a fresh runRef each turn', async () => {
    const f = fixture()
    const reports: LiveActivityStateReport[] = []
    f.backend.setLiveActivityReporter(report => reports.push(report))
    const sessionId = await f.create()

    await f.prompt(sessionId, 'message-1')
    f.emit({ type: 'approval', requestId: 'ap-1', title: 'Codex', choices: ['allow-once', 'reject-once', 'cancel'], data: {} })
    const runRef = reports[0].runRef
    await f.call('$events/result', { eventId: `managed-agent:${sessionId}:ap-1`, outcome: { kind: 'result', value: 'allowed-once' } })
    f.emit({ type: 'turn-completed', status: 'completed' })

    expect(reports.map(report => report.state)).toEqual(['running', 'waiting_approval', 'running', 'done'])
    expect(reports.map(report => report.revision)).toEqual([1, 2, 3, 4])
    expect(reports.every(report => report.runRef === runRef)).toBe(true)
    expect(reports.every(report => typeof report.occurredAt === 'number')).toBe(true)

    reports.length = 0
    await f.prompt(sessionId, 'message-2')
    expect(reports.length).toBe(1)
    expect(reports[0].state).toBe('running')
    expect(reports[0].revision).toBe(1)
    expect(reports[0].runRef).not.toBe(runRef)
  })
})
