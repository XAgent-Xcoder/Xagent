import type { ManagedAgentRuntime } from '../managed-agents/runtime.js'
import { OrchestrationCoordinator, type CreateRunInput, type RunSnapshot } from './coordinator.js'
import { ManagedWorkerRunner } from './managed-worker-runner.js'
import type { OrchestrationEvent } from './types.js'
import { WorktreeManager } from './worktree.js'

export interface OrchestrationSnapshot {
  run: RunSnapshot
  events: Array<{ seq: number; event: OrchestrationEvent }>
  seq: number
}

const MAX_EVENTS = 2000

/**
 * Principal-aware facade over the coordinator. Runs are plugin-local (in-memory
 * graph + on-disk worktrees); workers reuse the managed runtime, so no DSH
 * SessionStore rows are invented. Each run is bound to the owner that created it
 * and every read/mutation re-checks that binding, mirroring managed-session auth.
 * A bounded per-run event log lets a phone poll incremental progress without a
 * dedicated wire stream.
 */
export class OrchestrationService {
  private readonly worktrees = new WorktreeManager()
  private readonly coordinator: OrchestrationCoordinator
  private readonly logs = new Map<string, { seq: number; events: Array<{ seq: number; event: OrchestrationEvent }> }>()
  private readonly owners = new Map<string, string>()

  constructor(
    runtime: ManagedAgentRuntime,
    private readonly principalKey: () => string | undefined,
    options: { maxParallel?: number } = {},
  ) {
    this.coordinator = new OrchestrationCoordinator(
      this.worktrees,
      new ManagedWorkerRunner(runtime),
      event => this.record(event),
      { maxParallel: options.maxParallel },
    )
  }

  private record(event: OrchestrationEvent): void {
    const log = this.logs.get(event.runId)
    if (!log) return
    log.seq += 1
    log.events.push({ seq: log.seq, event })
    if (log.events.length > MAX_EVENTS) log.events.splice(0, log.events.length - MAX_EVENTS)
  }

  private assertOwner(runId: string, ownerKey: string | undefined): void {
    if (!ownerKey) throw new Error('MANAGED_AUTH_REQUIRED')
    const owner = this.owners.get(runId)
    if (owner === undefined) throw new Error('ORCHESTRATION_RUN_NOT_FOUND')
    if (owner !== ownerKey) throw new Error('MANAGED_AUTH_CHANGED')
  }

  create(input: CreateRunInput, ownerKey: string | undefined): OrchestrationSnapshot {
    if (!ownerKey) throw new Error('MANAGED_AUTH_REQUIRED')
    if (this.owners.has(input.id)) throw new Error('ORCHESTRATION_RUN_EXISTS')
    this.coordinator.createRun(input)
    this.owners.set(input.id, ownerKey)
    this.logs.set(input.id, { seq: 0, events: [] })
    this.coordinator.start(input.id)
    return this.snapshot(input.id, ownerKey, 0)
  }

  list(ownerKey: string | undefined): RunSnapshot[] {
    if (!ownerKey) return []
    return this.coordinator.listRuns().filter(run => this.owners.get(run.id) === ownerKey)
  }

  snapshot(runId: string, ownerKey: string | undefined, sinceSeq = 0): OrchestrationSnapshot {
    this.assertOwner(runId, ownerKey)
    const run = this.coordinator.getRun(runId)
    if (!run) throw new Error('ORCHESTRATION_RUN_NOT_FOUND')
    const log = this.logs.get(runId)!
    return { run, events: log.events.filter(entry => entry.seq > sinceSeq), seq: log.seq }
  }

  async resolveGate(runId: string, taskId: string, approve: boolean, ownerKey: string | undefined): Promise<OrchestrationSnapshot> {
    this.assertOwner(runId, ownerKey)
    await this.coordinator.resolveGate(runId, taskId, approve)
    return this.snapshot(runId, ownerKey, 0)
  }

  async cancel(runId: string, ownerKey: string | undefined): Promise<OrchestrationSnapshot> {
    this.assertOwner(runId, ownerKey)
    await this.coordinator.cancelRun(runId)
    return this.snapshot(runId, ownerKey, 0)
  }

  /** Stop every live run and reclaim its worktrees (owner change or shutdown). */
  async cancelAll(): Promise<void> {
    for (const run of this.coordinator.listRuns()) {
      if (run.status !== 'running') continue
      await this.coordinator.cancelRun(run.id).catch(() => undefined)
    }
  }
}
