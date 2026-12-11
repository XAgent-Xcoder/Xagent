/**
 * Orchestration domain: a coordinator fans a task graph out to parallel workers,
 * each isolated in its own git worktree. State is plugin-local (in-memory runs +
 * on-disk worktrees); it never writes the DSH SessionStore. Workers reuse the
 * managed-agent runtime, so every agent in the catalog can be a worker.
 */

export type TaskStatus =
  | 'pending'        // dependencies not yet satisfied
  | 'running'        // a worker owns it
  | 'waiting-gate'   // paused on a human gate/ask decision
  | 'completed'
  | 'failed'
  | 'cancelled'

export interface OrchestrationTaskSpec {
  id: string
  title: string
  prompt: string
  /** Any registered managed agent id (codex, claude, or a catalog/custom agent). */
  agent: string
  dependsOn?: string[]
  /** Optional gate: pause before running until a human approves. */
  gate?: { title: string; question: string }
}

export interface WorktreeRef {
  path: string
  branch: string
}

export interface OrchestrationTask extends OrchestrationTaskSpec {
  dependsOn: string[]
  status: TaskStatus
  worktree?: WorktreeRef
  workerSessionId?: string
  /** Fences stale events from a prior attempt of this task. */
  dispatchId?: string
  result?: string
  error?: string
  attempts: number
  /** Set once a pre-run gate is approved so the scheduler does not re-gate. */
  gateCleared?: boolean
}

export type RunStatus = 'running' | 'completed' | 'failed' | 'cancelled'

export interface OrchestrationRun {
  id: string
  repoPath: string
  status: RunStatus
  tasks: Map<string, OrchestrationTask>
  createdAt: number
}

export interface GateRequest {
  runId: string
  taskId: string
  title: string
  question: string
}

export type OrchestrationEvent =
  | { type: 'task-started'; runId: string; taskId: string; dispatchId: string; worktree: WorktreeRef }
  | { type: 'task-completed'; runId: string; taskId: string; result?: string }
  | { type: 'task-failed'; runId: string; taskId: string; error: string }
  | { type: 'task-cancelled'; runId: string; taskId: string }
  | { type: 'gate'; runId: string; taskId: string; gate: GateRequest }
  | { type: 'run-completed'; runId: string; status: RunStatus }

export type OrchestrationEmit = (event: OrchestrationEvent) => void

/** A worker run is driven by events, never polled. The production runner wraps
 *  the managed-agent runtime; tests inject a fake. */
export interface WorkerStartInput {
  sessionId: string
  dispatchId: string
  agent: string
  workspacePath: string
  prompt: string
}

export type WorkerEvent =
  | { type: 'completed'; dispatchId: string; text?: string }
  | { type: 'failed'; dispatchId: string; error: string }
  | { type: 'cancelled'; dispatchId: string }
  | { type: 'gate'; dispatchId: string; title: string; question: string }

export interface WorkerRunner {
  start(input: WorkerStartInput, onEvent: (event: WorkerEvent) => void): Promise<void>
  cancel(sessionId: string): Promise<void>
  /** Answer a mid-run worker gate/ask. Optional: pre-run gates need no channel. */
  answer?(sessionId: string, approve: boolean): Promise<void>
}
