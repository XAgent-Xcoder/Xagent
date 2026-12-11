import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ManagedSessionStore } from '../src/managed-session-store/index.js'
import { ManagedAgentBackend } from '../src/managed-agent-backend.js'
import { ManagedAgentRuntime } from '../src/managed-agents/runtime.js'
import { ManagedAgentRegistry } from '../src/managed-agents/registry.js'
import type { ManagedAgentAdapter, ManagedAgentEmit } from '../src/managed-agents/types.js'
import { PluginControlRuntime } from '../src/control-runtime.js'
import { resolveConfig } from '../src/config.js'

const cleanups: (() => Promise<void>)[] = []
afterEach(async () => { for (const cleanup of cleanups.splice(0)) await cleanup() })
const tick = () => new Promise(resolve => setTimeout(resolve, 0))

function gitRepo(): string {
  const repo = mkdtempSync(join(tmpdir(), 'orch-repo-'))
  const git = (args: string[]) => execFileSync('git', args, { cwd: repo })
  git(['init', '-q'])
  git(['config', 'user.email', 'test@example.com'])
  git(['config', 'user.name', 'Test'])
  writeFileSync(join(repo, 'README.md'), '# orchestration\n')
  git(['add', '.'])
  git(['commit', '-qm', 'init'])
  return repo
}

function fixture() {
  const repo = gitRepo()
  const worktreeRoot = join(dirname(repo), '.xagent-worktrees', basename(repo))
  const directory = mkdtempSync(join(tmpdir(), 'orch-backend-'))
  const store = ManagedSessionStore.open(directory)
  let principal: { ownerId: string; hostId: string } | undefined = { ownerId: 'owner', hostId: 'host' }
  const workspaces = [{ workspaceId: 'a', path: repo }]
  const emitters = new Map<string, ManagedAgentEmit>()
  const send = vi.fn(async () => ({ state: 'accepted' as const, providerTurnId: 'turn-1' }))
  const cancel = vi.fn(async () => {}), close = vi.fn(async () => {}), approve = vi.fn(async () => {})
  const open = vi.fn<ManagedAgentAdapter['open']>(async (input, callback) => {
    emitters.set(input.sessionId, callback)
    return { providerSessionId: 'provider-1', send, cancel, close, approve, answerQuestion: vi.fn(async () => {}), models: vi.fn(async () => ({ data: [] })), setOption: vi.fn(async () => {}) }
  })
  const registry = new ManagedAgentRegistry([{ definition: { agent: 'codex', title: 'Codex', icon: 'codex', capabilities: {
    rewind: false, compact: false, threadGoal: false, contextUsage: false, imagePrompts: false, steering: 'queue', approvalEnforcement: 'provider',
  } }, adapter: { open } }])
  const runtime = new ManagedAgentRuntime(registry)
  const backend = new ManagedAgentBackend(store, runtime, () => principal, async () => workspaces, {})
  cleanups.push(async () => {
    await backend.close()
    const rm = (path: string) => rmSync(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
    rm(directory); rm(repo); rm(worktreeRoot)
  })
  const call = async (endpoint: string, request: Record<string, unknown>) => {
    const result = await backend.dispatch(endpoint, { args: request }, new AbortController().signal)
    if (!result.ok) throw new Error(result.error.message)
    return result.value as any
  }
  const task = (id: string, extra: Record<string, unknown> = {}) => ({ id, title: id, prompt: `do ${id}`, agent: 'codex', ...extra })
  return {
    repo, worktreeRoot, backend, call, send, cancel, task,
    emit: (sessionId: string, event: Parameters<ManagedAgentEmit>[0]) => emitters.get(sessionId)!(event),
    setPrincipal: (value: typeof principal) => { principal = value },
    branches: () => execFileSync('git', ['branch', '--list'], { cwd: repo }).toString(),
    worktrees: () => execFileSync('git', ['worktree', 'list'], { cwd: repo }).toString(),
  }
}

describe('managedAgent/orchestration RPC', () => {
  it('creates a run, completes a worker through the managed runtime, and settles the run', async () => {
    const f = fixture()
    const created = await f.call('managedAgent/orchestration/create', { workspaceId: 'a', id: 'run1', tasks: [f.task('a')] })
    expect(created.run.status).toBe('running')
    const sessionId = created.run.tasks[0].workerSessionId as string
    expect(sessionId).toBeTruthy()
    await vi.waitFor(() => expect(f.send).toHaveBeenCalledTimes(1))
    expect(f.branches()).toContain('xagent/run1/a')
    f.emit(sessionId, { type: 'text', text: 'result text', itemId: 'i1' })
    f.emit(sessionId, { type: 'turn-completed', turnId: 't1', status: 'completed' })
    await vi.waitFor(async () => expect((await f.call('managedAgent/orchestration/get', { runId: 'run1' })).run.status).toBe('completed'))
    const snapshot = await f.call('managedAgent/orchestration/get', { runId: 'run1', sinceSeq: 0 })
    expect(snapshot.run.tasks[0]).toMatchObject({ status: 'completed', result: 'result text' })
    expect(snapshot.events.map((entry: any) => entry.event.type)).toEqual(expect.arrayContaining(['task-started', 'task-completed', 'run-completed']))
    const incremental = await f.call('managedAgent/orchestration/get', { runId: 'run1', sinceSeq: snapshot.seq })
    expect(incremental.events).toEqual([])
    expect((await f.call('managedAgent/orchestration/list', {})).items).toHaveLength(1)
  })

  it('runs a dependency chain in order across separate worktrees', async () => {
    const f = fixture()
    await f.call('managedAgent/orchestration/create', { workspaceId: 'a', id: 'chain', tasks: [
      f.task('a'), f.task('b', { dependsOn: ['a'] }),
    ] })
    await vi.waitFor(() => expect(f.send).toHaveBeenCalledTimes(1))
    const runA = (await f.call('managedAgent/orchestration/get', { runId: 'chain' })).run
    expect(runA.tasks.find((t: any) => t.id === 'b').status).toBe('pending')
    const sessionA = runA.tasks.find((t: any) => t.id === 'a').workerSessionId
    f.emit(sessionA, { type: 'turn-completed', turnId: 't', status: 'completed' })
    await vi.waitFor(() => expect(f.send).toHaveBeenCalledTimes(2))
    const runB = (await f.call('managedAgent/orchestration/get', { runId: 'chain' })).run
    const taskB = runB.tasks.find((t: any) => t.id === 'b')
    expect(taskB.status).toBe('running')
    expect(f.branches()).toContain('xagent/chain/b')
    f.emit(taskB.workerSessionId, { type: 'turn-completed', turnId: 't', status: 'completed' })
    await vi.waitFor(async () => expect((await f.call('managedAgent/orchestration/get', { runId: 'chain' })).run.status).toBe('completed'))
  })

  it('rejects unknown agents, unknown workspaces, and invalid task graphs', async () => {
    const f = fixture()
    await expect(f.call('managedAgent/orchestration/create', { workspaceId: 'a', tasks: [f.task('a', { agent: 'ghost' })] })).rejects.toThrow('MANAGED_AGENT_UNAVAILABLE')
    await expect(f.call('managedAgent/orchestration/create', { workspaceId: 'zzz', tasks: [f.task('a')] })).rejects.toThrow('MANAGED_WORKSPACE_NOT_FOUND')
    await expect(f.call('managedAgent/orchestration/create', { workspaceId: 'a', tasks: [f.task('a', { dependsOn: ['ghost'] })] })).rejects.toThrow('unknown task')
    await expect(f.call('managedAgent/orchestration/create', { workspaceId: 'a', tasks: [] })).rejects.toThrow('Invalid managed Agent request.')
    await expect(f.call('managedAgent/orchestration/create', { workspaceId: 'a', tasks: [f.task('../evil')] })).rejects.toThrow('Invalid managed Agent request.')
  })

  it('requires authentication and enforces run ownership across principals', async () => {
    const f = fixture()
    f.setPrincipal(undefined)
    await expect(f.call('managedAgent/orchestration/create', { workspaceId: 'a', id: 'r', tasks: [f.task('a')] })).rejects.toThrow('MANAGED_AUTH_REQUIRED')
    f.setPrincipal({ ownerId: 'owner', hostId: 'host' })
    await f.call('managedAgent/orchestration/create', { workspaceId: 'a', id: 'r', tasks: [f.task('a')] })
    // Let the worker fully start (worktree add + session registration) before the
    // principal flips, so cleanup never races an in-flight `git worktree add`.
    await vi.waitFor(() => expect(f.send).toHaveBeenCalledTimes(1))
    f.setPrincipal({ ownerId: 'intruder', hostId: 'host' })
    await expect(f.call('managedAgent/orchestration/get', { runId: 'r' })).rejects.toThrow('MANAGED_AUTH_CHANGED')
    expect((await f.call('managedAgent/orchestration/list', {})).items).toEqual([])
    await expect(f.call('managedAgent/orchestration/cancel', { runId: 'r' })).rejects.toThrow('MANAGED_AUTH_CHANGED')
  })

  it('pauses on a gate; approve resumes the worker and reject cancels the run', async () => {
    const f = fixture()
    await f.call('managedAgent/orchestration/create', { workspaceId: 'a', id: 'gated', tasks: [f.task('a', { gate: { title: 'Deploy?', question: 'Proceed?' } })] })
    await tick()
    expect(f.send).not.toHaveBeenCalled()
    let snapshot = await f.call('managedAgent/orchestration/get', { runId: 'gated' })
    expect(snapshot.run.tasks[0].status).toBe('waiting-gate')
    expect(snapshot.events.some((entry: any) => entry.event.type === 'gate')).toBe(true)
    await f.call('managedAgent/orchestration/gate', { runId: 'gated', taskId: 'a', approve: true })
    await vi.waitFor(() => expect(f.send).toHaveBeenCalledTimes(1))
    const sessionId = (await f.call('managedAgent/orchestration/get', { runId: 'gated' })).run.tasks[0].workerSessionId
    f.emit(sessionId, { type: 'turn-completed', turnId: 't', status: 'completed' })
    await vi.waitFor(async () => expect((await f.call('managedAgent/orchestration/get', { runId: 'gated' })).run.status).toBe('completed'))

    await f.call('managedAgent/orchestration/create', { workspaceId: 'a', id: 'rejected', tasks: [f.task('a', { gate: { title: 'T', question: 'Q' } })] })
    await f.call('managedAgent/orchestration/gate', { runId: 'rejected', taskId: 'a', approve: false })
    expect((await f.call('managedAgent/orchestration/get', { runId: 'rejected' })).run.status).toBe('cancelled')
  })

  it('cancel stops the worker and reclaims the worktree and branch', async () => {
    const f = fixture()
    await f.call('managedAgent/orchestration/create', { workspaceId: 'a', id: 'cancelme', tasks: [f.task('a')] })
    // Wait for send (not just the worktree): the worker session is registered in
    // the runner only after open resolves, so cancel must not race registration.
    await vi.waitFor(() => expect(f.send).toHaveBeenCalledTimes(1))
    expect(f.worktrees()).toContain('xagent/cancelme/a')
    await f.call('managedAgent/orchestration/cancel', { runId: 'cancelme' })
    expect(f.cancel).toHaveBeenCalled()
    expect((await f.call('managedAgent/orchestration/get', { runId: 'cancelme' })).run.status).toBe('cancelled')
    expect(f.worktrees()).not.toContain('xagent/cancelme/a')
    expect(f.branches()).not.toContain('xagent/cancelme/a')
  })

  it('forwards managedAgent.orchestration.* through PluginControlRuntime', async () => {
    const f = fixture()
    const control = new PluginControlRuntime(resolveConfig({ managedAgents: { enabled: true } }), mkdtempSync(join(tmpdir(), 'orch-ctl-')), undefined, undefined, undefined)
    control.setManagedAgents(f.backend)
    let handler: ((endpoint: string, payload: unknown, signal: AbortSignal) => Promise<{ ok: boolean; value?: unknown }>) | undefined
    control.register({ rpc: { handle: (_ch: string, next: (endpoint: string, payload: unknown, signal: AbortSignal) => Promise<{ ok: boolean; value?: unknown }>) => { handler = next; return async () => undefined } } } as Parameters<PluginControlRuntime['register']>[0])
    const signal = new AbortController().signal

    const created = await handler!('managedAgent.orchestration.create', { workspaceId: 'a', id: 'ctl-run', tasks: [f.task('a', { gate: { title: 'G', question: 'Q' } })] }, signal)
    expect(created.ok).toBe(true)
    const listed = await handler!('managedAgent.orchestration.list', {}, signal)
    expect(listed.ok).toBe(true)
    expect((listed as { ok: true; value: { items: Array<{ id: string }> } }).value.items.map(item => item.id)).toContain('ctl-run')
    const got = await handler!('managedAgent.orchestration.get', { runId: 'ctl-run' }, signal)
    expect(got.ok).toBe(true)
    const gated = await handler!('managedAgent.orchestration.gate', { runId: 'ctl-run', taskId: 'a', approve: false }, signal)
    expect(gated.ok).toBe(true)
    const cancelled = await handler!('managedAgent.orchestration.cancel', { runId: 'ctl-run' }, signal)
    expect(cancelled.ok).toBe(true)
  })
})
