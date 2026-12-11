import type { ManagedAgentRuntime } from '../managed-agents/runtime.js'
import type { ManagedAgentConnection, ManagedAgentEvent } from '../managed-agents/types.js'
import type { WorkerEvent, WorkerRunner, WorkerStartInput } from './types.js'

interface WorkerState {
  connection: ManagedAgentConnection
  dispatchId: string
  onEvent: (event: WorkerEvent) => void
  text: string
  settled: boolean
  pendingApproval?: string
  pendingQuestion?: string
}

/**
 * Production worker runner: each task opens one managed-agent session in its
 * worktree, sends the prompt, and translates provider events into worker events.
 * Completion is event-driven (turn-completed), never polled. The dispatchId is
 * carried back on every event so the coordinator can fence stale replies.
 */
export class ManagedWorkerRunner implements WorkerRunner {
  private readonly workers = new Map<string, WorkerState>()

  constructor(private readonly runtime: ManagedAgentRuntime) {}

  async start(input: WorkerStartInput, onEvent: (event: WorkerEvent) => void): Promise<void> {
    const state: WorkerState = { dispatchId: input.dispatchId, onEvent, text: '', settled: false } as WorkerState
    this.workers.set(input.sessionId, state)
    const connection = await this.runtime.open(
      { sessionId: input.sessionId, agent: input.agent, workspacePath: input.workspacePath },
      event => this.onManagedEvent(input.sessionId, event),
    )
    state.connection = connection
    const dispatch = await connection.send({ messageId: input.dispatchId, text: input.prompt })
    if (dispatch.state === 'rejected') this.settle(input.sessionId, { type: 'failed', dispatchId: input.dispatchId, error: dispatch.reason })
    else if (dispatch.state === 'unknown') this.settle(input.sessionId, { type: 'failed', dispatchId: input.dispatchId, error: dispatch.reason })
  }

  async cancel(sessionId: string): Promise<void> {
    const state = this.workers.get(sessionId)
    if (!state) return
    await state.connection.cancel().catch(() => undefined)
    await state.connection.close().catch(() => undefined)
    this.workers.delete(sessionId)
  }

  async answer(sessionId: string, approve: boolean): Promise<void> {
    const state = this.workers.get(sessionId)
    if (!state) return
    if (state.pendingApproval) {
      const requestId = state.pendingApproval
      state.pendingApproval = undefined
      await state.connection.approve(requestId, approve ? 'allow-once' : 'reject-once')
    } else if (state.pendingQuestion) {
      // A boolean gate cannot carry the structured answers a question requires.
      // Reject cancels; approving must go through the session question API.
      if (approve) throw new Error('MANAGED_QUESTION_GATE_NEEDS_ANSWERS')
      const requestId = state.pendingQuestion
      state.pendingQuestion = undefined
      void requestId
      await state.connection.cancel()
    }
  }

  private onManagedEvent(sessionId: string, event: ManagedAgentEvent): void {
    const state = this.workers.get(sessionId)
    if (!state || state.settled) return
    const dispatchId = state.dispatchId
    switch (event.type) {
      case 'text':
        state.text = event.text
        break
      case 'turn-completed':
        if (event.status === 'completed') this.settle(sessionId, { type: 'completed', dispatchId, text: state.text || undefined })
        else if (event.status === 'cancelled') this.settle(sessionId, { type: 'cancelled', dispatchId })
        else this.settle(sessionId, { type: 'failed', dispatchId, error: `turn ${event.status}` })
        break
      case 'error':
        this.settle(sessionId, { type: 'failed', dispatchId, error: `${event.code}: ${event.message}` })
        break
      case 'unavailable':
        this.settle(sessionId, { type: 'failed', dispatchId, error: event.code })
        break
      case 'approval':
        state.pendingApproval = event.requestId
        state.onEvent({ type: 'gate', dispatchId, title: event.title, question: 'Approve this action?' })
        break
      case 'question':
        state.pendingQuestion = event.requestId
        state.onEvent({ type: 'gate', dispatchId, title: event.title, question: event.questions.map(q => q.header ?? q.question).join('; ') })
        break
      default:
        break
    }
  }

  private settle(sessionId: string, event: WorkerEvent): void {
    const state = this.workers.get(sessionId)
    if (!state || state.settled) return
    state.settled = true
    state.onEvent(event)
    void state.connection.close().catch(() => undefined)
    this.workers.delete(sessionId)
  }
}
