/** Native DSH turn state collector for Live Activity reporting.
 *
 *  The collector is independent of any phone's `session/follow` connection: it opens the
 *  Host-local global `$events` stream to learn which native sessions are running, then opens
 *  its own per-session `session/follow` stream for each running session to drive the 7-state
 *  machine. Bounded to the number of concurrently-running native sessions.
 *
 *  State machine (mirrors ManagedAgentBackend.liveStart/liveEnd/liveRecompute):
 *  - turn/start       → new runRef, sinceMs, state 'running', revision 1
 *  - approval/asked   → add to pendingApprovals, recompute
 *  - approval/decided → remove from pendingApprovals, recompute
 *  - ask_user_question tool/call → add to pendingQuestions, recompute
 *  - tool/result      → remove from pendingQuestions, recompute
 *  - turn/end         → terminal state (done/failed/stopped/ended), report, clear capture
 *  - any other way a turn's reader goes away (session stops, session removed, follow stream
 *    closes, tracker stop, a new turn/start) → the still-open turn is reported 'ended'
 *
 *  Recompute priority: pendingApprovals > 0 → 'waiting_approval',
 *  pendingQuestions > 0 → 'waiting_input', else 'running'.
 *
 *  History replay: the session/follow stream may replay a previously-completed turn's
 *  events before the live turn's events arrive. The collector generates a fresh runRef at
 *  each turn/start; a completed turn's runRef is immediately resolved to a terminal state
 *  and reported, but no device has subscribed to it, so the report is harmless.
 */
import { randomUUID } from 'node:crypto'
import type { LiveActivityState, LiveActivityStateReport } from '@dsh-remote/protocol'
import type { LocalTypertGateway } from './typert-gateway-contract.js'

type Row = Record<string, unknown>
const isRow = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value)
const row = (value: unknown): Row | undefined => (isRow(value) ? value : undefined)
const str = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined)

interface Capture {
  runRef: string
  sinceMs: number
  revision: number
  state: LiveActivityState
  occurredAt: number
  approvals: Set<string>
  questions: Set<string>
}

/** A device's snapshot of a currently-tracked turn, returned by track(). */
export interface NativeTrackResult {
  runRef: string
  state: LiveActivityState
  revision: number
  occurredAt: number
  sinceMs: number
  source: 'dsh'
}

export class NativeLiveActivityTracker {
  private readonly captures = new Map<string, Capture>()
  private readonly knownNative = new Set<string>()
  private readonly followControllers = new Map<string, AbortController>()
  private readonly stopTimers = new Map<string, ReturnType<typeof setTimeout>>()
  private readonly controller = new AbortController()
  private rawGateway: LocalTypertGateway | undefined
  private reporter: ((report: LiveActivityStateReport) => void) | undefined
  private started = false
  /** True once the startup session/list discovery has run (or failed). Discovery is a single
   *  one-shot at tracker start; $events has no baseline, so pre-existing sessions must be
   *  enumerated from the local gateway to fill knownNative. */
  private discovered = false
  private readonly stopGraceMs: number

  constructor(options: { reporter?: (report: LiveActivityStateReport) => void; stopGraceMs?: number } = {}) {
    this.reporter = options.reporter
    this.stopGraceMs = options.stopGraceMs ?? 5_000
  }

  setRawGateway(gateway: LocalTypertGateway): void {
    this.rawGateway = gateway
  }

  setReporter(report: ((report: LiveActivityStateReport) => void) | undefined): void {
    this.reporter = report
  }

  start(): void {
    if (this.started || this.rawGateway === undefined) return
    this.started = true
    void this.pumpGlobal(this.controller.signal)
  }

  stop(): void {
    this.controller.abort()
    this.started = false
    for (const timer of this.stopTimers.values()) clearTimeout(timer)
    this.stopTimers.clear()
    for (const [sessionId, capture] of this.captures) this.closeCapture(sessionId, capture)
    for (const c of this.followControllers.values()) c.abort()
    this.followControllers.clear()
    this.captures.clear()
    this.knownNative.clear()
    this.discovered = false
  }

  /** A session is "native DSH and known" when the global stream has announced it without a
   *  managedAgent field. track() requires this so a forged sessionId cannot get a runRef. */
  isNativeSession(sessionId: string): boolean {
    return this.knownNative.has(sessionId)
  }

  /** Read the current active capture for a native session, register the (runRef, deviceId)
   *  permission, then re-check the runRef before returning. A turn that ended during
   *  registration yields TURN_CHANGED. */
  async track(
    sessionId: string,
    deviceId: string,
    registrar: ((runRef: string, deviceId: string) => Promise<void>) | undefined,
    signal: AbortSignal,
  ): Promise<NativeTrackResult> {
    // The session must be a known native DSH session (announced by the global $events stream
    // without a managedAgent field). A forged or managed sessionId that is not in knownNative
    // gets TURN_NOT_ACTIVE, not a runRef — this is the native analog of the managed backend's
    // requireSession principal check.
    if (!this.knownNative.has(sessionId)) {
      throw Object.assign(
        new Error('This session is not a known native DSH session or has no active turn.'),
        { code: 'TURN_NOT_ACTIVE' },
      )
    }
    const capture = this.captures.get(sessionId)
    if (capture === undefined) {
      throw Object.assign(
        new Error('This native DSH turn is not active or has ended.'),
        { code: 'TURN_NOT_ACTIVE' },
      )
    }
    if (registrar !== undefined) await registrar(capture.runRef, deviceId)
    signal.throwIfAborted()
    const current = this.captures.get(sessionId)
    if (current === undefined || current.runRef !== capture.runRef) {
      throw Object.assign(
        new Error('This native DSH turn ended and its runRef changed during registration.'),
        { code: 'TURN_CHANGED' },
      )
    }
    return {
      runRef: current.runRef,
      state: current.state,
      revision: current.revision,
      occurredAt: current.occurredAt,
      sinceMs: current.sinceMs,
      source: 'dsh',
    }
  }

  /** Map a turn/end reason to the 7-state terminal value. */
  private static terminalState(reason: unknown): LiveActivityState {
    const kind = str(reason) ?? str(row(reason)?.kind)
    if (kind === 'completed' || kind === 'max-tokens') return 'done'
    if (kind === 'aborted' || kind === 'interrupted') return 'stopped'
    if (kind === 'error' || kind === 'blocked') return 'failed'
    return 'ended'
  }

  private report(capture: Capture): void {
    const reporter = this.reporter
    if (reporter) {
      reporter({
        runRef: capture.runRef,
        revision: capture.revision,
        state: capture.state,
        occurredAt: capture.occurredAt,
        sinceMs: capture.sinceMs,
        source: 'dsh',
      })
    }
  }

  private recompute(sessionId: string, capture: Capture): void {
    const state: LiveActivityState =
      capture.approvals.size > 0 ? 'waiting_approval'
      : capture.questions.size > 0 ? 'waiting_input'
      : 'running'
    if (state === capture.state) return
    capture.state = state
    capture.revision += 1
    capture.occurredAt = Date.now()
    this.report(capture)
  }

  /** Close an open turn as `ended`: bump the revision, report the terminal state and drop the
   *  capture. Used whenever a turn is known to be over but its turn/end record was not seen, so
   *  the Server never keeps a run at `running` forever. */
  private closeCapture(sessionId: string, capture: Capture): void {
    capture.state = 'ended'
    capture.revision += 1
    capture.occurredAt = Date.now()
    capture.approvals.clear()
    capture.questions.clear()
    this.report(capture)
    if (this.captures.get(sessionId) === capture) this.captures.delete(sessionId)
  }

  private startFollow(sessionId: string, parentSignal: AbortSignal): void {
    if (this.rawGateway === undefined) return
    // The session is running again: a pending stop would close the live turn as ended.
    const timer = this.stopTimers.get(sessionId)
    if (timer !== undefined) {
      clearTimeout(timer)
      this.stopTimers.delete(sessionId)
    }
    if (this.followControllers.has(sessionId)) return
    const controller = new AbortController()
    this.followControllers.set(sessionId, controller)
    const signal = AbortSignal.any([parentSignal, controller.signal])
    void this.pumpFollow(sessionId, signal)
  }

  /** The session reports not-running. Its turn/end record travels on the follow stream and can
   *  arrive moments later, so keep the follow open for a short grace period; only a turn that is
   *  still open afterwards is closed as `ended`. */
  private stopFollow(sessionId: string): void {
    if (this.stopTimers.has(sessionId)) return
    const controller = this.followControllers.get(sessionId)
    const capture = this.captures.get(sessionId)
    if (controller === undefined) {
      if (capture !== undefined) this.closeCapture(sessionId, capture)
      return
    }
    const timer = setTimeout(() => {
      this.stopTimers.delete(sessionId)
      this.followControllers.get(sessionId)?.abort()
      this.followControllers.delete(sessionId)
      const open = this.captures.get(sessionId)
      if (open !== undefined) this.closeCapture(sessionId, open)
    }, this.stopGraceMs)
    timer.unref?.()
    this.stopTimers.set(sessionId, timer)
  }

  /** A root native DSH session: no parent, not a subagent origin, and no managed projection.
   *  Shared by the $events `added` handler and the startup session/list discovery so both use
   *  the same native-root rule. Managed sessions merged into session/list carry a
   *  projections.values.managedAgent identity and must be excluded. */
  private static isNativeRoot(summary: Row | undefined): summary is Row & { sessionId: string } {
    if (summary === undefined) return false
    if (str(summary.sessionId) === undefined) return false
    if (summary.parentSessionId !== undefined) return false
    if (summary.origin === 'subagent') return false
    if (summary.managedAgent !== undefined) return false
    return row(row(summary.projections)?.values)?.managedAgent === undefined
  }

  private async pumpGlobal(signal: AbortSignal): Promise<void> {
    if (this.rawGateway === undefined) return
    try {
      // The official $events stream sends no baseline: pre-existing sessions never announce
      // themselves, so knownNative stays empty and status(true) is dropped for them. Enumerate
      // the local session catalog once before consuming events.
      if (!this.discovered) {
        this.discovered = true
        try {
          const result = await this.rawGateway.dispatch('session/list', { args: { _request: {} } }, signal)
          const envelope = result.ok ? row(result.value) : undefined
          const items = envelope !== undefined && Array.isArray(envelope.items) ? envelope.items : undefined
          if (items !== undefined) {
            for (const item of items) {
              const summary = row(item)
              if (!NativeLiveActivityTracker.isNativeRoot(summary)) continue
              if (signal.aborted) break
              this.knownNative.add(summary.sessionId)
              if (summary.running === true) this.startFollow(summary.sessionId, signal)
            }
          }
        } catch { /* discovery is best-effort; live added events still populate knownNative */ }
      }
      const stream = await this.rawGateway.open('$events', { args: {} }, signal)
      for await (const frame of stream) {
        if (signal.aborted) break
        const item = row(frame)
        if (item?.type !== 'emit') continue
        const event = str(item.event)
        const args = Array.isArray(item.args) ? item.args : []
        if (event === 'api-session/added') {
          const summary = row(args[0])
          if (NativeLiveActivityTracker.isNativeRoot(summary)) {
            this.knownNative.add(summary.sessionId)
            if (summary.running === true) this.startFollow(summary.sessionId, signal)
          }
        }
        if (event === 'api-session/removed') {
          const sessionId = str(args[0])
          if (sessionId !== undefined && this.knownNative.has(sessionId)) {
            this.knownNative.delete(sessionId)
            this.stopFollow(sessionId)
          }
        }
        if (event === 'api-session/status') {
          const sessionId = str(args[0])
          const running = args[1] === true
          if (sessionId !== undefined && this.knownNative.has(sessionId)) {
            if (running) this.startFollow(sessionId, signal)
            else this.stopFollow(sessionId)
          }
        }
      }
    } catch {
      // Global stream closed or gateway unavailable — stop all follows.
    } finally {
      for (const c of this.followControllers.values()) c.abort()
      this.followControllers.clear()
    }
  }

  private async pumpFollow(sessionId: string, signal: AbortSignal): Promise<void> {
    if (this.rawGateway === undefined) return
    let capture: Capture | undefined
    try {
      // Official Session V3 descriptor: { request: { address: { kind, sessionId }, maxMessages? } }.
      // A bare { sessionId } is rejected as gateway/arguments-invalid, and that rejection escapes
      // this long-lived collector as an unhandled one, crashing the whole Host process.
      const stream = await this.rawGateway.open('session/follow', { args: { request: { address: { kind: 'session', sessionId } } } }, signal)
      for await (const frame of stream) {
        if (signal.aborted) break
        const item = row(frame)
        // The follow stream's first frame is a snapshot whose records may already contain the
        // in-progress turn's turn/start. Replaying it recovers that turn; previously-completed
        // turns in the snapshot resolve to no capture, so no stale notification is re-sent.
        if (item?.type === 'snapshot') {
          const restored = this.replaySnapshot(Array.isArray(item.records) ? item.records : [])
          if (restored !== undefined) {
            capture = restored
            this.captures.set(sessionId, capture)
            this.report(capture)
          }
          continue
        }
        if (item?.type !== 'event') continue
        const event = row(item.event)
        if (event === undefined) continue
        const eventType = str(event.type)
        const data = row(event.data) ?? {}
        if (eventType === 'turn/start') {
          // A new turn in the same session means any capture still open here is over.
          if (capture !== undefined) this.closeCapture(sessionId, capture)
          capture = {
            runRef: randomUUID(),
            sinceMs: Date.now(),
            revision: 1,
            state: 'running',
            occurredAt: Date.now(),
            approvals: new Set(),
            questions: new Set(),
          }
          this.captures.set(sessionId, capture)
          this.report(capture)
        } else if (eventType === 'turn/end' && capture !== undefined) {
          capture.state = NativeLiveActivityTracker.terminalState(data.reason)
          capture.revision += 1
          capture.occurredAt = Date.now()
          capture.approvals.clear()
          capture.questions.clear()
          this.report(capture)
          this.captures.delete(sessionId)
          capture = undefined
        } else if (capture === undefined) {
          continue
        } else {
          const approvalId = str(data.id)
          if (eventType === 'approval/asked' && approvalId !== undefined) {
            capture.approvals.add(approvalId)
            this.recompute(sessionId, capture)
          } else if (eventType === 'approval/decided' && approvalId !== undefined) {
            capture.approvals.delete(approvalId)
            this.recompute(sessionId, capture)
          } else if (eventType === 'tool/call') {
            const toolName = str(data.name) ?? str(data.toolName)
            if (toolName === 'ask_user_question') {
              const callId = str(row(row(data.message)?.source)?.callId)
                ?? str(data.callId) ?? str(data.id)
              if (callId !== undefined) {
                capture.questions.add(callId)
                this.recompute(sessionId, capture)
              }
            }
          } else if (eventType === 'tool/result') {
            const callId = str(row(row(data.message)?.source)?.callId)
              ?? str(data.callId) ?? str(data.id)
            if (callId !== undefined) {
              capture.questions.delete(callId)
              this.recompute(sessionId, capture)
            }
          }
        }
      }
    } catch (error) {
      // When the session stops or is removed, stopFollow() aborts this follow. The gateway
      // stream-race then rejects with gateway/cancelled, and the caller uses `void pumpFollow(...)`,
      // so without a catch that rejection is unhandled and crashes the whole Host process.
      // Swallow abort-induced cancels; log anything else for visibility.
      if (!signal.aborted) console.error('[xagent] pumpFollow', error)
    } finally {
      // A follow that closed on its own (not aborted by stopFollow) leaves an open turn without
      //  its reader: close it rather than leaving the run at `running` forever. A capture that a
      //  newer follow owns is left alone.
      const open = this.captures.get(sessionId)
      if (open !== undefined && open === capture) this.closeCapture(sessionId, open)
    }
  }

  /** Replay the snapshot records a session/follow first frame carries, reconstructing the turn
   *  that is still in progress when the snapshot was cut. Walks records in order applying the
   *  same turn/start, turn/end, approval and question rules as the live loop, but accumulates
   *  into a scratch capture instead of touching this.captures or reporting. Returns the
   *  reconstructed capture only when the final turn is still open; a snapshot whose turns have
   *  all ended yields undefined, so a previously-completed turn is never re-notified. */
  private replaySnapshot(records: readonly unknown[]): Capture | undefined {
    let working: Capture | undefined
    for (const frame of records) {
      const item = row(frame)
      if (item?.type !== 'event') continue
      const event = row(item.event)
      if (event === undefined) continue
      const eventType = str(event.type)
      const data = row(event.data) ?? {}
      if (eventType === 'turn/start') {
        working = { runRef: randomUUID(), sinceMs: Date.now(), revision: 1, state: 'running', occurredAt: Date.now(), approvals: new Set(), questions: new Set() }
      } else if (eventType === 'turn/end') {
        working = undefined
      } else if (working === undefined) {
        continue
      } else {
        const approvalId = str(data.id)
        if (eventType === 'approval/asked' && approvalId !== undefined) working.approvals.add(approvalId)
        else if (eventType === 'approval/decided' && approvalId !== undefined) working.approvals.delete(approvalId)
        else if (eventType === 'tool/call') {
          const toolName = str(data.name) ?? str(data.toolName)
          if (toolName === 'ask_user_question') {
            const callId = str(row(row(data.message)?.source)?.callId) ?? str(data.callId) ?? str(data.id)
            if (callId !== undefined) working.questions.add(callId)
          }
        } else if (eventType === 'tool/result') {
          const callId = str(row(row(data.message)?.source)?.callId) ?? str(data.callId) ?? str(data.id)
          if (callId !== undefined) working.questions.delete(callId)
        }
      }
      if (working !== undefined) {
        const state: LiveActivityState = working.approvals.size > 0 ? 'waiting_approval'
          : working.questions.size > 0 ? 'waiting_input' : 'running'
        if (state !== working.state) { working.state = state; working.revision += 1 }
      }
    }
    return working
  }
}
