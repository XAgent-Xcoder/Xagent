import { describe, expect, it, vi } from 'vitest'
import { WorktreeManager, type GitExecutor } from '../src/orchestration/worktree.js'
import { OrchestrationCoordinator } from '../src/orchestration/coordinator.js'
import { ManagedWorkerRunner } from '../src/orchestration/managed-worker-runner.js'
import type { OrchestrationEvent, WorkerEvent, WorkerRunner, WorkerStartInput } from '../src/orchestration/types.js'
import type { ManagedAgentConnection, ManagedAgentEvent } from '../src/managed-agents/types.js'
import type { ManagedAgentRuntime } from '../src/managed-agents/runtime.js'

const tick = () => new Promise(resolve => setTimeout(resolve, 0))

function fakeGit(listOutput = '') {
  const calls: string[][] = []
  const git: GitExecutor = async args => {
    calls.push(args)
    if (args[0] === 'worktree' && args[1] === 'list') return listOutput
    return ''
  }
  return { git, calls }
}

function fakeRunner() {
  const started = new Map<string, { input: WorkerStartInput; onEvent: (e: WorkerEvent) => void }>()
  const cancelled: string[] = []
  const answered: Array<{ sessionId: string; approve: boolean }> = []
  const runner: WorkerRunner = {
    start: async (input, onEvent) => { started.set(input.sessionId, { input, onEvent }) },
    cancel: async sessionId => { cancelled.push(sessionId) },
    answer: async (sessionId, approve) => { answered.push({ sessionId, approve }) },
  }
  return {
    runner, started, cancelled, answered,
    emit: (sessionId: string, event: WorkerEvent) => started.get(sessionId)!.onEvent(event),
  }
}

function harness(options: { maxParallel?: number; listOutput?: string } = {}) {
  const { git, calls } = fakeGit(options.listOutput)
  const worktrees = new WorktreeManager(git)
  const runner = fakeRunner()
  const events: OrchestrationEvent[] = []
  const coordinator = new OrchestrationCoordinator(worktrees, runner.runner, event => events.push(event), { maxParallel: options.maxParallel })
  return { coordinator, worktrees, runner, events, gitCalls: calls }
}

describe('WorktreeManager', () => {
  it('creates an isolated worktree on a run/task branch', async () => {
    const { git, calls } = fakeGit()
    const manager = new WorktreeManager(git)
    const ref = await manager.create('run1', 'taskA', '/repo')
    expect(ref.branch).toBe('xagent/run1/taskA')
    expect(ref.path).toContain('.xagent-worktrees')
    expect(calls[0]).toEqual(['worktree', 'add', '-b', 'xagent/run1/taskA', ref.path, 'HEAD'])
  })

  it('rejects ids that could traverse paths or inject git syntax', async () => {
    const manager = new WorktreeManager(fakeGit().git)
    await expect(manager.create('../evil', 't', '/repo')).rejects.toThrow('Invalid runId')
    await expect(manager.create('run', 'a/b', '/repo')).rejects.toThrow('Invalid taskId')
    await expect(manager.create('run', 'bad id', '/repo')).rejects.toThrow('Invalid taskId')
  })

  it('parses porcelain worktree listings', async () => {
    const output = 'worktree /repo\nHEAD abc\nbranch refs/heads/main\n\nworktree /wt/xagent/run1/taskA\nHEAD def\nbranch refs/heads/xagent/run1/taskA\n'
    const manager = new WorktreeManager(fakeGit(output).git)
    const entries = await manager.list('/repo')
    expect(entries).toEqual([
      { path: '/repo', head: 'abc', branch: 'main' },
      { path: '/wt/xagent/run1/taskA', head: 'def', branch: 'xagent/run1/taskA' },
    ])
  })

  it('removes a worktree then deletes its branch, honoring force', async () => {
    const { git, calls } = fakeGit()
    const manager = new WorktreeManager(git)
    await manager.remove('/repo', { path: '/wt/a', branch: 'xagent/run1/a' }, { force: true })
    expect(calls).toEqual([
      ['worktree', 'remove', '--force', '/wt/a'],
      ['branch', '-D', 'xagent/run1/a'],
    ])
  })

  it('cleanupRun removes only the run branches and prunes', async () => {
    const output = 'worktree /wt/a\nbranch refs/heads/xagent/run1/a\n\nworktree /wt/b\nbranch refs/heads/xagent/run2/b\n'
    const { git, calls } = fakeGit(output)
    const manager = new WorktreeManager(git)
    const removed = await manager.cleanupRun('run1', '/repo', { force: true })
    expect(removed).toBe(1)
    expect(calls).toContainEqual(['worktree', 'remove', '--force', '/wt/a'])
    expect(calls).toContainEqual(['branch', '-D', 'xagent/run1/a'])
    expect(calls).not.toContainEqual(['branch', '-D', 'xagent/run2/b'])
    expect(calls).toContainEqual(['worktree', 'prune'])
  })
})

describe('OrchestrationCoordinator', () => {
  it('validates the task graph', () => {
    const { coordinator } = harness()
    expect(() => coordinator.createRun({ id: 'r', repoPath: '/repo', tasks: [] })).toThrow('at least one task')
    expect(() => coordinator.createRun({ id: 'r', repoPath: '/repo', tasks: [
      { id: 'a', title: 'A', prompt: 'p', agent: 'codex' }, { id: 'a', title: 'A2', prompt: 'p', agent: 'codex' },
    ] })).toThrow('Duplicate task id')
    expect(() => coordinator.createRun({ id: 'r', repoPath: '/repo', tasks: [
      { id: 'a', title: 'A', prompt: 'p', agent: 'codex', dependsOn: ['ghost'] },
    ] })).toThrow('unknown task')
    expect(() => coordinator.createRun({ id: 'r', repoPath: '/repo', tasks: [
      { id: 'a', title: 'A', prompt: 'p', agent: 'codex', dependsOn: ['a'] },
    ] })).toThrow('itself')
    expect(() => coordinator.createRun({ id: 'r', repoPath: '/repo', tasks: [
      { id: 'a', title: 'A', prompt: 'p', agent: 'codex', dependsOn: ['b'] },
      { id: 'b', title: 'B', prompt: 'p', agent: 'codex', dependsOn: ['a'] },
    ] })).toThrow('cycle')
  })

  it('runs a dependency chain in order and completes the run', async () => {
    const { coordinator, runner, events } = harness()
    coordinator.createRun({ id: 'r', repoPath: '/repo', tasks: [
      { id: 'a', title: 'A', prompt: 'pa', agent: 'codex' },
      { id: 'b', title: 'B', prompt: 'pb', agent: 'codex', dependsOn: ['a'] },
      { id: 'c', title: 'C', prompt: 'pc', agent: 'codex', dependsOn: ['b'] },
    ] })
    coordinator.start('r')
    await tick()
    const sessionOf = (taskId: string) => coordinator.getRun('r')!.tasks.find(t => t.id === taskId)!.workerSessionId!
    const dispatchOf = (taskId: string) => coordinator.getRun('r')!.tasks.find(t => t.id === taskId)!.dispatchId!
    expect(coordinator.getRun('r')!.tasks.find(t => t.id === 'b')!.status).toBe('pending')
    runner.emit(sessionOf('a'), { type: 'completed', dispatchId: dispatchOf('a'), text: 'ra' })
    await tick()
    expect(coordinator.getRun('r')!.tasks.find(t => t.id === 'b')!.status).toBe('running')
    runner.emit(sessionOf('b'), { type: 'completed', dispatchId: dispatchOf('b'), text: 'rb' })
    await tick()
    runner.emit(sessionOf('c'), { type: 'completed', dispatchId: dispatchOf('c'), text: 'rc' })
    await tick()
    expect(coordinator.getRun('r')!.status).toBe('completed')
    expect(events.filter(e => e.type === 'task-started').map(e => (e as { taskId: string }).taskId)).toEqual(['a', 'b', 'c'])
    expect(events.at(-1)).toMatchObject({ type: 'run-completed', status: 'completed' })
  })

  it('honors the parallel budget', async () => {
    const { coordinator, runner } = harness({ maxParallel: 1 })
    coordinator.createRun({ id: 'r', repoPath: '/repo', tasks: [
      { id: 'a', title: 'A', prompt: 'pa', agent: 'codex' },
      { id: 'b', title: 'B', prompt: 'pb', agent: 'codex' },
    ] })
    coordinator.start('r')
    await tick()
    expect(runner.started.size).toBe(1)
    const a = coordinator.getRun('r')!.tasks.find(t => t.id === 'a')!
    runner.emit(a.workerSessionId!, { type: 'completed', dispatchId: a.dispatchId! })
    await tick()
    expect(runner.started.size).toBe(2)
  })

  it('fences stale dispatch events from a prior attempt', async () => {
    const { coordinator, runner } = harness()
    coordinator.createRun({ id: 'r', repoPath: '/repo', tasks: [{ id: 'a', title: 'A', prompt: 'p', agent: 'codex' }] })
    coordinator.start('r')
    await tick()
    const a = coordinator.getRun('r')!.tasks.find(t => t.id === 'a')!
    runner.emit(a.workerSessionId!, { type: 'completed', dispatchId: 'stale-id', text: 'x' })
    expect(coordinator.getRun('r')!.tasks.find(t => t.id === 'a')!.status).toBe('running')
    runner.emit(a.workerSessionId!, { type: 'completed', dispatchId: a.dispatchId!, text: 'done' })
    expect(coordinator.getRun('r')!.tasks.find(t => t.id === 'a')!.status).toBe('completed')
  })

  it('cancels dependents when a task fails and marks the run failed', async () => {
    const { coordinator, runner } = harness()
    coordinator.createRun({ id: 'r', repoPath: '/repo', tasks: [
      { id: 'a', title: 'A', prompt: 'p', agent: 'codex' },
      { id: 'b', title: 'B', prompt: 'p', agent: 'codex', dependsOn: ['a'] },
    ] })
    coordinator.start('r')
    await tick()
    const a = coordinator.getRun('r')!.tasks.find(t => t.id === 'a')!
    runner.emit(a.workerSessionId!, { type: 'failed', dispatchId: a.dispatchId!, error: 'boom' })
    await tick()
    const run = coordinator.getRun('r')!
    expect(run.tasks.find(t => t.id === 'a')!.status).toBe('failed')
    expect(run.tasks.find(t => t.id === 'b')!.status).toBe('cancelled')
    expect(run.status).toBe('failed')
  })

  it('pauses on a pre-run gate; approve resumes, reject cancels', async () => {
    const { coordinator, runner, events } = harness()
    coordinator.createRun({ id: 'r', repoPath: '/repo', tasks: [
      { id: 'a', title: 'A', prompt: 'p', agent: 'codex', gate: { title: 'Deploy?', question: 'Proceed?' } },
    ] })
    coordinator.start('r')
    await tick()
    expect(runner.started.size).toBe(0)
    expect(coordinator.getRun('r')!.tasks[0]!.status).toBe('waiting-gate')
    expect(events.some(e => e.type === 'gate')).toBe(true)
    await coordinator.resolveGate('r', 'a', true)
    await tick()
    expect(runner.started.size).toBe(1)
    const a = coordinator.getRun('r')!.tasks.find(t => t.id === 'a')!
    runner.emit(a.workerSessionId!, { type: 'completed', dispatchId: a.dispatchId! })
    expect(coordinator.getRun('r')!.status).toBe('completed')

    const reject = harness()
    reject.coordinator.createRun({ id: 'r2', repoPath: '/repo', tasks: [
      { id: 'a', title: 'A', prompt: 'p', agent: 'codex', gate: { title: 'T', question: 'Q' } },
    ] })
    reject.coordinator.start('r2')
    await reject.coordinator.resolveGate('r2', 'a', false)
    expect(reject.coordinator.getRun('r2')!.status).toBe('cancelled')
  })

  it('cancelRun stops workers and cleans up worktrees', async () => {
    const output = 'worktree /wt/a\nbranch refs/heads/xagent/r/a\n'
    const { coordinator, runner, gitCalls } = harness({ listOutput: output })
    coordinator.createRun({ id: 'r', repoPath: '/repo', tasks: [{ id: 'a', title: 'A', prompt: 'p', agent: 'codex' }] })
    coordinator.start('r')
    await tick()
    await coordinator.cancelRun('r')
    expect(runner.cancelled.length).toBe(1)
    expect(coordinator.getRun('r')!.status).toBe('cancelled')
    expect(gitCalls).toContainEqual(['worktree', 'remove', '--force', '/wt/a'])
  })
})

describe('ManagedWorkerRunner', () => {
  function fakeRuntime() {
    let emit!: (event: ManagedAgentEvent) => void
    const connection: ManagedAgentConnection = {
      providerSessionId: 'p1',
      send: vi.fn(async () => ({ state: 'accepted' as const })),
      cancel: vi.fn(async () => undefined),
      approve: vi.fn(async () => undefined),
      close: vi.fn(async () => undefined),
      answerQuestion: vi.fn(async () => undefined),
    }
    const runtime = { open: vi.fn(async (_input: unknown, handler: (e: ManagedAgentEvent) => void) => { emit = handler; return connection }) } as unknown as ManagedAgentRuntime
    return { runtime, connection, emit: (e: ManagedAgentEvent) => emit(e) }
  }

  it('maps turn completion to a worker completed event with final text', async () => {
    const { runtime, emit } = fakeRuntime()
    const runner = new ManagedWorkerRunner(runtime)
    const events: WorkerEvent[] = []
    await runner.start({ sessionId: 's', dispatchId: 'd1', agent: 'codex', workspacePath: '/wt', prompt: 'go' }, e => events.push(e))
    emit({ type: 'text', text: 'final answer', itemId: 'i1' })
    emit({ type: 'turn-completed', turnId: 't1', status: 'completed' })
    expect(events).toEqual([{ type: 'completed', dispatchId: 'd1', text: 'final answer' }])
  })

  it('surfaces approvals as gates and answers them through the connection', async () => {
    const { runtime, connection, emit } = fakeRuntime()
    const runner = new ManagedWorkerRunner(runtime)
    const events: WorkerEvent[] = []
    await runner.start({ sessionId: 's', dispatchId: 'd1', agent: 'codex', workspacePath: '/wt', prompt: 'go' }, e => events.push(e))
    emit({ type: 'approval', requestId: 'req1', title: 'Run command?', choices: ['allow-once', 'reject-once'], data: {} })
    expect(events[0]).toMatchObject({ type: 'gate', dispatchId: 'd1' })
    await runner.answer('s', true)
    expect(connection.approve).toHaveBeenCalledWith('req1', 'allow-once')
  })

  it('fails the worker when the provider rejects the prompt', async () => {
    const { runtime, connection } = fakeRuntime()
    vi.mocked(connection.send).mockResolvedValueOnce({ state: 'rejected', reason: 'busy' })
    const runner = new ManagedWorkerRunner(runtime)
    const events: WorkerEvent[] = []
    await runner.start({ sessionId: 's', dispatchId: 'd1', agent: 'codex', workspacePath: '/wt', prompt: 'go' }, e => events.push(e))
    expect(events).toEqual([{ type: 'failed', dispatchId: 'd1', error: 'busy' }])
  })

  it('cancel closes the session', async () => {
    const { runtime, connection } = fakeRuntime()
    const runner = new ManagedWorkerRunner(runtime)
    await runner.start({ sessionId: 's', dispatchId: 'd1', agent: 'codex', workspacePath: '/wt', prompt: 'go' }, () => undefined)
    await runner.cancel('s')
    expect(connection.cancel).toHaveBeenCalled()
    expect(connection.close).toHaveBeenCalled()
  })
})
