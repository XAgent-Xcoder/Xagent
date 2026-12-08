import { describe, expect, it, vi } from 'vitest'
import { NativeLiveActivityTracker } from '../src/native-live-activity.js'
import type { LocalTypertGateway } from '../src/typert-gateway-contract.js'

/** A controllable fake gateway. pushGlobal() appends a frame to the global $events queue;
 *  followFrames() pushes a frame to the per-session follow queue that the tracker opened.
 *  The tracker only drives its own streams, so the test owns the event source. */
function fakeGateway() {
  const globalQueue = new AsyncValueQueueLike()
  const followQueues = new Map<string, AsyncValueQueueLike>()
  let sessionListItems: unknown[] = []
  const dispatch = vi.fn(async (method: string, _payload: unknown, _signal: AbortSignal) => {
    if (method === 'session/list') return { ok: true, value: { items: sessionListItems } }
    throw new Error(`unexpected dispatch ${method}`)
  })
  const open = vi.fn(async (endpoint: string, payload: unknown, _signal: AbortSignal) => {
    if (endpoint === '$events') return globalQueue
    if (endpoint === 'session/follow') {
      // Official Session V3 descriptor: { request: { address: { kind, sessionId } } }.
      const sessionId = (payload as { args: { request: { address: { sessionId: string } } } }).args.request.address.sessionId
      const q = followQueues.get(sessionId) ?? new AsyncValueQueueLike()
      followQueues.set(sessionId, q)
      return q
    }
    throw new Error(`unexpected endpoint ${endpoint}`)
  })
  const gateway: LocalTypertGateway = {
    invoke: vi.fn(),
    dispatch: dispatch as any,
    open,
    failure: error => ({ code: 'internal', message: String(error), details: {} }),
    supportsCarrier: true,
  }
  const pushGlobal = (event: string, args: unknown[]) => globalQueue.push({ type: 'emit', event, args })
  const pushFollow = (sessionId: string, frame: unknown) => followQueues.get(sessionId)?.push(frame) ?? null
  const announceNativeSession = (sessionId: string, running: boolean) => {
    pushGlobal('api-session/added', [{ sessionId, running }])
    if (!running) pushGlobal('api-session/status', [sessionId, false])
  }
  const setSessionList = (items: unknown[]) => { sessionListItems = items }
  return { gateway, pushGlobal, pushFollow, announceNativeSession, setSessionList, followQueues }
}

function ev(type: string, data: Record<string, unknown> = {}) {
  return { type: 'event', event: { type, data } }
}

/** Minimal AsyncValueQueue for the fake gateway streams. */
class AsyncValueQueueLike implements AsyncIterable<unknown> {
  private items: unknown[] = []
  private wait: (() => void) | undefined
  private done = false
  push(value: unknown): void {
    this.items.push(value)
    this.drain()
  }
  close(): void { this.done = true; this.drain() }
  /** Resume the waiting consumer once, and keep draining while it is inside its own await. */
  private drain(): void {
    if (this.wait !== undefined) {
      const w = this.wait
      this.wait = undefined
      w()
      void Promise.resolve().then(() => { if (this.wait !== undefined) this.drain() })
    }
  }
  next(): Promise<IteratorResult<unknown>> {
    const value = this.items.shift()
    if (value !== undefined) return Promise.resolve({ done: false, value })
    if (this.done) return Promise.resolve({ done: true, value: undefined })
    return new Promise(resolve => { this.wait = () => resolve(this.next()) })
  }
  [Symbol.asyncIterator](): AsyncIterator<unknown> {
    return { next: () => this.next() }
  }
}

/** Let the tracker's pump loops process any queued frames. Takes a wait in ms when a
 *  stop-grace timer or other delayed behavior must elapse. */
const settle = (ms = 5) => new Promise(resolve => setTimeout(resolve, ms))

function fixture(sessionList: unknown[] = [], graceMs = 40) {
  const reports: Array<{ runRef: string; revision: number; state: string; occurredAt: number; sinceMs?: number; source?: string }> = []
  const tracker = new NativeLiveActivityTracker({ reporter: report => reports.push(report as any), stopGraceMs: graceMs })
  const gw = fakeGateway()
  gw.setSessionList(sessionList)
  tracker.setRawGateway(gw.gateway)
  tracker.start()
  return { tracker, gw, reports, settle }
}

describe('native DSH Live Activity tracker', () => {
  it('tracks the full turn lifecycle with monotonic revision and source dsh', async () => {
    const f = fixture()
    await f.settle()
    // The global stream announces a running native session; the tracker opens its follow.
    f.gw.announceNativeSession('native-1', true)
    await f.settle()
    // A turn starts. The tracker captures a fresh runRef and reports running.
    f.gw.pushFollow('native-1', ev('turn/start', {}))
    await f.settle()
    expect(f.reports.map(r => r.state)).toEqual(['running'])
    expect(f.reports[0]!.source).toBe('dsh')
    expect(f.reports[0]!.revision).toBe(1)
    const runRef = f.reports[0]!.runRef
    // An approval is asked: the turn blocks, recompute yields waiting_approval.
    f.gw.pushFollow('native-1', ev('approval/asked', { id: 'ap-1' }))
    await f.settle()
    expect(f.reports.at(-1)?.state).toBe('waiting_approval')
    expect(f.reports.at(-1)?.revision).toBe(2)
    // The approval is decided: the pending set empties and the turn resumes running.
    f.gw.pushFollow('native-1', ev('approval/decided', { id: 'ap-1' }))
    await f.settle()
    expect(f.reports.at(-1)?.state).toBe('running')
    expect(f.reports.at(-1)?.revision).toBe(3)
    // A question is asked via the ask_user_question tool call: waiting_input.
    f.gw.pushFollow('native-1', ev('tool/call', { name: 'ask_user_question', callId: 'q-1' }))
    await f.settle()
    expect(f.reports.at(-1)?.state).toBe('waiting_input')
    expect(f.reports.at(-1)?.revision).toBe(4)
    // The question is answered: tool/result clears the pending set, running resumes.
    f.gw.pushFollow('native-1', ev('tool/result', { callId: 'q-1' }))
    await f.settle()
    expect(f.reports.at(-1)?.state).toBe('running')
    expect(f.reports.at(-1)?.revision).toBe(5)
    // The turn completes: the terminal state done is reported and the capture is cleared.
    f.gw.pushFollow('native-1', ev('turn/end', { reason: { kind: 'completed' } }))
    await f.settle()
    expect(f.reports.at(-1)?.state).toBe('done')
    expect(f.reports.at(-1)?.revision).toBe(6)
    // All reports share the same runRef and the revision is strictly monotonic.
    expect(f.reports.every(r => r.runRef === runRef)).toBe(true)
    expect(f.reports.map(r => r.revision)).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('maps each turn/end reason to the correct terminal state', async () => {
    const cases: Array<[unknown, string]> = [
      [{ kind: 'completed' }, 'done'],
      [{ kind: 'max-tokens' }, 'done'],
      [{ kind: 'aborted' }, 'stopped'],
      [{ kind: 'interrupted' }, 'stopped'],
      [{ kind: 'error' }, 'failed'],
      [{ kind: 'blocked' }, 'failed'],
      [{ kind: 'unknown-reason' }, 'ended'],
      ['error', 'failed'],
    ]
    for (const [reason, expected] of cases) {
      const f = fixture()
      await f.settle()
      f.gw.announceNativeSession('native-x', true)
      await f.settle()
      f.gw.pushFollow('native-x', ev('turn/start', {}))
      await f.settle()
      f.gw.pushFollow('native-x', ev('turn/end', { reason }))
      await f.settle()
      expect(f.reports.at(-1)?.state, `reason ${JSON.stringify(reason)}`).toBe(expected)
      f.tracker.stop()
    }
  })

  it('rejects track for a session the global stream has not announced (forged or managed id)', async () => {
    const f = fixture()
    await f.settle()
    const peer = () => ({ principal: { kind: 'owner' }, signal: new AbortController().signal, peerDeviceId: 'android-1' })
    // No native session is known, so a forged id cannot get a runRef.
    await expect(f.tracker.track('forged-session', 'android-1', undefined, new AbortController().signal))
      .rejects.toMatchObject({ code: 'TURN_NOT_ACTIVE' })
  })

  it('rejects track when the announced session has no active turn (idle between turns)', async () => {
    const f = fixture()
    await f.settle()
    // Announce a session that is not running — the tracker opens no follow, no capture exists.
    f.gw.announceNativeSession('native-idle', false)
    await f.settle()
    await expect(f.tracker.track('native-idle', 'android-1', undefined, new AbortController().signal))
      .rejects.toMatchObject({ code: 'TURN_NOT_ACTIVE' })
  })

  it('returns TURN_CHANGED when the turn ends and a new one starts during permission registration', async () => {
    const f = fixture()
    await f.settle()
    f.gw.announceNativeSession('native-t', true)
    await f.settle()
    f.gw.pushFollow('native-t', ev('turn/start', {}))
    await f.settle()
    const firstRunRef = f.reports.at(-1)?.runRef
    // The registrar parks; inside it the current turn ends and a new one (fresh runRef) starts.
    const flight = f.tracker.track('native-t', 'android-1', async () => {
      f.gw.pushFollow('native-t', ev('turn/end', { reason: { kind: 'completed' } }))
      f.gw.pushFollow('native-t', ev('turn/start', {}))
      await f.settle()
    }, new AbortController().signal)
    await expect(flight).rejects.toMatchObject({ code: 'TURN_CHANGED' })
    // The snapshot the phone would have gotten is the OLD runRef, not the new one — the
    // re-check after the registrar catches the runRef change and refuses to return a stale one.
    expect(firstRunRef).toBeDefined()
  })

  it('registers a permission for the (runRef, deviceId) before returning the snapshot', async () => {
    const f = fixture()
    await f.settle()
    f.gw.announceNativeSession('native-p', true)
    await f.settle()
    f.gw.pushFollow('native-p', ev('turn/start', {}))
    await f.settle()
    const runRef = f.reports.at(-1)?.runRef
    const registrar = vi.fn(async (r: string, d: string) => { expect(r).toBe(runRef); expect(d).toBe('android-1') })
    const snapshot = await f.tracker.track('native-p', 'android-1', registrar, new AbortController().signal)
    expect(registrar).toHaveBeenCalledTimes(1)
    expect(snapshot.runRef).toBe(runRef)
    expect(snapshot.state).toBe('running')
    expect(snapshot.source).toBe('dsh')
  })

  it('discovers a pre-existing running native session from the startup session/list', async () => {
    // The tracker opens $events after the discovery; a session that started before the Host
    // came up never announces itself on the global stream. The session/list call is the
    // only source that can put it in knownNative.
    const f = fixture([{ sessionId: 'native-existing', running: true }])
    await f.settle()
    // The tracker opened a follow for the session and read its snapshot first frame.
    expect(f.gw.followQueues.has('native-existing')).toBe(true)
    // The snapshot carries a turn that started before the subscription — the replay must
    // recover it as running, revision 1.
    f.gw.pushFollow('native-existing', { type: 'snapshot', cursor: 'c-1', hasMore: false, records: [ev('turn/start', {})] })
    await f.settle()
    expect(f.reports).toHaveLength(1)
    expect(f.reports[0]!.state).toBe('running')
    expect(f.reports[0]!.revision).toBe(1)
    expect(f.reports[0]!.source).toBe('dsh')
  })

  it('replays the snapshot to recover an in-progress turn that is already blocked on a question', async () => {
    const f = fixture([{ sessionId: 'native-blocked', running: true }])
    await f.settle()
    // The snapshot records a turn that started and is waiting on ask_user_question.
    f.gw.pushFollow('native-blocked', {
      type: 'snapshot', cursor: 'c-2', hasMore: false,
      records: [ev('turn/start', {}), ev('tool/call', { name: 'ask_user_question', callId: 'q-existing' })],
    })
    await f.settle()
    expect(f.reports).toHaveLength(1)
    expect(f.reports[0]!.state).toBe('waiting_input')
    expect(f.reports[0]!.revision).toBe(2)
    const runRef = f.reports[0]!.runRef
    // A subsequent live question answer continues on the same runRef with the correct revision.
    f.gw.pushFollow('native-blocked', ev('tool/result', { callId: 'q-existing' }))
    await f.settle()
    expect(f.reports.at(-1)?.state).toBe('running')
    expect(f.reports.at(-1)?.runRef).toBe(runRef)
    expect(f.reports.at(-1)?.revision).toBe(3)
  })

  it('does not re-report a previously completed turn that appears in the snapshot', async () => {
    const f = fixture([{ sessionId: 'native-done', running: true }])
    await f.settle()
    // The snapshot records a turn that has already ended — no live capture should exist.
    f.gw.pushFollow('native-done', {
      type: 'snapshot', cursor: 'c-3', hasMore: false,
      records: [ev('turn/start', {}), ev('turn/end', { reason: { kind: 'completed' } })],
    })
    await f.settle()
    expect(f.reports).toHaveLength(0)
    // track() must fail with TURN_NOT_ACTIVE for the session that has no active turn.
    await expect(f.tracker.track('native-done', 'android-1', undefined, new AbortController().signal))
      .rejects.toMatchObject({ code: 'TURN_NOT_ACTIVE' })
  })

  it('excludes managed and subagent sessions from the startup session/list discovery', async () => {
    const items = [
      { sessionId: 'native-root', running: true },
      { sessionId: 'managed-cc', running: true, managedAgent: 'claude' },
      { sessionId: 'subagent-child', running: true, parentSessionId: 'native-root', origin: 'subagent' },
      { sessionId: 'managed-proj', running: true, projections: { values: { managedAgent: 'codex' } } },
    ]
    const f = fixture(items)
    await f.settle()
    // Only the native-root session opens a follow; the other three are known-native-false.
    expect(f.gw.followQueues.has('native-root')).toBe(true)
    expect(f.gw.followQueues.has('managed-cc')).toBe(false)
    expect(f.gw.followQueues.has('subagent-child')).toBe(false)
    expect(f.gw.followQueues.has('managed-proj')).toBe(false)
    // track() on a managed id must fail (the discovery never added it to knownNative).
    await expect(f.tracker.track('managed-cc', 'android-1', undefined, new AbortController().signal))
      .rejects.toMatchObject({ code: 'TURN_NOT_ACTIVE' })
    // The snapshot for the native root session still recovers the turn.
    f.gw.pushFollow('native-root', { type: 'snapshot', cursor: 'c-4', hasMore: false, records: [ev('turn/start', {})] })
    await f.settle()
    expect(f.reports).toHaveLength(1)
    expect(f.reports[0]!.state).toBe('running')
  })

  // ---------------------------------------------------------------------------
  // 永不留开放轮次：stopFollow 的 5 秒宽限期与 closeCapture 补报
  // ---------------------------------------------------------------------------

  it('reports done from turn/end when it arrives after the session stopped', async () => {
    const f = fixture([], 40)
    await f.settle()
    f.gw.announceNativeSession('s1', true)
    await f.settle()
    f.gw.pushFollow('s1', { type: 'snapshot', records: [ev('turn/start')] })
    await f.settle()
    f.gw.pushGlobal('api-session/status', ['s1', false])
    f.gw.pushFollow('s1', ev('turn/end', { reason: 'completed' }))
    await f.settle(150)
    f.tracker.stop()
    expect(f.reports.map(r => [r.state, r.revision])).toEqual([['running', 1], ['done', 2]])
  })

  it('closes a turn as ended when the session stops and no turn/end follows', async () => {
    const f = fixture([], 40)
    await f.settle()
    f.gw.announceNativeSession('s1', true)
    await f.settle()
    f.gw.pushFollow('s1', { type: 'snapshot', records: [ev('turn/start')] })
    await f.settle()
    f.gw.pushGlobal('api-session/status', ['s1', false])
    await f.settle(10)
    expect(f.reports.map(r => r.state)).toEqual(['running'])
    await f.settle(150)
    f.tracker.stop()
    expect(f.reports.map(r => [r.state, r.revision])).toEqual([['running', 1], ['ended', 2]])
    expect(f.reports[1]!.runRef).toBe(f.reports[0]!.runRef)
  })

  it('keeps the turn open when the session reports running again within the grace period', async () => {
    const f = fixture([], 40)
    await f.settle()
    f.gw.announceNativeSession('s1', true)
    await f.settle()
    f.gw.pushFollow('s1', { type: 'snapshot', records: [ev('turn/start')] })
    await f.settle()
    f.gw.pushGlobal('api-session/status', ['s1', false])
    f.gw.pushGlobal('api-session/status', ['s1', true])
    await f.settle(150)
    expect(f.reports.map(r => r.state)).toEqual(['running'])
    f.tracker.stop()
  })

  it('closes the previous turn as ended when a new turn starts in the same session', async () => {
    const f = fixture([], 40)
    await f.settle()
    f.gw.announceNativeSession('s1', true)
    await f.settle()
    f.gw.pushFollow('s1', { type: 'snapshot', records: [ev('turn/start')] })
    await f.settle()
    f.gw.pushFollow('s1', ev('turn/start'))
    await f.settle()
    f.tracker.stop()
    // tracker.stop() then closes the second turn as ended too.
    expect(f.reports.map(r => [r.state, r.revision])).toEqual([['running', 1], ['ended', 2], ['running', 1], ['ended', 2]])
    expect(f.reports[2]!.runRef).not.toBe(f.reports[0]!.runRef)
    expect(f.reports[1]!.runRef).toBe(f.reports[0]!.runRef)
    expect(f.reports[3]!.runRef).toBe(f.reports[2]!.runRef)
  })

  it('closes a turn as ended when the follow stream closes on its own', async () => {
    const f = fixture([], 40)
    await f.settle()
    f.gw.announceNativeSession('s1', true)
    await f.settle()
    const feed = f.gw.followQueues.get('s1')!
    feed.push({ type: 'snapshot', records: [ev('turn/start')] })
    await f.settle()
    feed.close()
    await f.settle()
    f.tracker.stop()
    expect(f.reports.map(r => [r.state, r.revision])).toEqual([['running', 1], ['ended', 2]])
  })
})
