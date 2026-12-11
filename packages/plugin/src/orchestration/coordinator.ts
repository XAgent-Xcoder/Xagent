import { randomUUID } from 'node:crypto'
import type { WorktreeManager } from './worktree.js'
import type {
  OrchestrationEmit, OrchestrationRun, OrchestrationTask, OrchestrationTaskSpec,
  RunStatus, WorkerEvent, WorkerRunner,
} from './types.js'

const SLUG = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/

export interface CreateRunInput {
  id: string
  repoPath: string
  tasks: OrchestrationTaskSpec[]
}

export interface RunSnapshot {
  id: string
  repoPath: string
  status: RunStatus
  createdAt: number
  tasks: Array<Omit<OrchestrationTask, 'dependsOn'> & { dependsOn: string[] }>
}

export interface CoordinatorOptions {
  maxParallel?: number
  now?: () => number
  idGen?: () => string
}

/**
 * Event-driven coordinator: a DAG of tasks fanned out to parallel workers, each
 * in its own git worktree. Completion is signaled by worker events (never polled).
 * A fresh dispatchId per attempt fences stale events from cancelled/prior workers,
 * so a late reply can never resurrect or cross-talk into another task.
 */
export class OrchestrationCoordinator {
  private readonly runs = new Map<string, OrchestrationRun>()
  private readonly maxParallel: number
  private readonly now: () => number
  private readonly idGen: () => string

  constructor(
    private readonly worktrees: WorktreeManager,
    private readonly workers: WorkerRunner,
    private readonly emit: OrchestrationEmit,
    options: CoordinatorOptions = {},
  ) {
    this.maxParallel = Math.max(1, options.maxParallel ?? 4)
    this.now = options.now ?? Date.now
    this.idGen = options.idGen ?? randomUUID
  }

  createRun(input: CreateRunInput): RunSnapshot {
    if (!SLUG.test(input.id)) throw new Error(`Invalid run id: ${JSON.stringify(input.id)}`)
    if (this.runs.has(input.id)) throw new Error(`Run ${input.id} already exists`)
    if (input.tasks.length === 0) throw new Error('A run needs at least one task')
    const tasks = new Map<string, OrchestrationTask>()
    for (const spec of input.tasks) {
      if (!SLUG.test(spec.id)) throw new Error(`Invalid task id: ${JSON.stringify(spec.id)}`)
      if (tasks.has(spec.id)) throw new Error(`Duplicate task id: ${spec.id}`)
      tasks.set(spec.id, { ...spec, dependsOn: [...(spec.dependsOn ?? [])], status: 'pending', attempts: 0 })
    }
    for (const task of tasks.values()) {
      for (const dep of task.dependsOn) {
        if (!tasks.has(dep)) throw new Error(`Task ${task.id} depends on unknown task ${dep}`)
        if (dep === task.id) throw new Error(`Task ${task.id} cannot depend on itself`)
      }
    }
    assertAcyclic(tasks)
    const run: OrchestrationRun = { id: input.id, repoPath: input.repoPath, status: 'running', tasks, createdAt: this.now() }
    this.runs.set(run.id, run)
    return this.snapshot(run)
  }

  start(runId: string): RunSnapshot {
    const run = this.require(runId)
    this.pump(run)
    return this.snapshot(run)
  }

  getRun(runId: string): RunSnapshot | null {
    const run = this.runs.get(runId)
    return run ? this.snapshot(run) : null
  }

  listRuns(): RunSnapshot[] {
    return [...this.runs.values()].map(run => this.snapshot(run))
  }

  /** Approve or reject a paused gate. Pre-run gates resume scheduling; mid-run
   *  worker gates are answered through the runner's optional channel. */
  async resolveGate(runId: string, taskId: string, approve: boolean): Promise<RunSnapshot> {
    const run = this.require(runId)
    const task = this.requireTask(run, taskId)
    if (task.status !== 'waiting-gate') throw new Error(`Task ${taskId} is not waiting on a gate`)
    if (task.workerSessionId && this.workers.answer) {
      await this.workers.answer(task.workerSessionId, approve)
      if (approve) { task.status = 'running'; this.pump(run); return this.snapshot(run) }
      await this.workers.cancel(task.workerSessionId)
      this.cancelTask(run, task)
      this.pump(run)
      return this.snapshot(run)
    }
    if (approve) {
      task.gateCleared = true
      task.status = 'pending'
      this.pump(run)
    } else {
      this.cancelTask(run, task)
      this.pump(run)
    }
    return this.snapshot(run)
  }

  async cancelRun(runId: string): Promise<RunSnapshot> {
    const run = this.require(runId)
    if (run.status !== 'running') return this.snapshot(run)
    for (const task of run.tasks.values()) {
      if (task.status === 'running' || task.status === 'waiting-gate') {
        if (task.workerSessionId) await this.workers.cancel(task.workerSessionId).catch(() => undefined)
        task.status = 'cancelled'
        this.emit({ type: 'task-cancelled', runId, taskId: task.id })
      } else if (task.status === 'pending') {
        task.status = 'cancelled'
      }
    }
    run.status = 'cancelled'
    await this.worktrees.cleanupRun(runId, run.repoPath, { force: true }).catch(() => undefined)
    this.emit({ type: 'run-completed', runId, status: run.status })
    return this.snapshot(run)
  }

  private require(runId: string): OrchestrationRun {
    const run = this.runs.get(runId)
    if (!run) throw new Error(`Unknown run: ${runId}`)
    return run
  }

  private requireTask(run: OrchestrationRun, taskId: string): OrchestrationTask {
    const task = run.tasks.get(taskId)
    if (!task) throw new Error(`Unknown task: ${taskId}`)
    return task
  }

  /** Schedule every ready task up to the parallel budget. Synchronous selection
   *  marks tasks running before any await, so re-entrant pumps never double-start. */
  private pump(run: OrchestrationRun): void {
    if (run.status !== 'running') return
    let running = [...run.tasks.values()].filter(task => task.status === 'running').length
    for (const task of run.tasks.values()) {
      if (running >= this.maxParallel) break
      if (task.status !== 'pending') continue
      if (!task.dependsOn.every(dep => run.tasks.get(dep)?.status === 'completed')) continue
      if (task.gate && !task.gateCleared) {
        task.status = 'waiting-gate'
        this.emit({ type: 'gate', runId: run.id, taskId: task.id, gate: { runId: run.id, taskId: task.id, title: task.gate.title, question: task.gate.question } })
        continue
      }
      this.launch(run, task)
      running++
    }
    this.settle(run)
  }

  private launch(run: OrchestrationRun, task: OrchestrationTask): void {
    task.attempts++
    const dispatchId = this.idGen()
    const sessionId = `orch-${run.id}-${task.id}-${dispatchId}`
    task.status = 'running'
    task.dispatchId = dispatchId
    task.workerSessionId = sessionId
    void (async () => {
      try {
        const worktree = await this.worktrees.create(run.id, task.id, run.repoPath)
        task.worktree = worktree
        this.emit({ type: 'task-started', runId: run.id, taskId: task.id, dispatchId, worktree })
        await this.workers.start(
          { sessionId, dispatchId, agent: task.agent, workspacePath: worktree.path, prompt: task.prompt },
          event => this.onWorkerEvent(run.id, task.id, event),
        )
      } catch (error) {
        this.failTask(run, task, error instanceof Error ? error.message : String(error))
      }
    })()
  }

  private onWorkerEvent(runId: string, taskId: string, event: WorkerEvent): void {
    const run = this.runs.get(runId)
    if (!run || run.status !== 'running') return
    const task = run.tasks.get(taskId)
    // Fence on the event's own dispatchId: a reply from a prior attempt or a
    // cancelled worker carries a stale id and can never settle this task.
    if (!task || task.dispatchId !== event.dispatchId) return
    if (task.status !== 'running' && task.status !== 'waiting-gate') return
    if (event.type === 'completed') {
      task.status = 'completed'
      task.result = event.text
      this.emit({ type: 'task-completed', runId, taskId, result: event.text })
      this.pump(run)
    } else if (event.type === 'failed') {
      this.failTask(run, task, event.error)
    } else if (event.type === 'cancelled') {
      this.cancelTask(run, task)
      this.pump(run)
    } else if (event.type === 'gate') {
      task.status = 'waiting-gate'
      this.emit({ type: 'gate', runId, taskId, gate: { runId, taskId, title: event.title, question: event.question } })
    }
  }

  private failTask(run: OrchestrationRun, task: OrchestrationTask, error: string): void {
    if (task.status === 'failed' || task.status === 'completed' || task.status === 'cancelled') return
    task.status = 'failed'
    task.error = error
    this.emit({ type: 'task-failed', runId: run.id, taskId: task.id, error })
    this.cancelDependents(run, task.id)
    this.pump(run)
  }

  private cancelTask(run: OrchestrationRun, task: OrchestrationTask): void {
    if (task.status === 'cancelled' || task.status === 'completed' || task.status === 'failed') return
    task.status = 'cancelled'
    this.emit({ type: 'task-cancelled', runId: run.id, taskId: task.id })
    this.cancelDependents(run, task.id)
  }

  /** A failed/cancelled task can never satisfy its dependents; cancel them too. */
  private cancelDependents(run: OrchestrationRun, taskId: string): void {
    for (const task of run.tasks.values()) {
      if (task.dependsOn.includes(taskId) && (task.status === 'pending' || task.status === 'waiting-gate')) {
        task.status = 'cancelled'
        this.emit({ type: 'task-cancelled', runId: run.id, taskId: task.id })
        this.cancelDependents(run, task.id)
      }
    }
  }

  private settle(run: OrchestrationRun): void {
    if (run.status !== 'running') return
    const tasks = [...run.tasks.values()]
    if (tasks.some(task => task.status === 'pending' || task.status === 'running' || task.status === 'waiting-gate')) return
    run.status = tasks.some(task => task.status === 'failed') ? 'failed'
      : tasks.some(task => task.status === 'cancelled') ? 'cancelled' : 'completed'
    this.emit({ type: 'run-completed', runId: run.id, status: run.status })
  }

  private snapshot(run: OrchestrationRun): RunSnapshot {
    return {
      id: run.id, repoPath: run.repoPath, status: run.status, createdAt: run.createdAt,
      tasks: [...run.tasks.values()].map(task => ({ ...task, dependsOn: [...task.dependsOn] })),
    }
  }
}

function assertAcyclic(tasks: Map<string, OrchestrationTask>): void {
  const state = new Map<string, 'visiting' | 'done'>()
  const visit = (id: string): void => {
    if (state.get(id) === 'done') return
    if (state.get(id) === 'visiting') throw new Error(`Task dependency cycle through ${id}`)
    state.set(id, 'visiting')
    for (const dep of tasks.get(id)!.dependsOn) visit(dep)
    state.set(id, 'done')
  }
  for (const id of tasks.keys()) visit(id)
}
