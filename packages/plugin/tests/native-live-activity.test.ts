import { describe, expect, it } from 'vitest'
import type { LiveActivityStateReport } from '@dsh-remote/protocol'
import { NativeLiveActivityTracker } from '../src/native-live-activity.js'
import type { LocalTypertGateway, TypertGatewayRequest, TypertRpcResult } from '../src/typert-gateway-contract.js'

type Frame = Record<string, unknown>

/** One open stream: hands the already queued frames to the reader, then waits for more. */
class Feed {
  private readonly queue: Frame[] = []
  private wake: (() => void) | undefined
  closed = false

  push(...frames: Frame[]): void {
    this.queue.push(...frames)
    this.wake?.()
  }

  async *run(signal: AbortSignal): AsyncIterable<unknown> {
    while (true) {
      if (signal.aborted) return
      const frame = this.queue.shift()
      if (frame !== undefined) {
        yield frame
        continue
      }
      await new Promise<void>((resolve) => {
        this.wake = resolve
        signal.addEventListener('abort', () => resolve(), { once: true })
      })
      this.wake = undefined
      if (this.closed) return
    }
  }
}

const emit = (event: string, ...args: unknown[]): Frame => ({ type: 'emit', event, args })
const turnEvent = (type: string, data: Record<string, unknown> = {}): Frame => ({ type: 'event', event: { type, data } })

/** A Host-local gateway with a controllable `$events` stream and one feed per session/follow. */
function harness() {
  const globalFeed = new Feed()
  const follows = new Map<string, Feed>()
  const reports: LiveActivityStateReport[] = []
  const tracker = new NativeLiveActivityTracker({
    reporter: (report) => reports.push({ ...report }),
    stopGraceMs: 40,
  })
  const gateway: LocalTypertGateway = {
    supportsCarrier: false,
    async dispatch(endpoint: string): Promise<TypertRpcResult> {
      expect(endpoint).toBe('session/list')
      return { ok: true, value: { items: [] } }
    },
    async open(endpoint: string, payload: unknown, signal: AbortSignal): Promise<AsyncIterable<unknown>> {
      if (endpoint === '$events') return globalFeed.run(signal)
      expect(endpoint).toBe('session/follow')
      const feed = new Feed()
      follows.set((payload as { args: { request: { address: { sessionId: string } } } }).args.request.address.sessionId, feed)
      return feed.run(signal)
    },
    failure: (error) => ({ code: 'x', message: String(error), details: {} }),
    invoke: (_request: TypertGatewayRequest) => Promise.resolve(undefined),
  }
  tracker.setRawGateway(gateway)
  tracker.start()
  return { tracker, globalFeed, follows, reports }
}

const settle = (ms = 10): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

describe('NativeLiveActivityTracker never leaves a turn open', () => {
  it('reports done from turn/end when it arrives after the session stopped', async () => {
    const { tracker, globalFeed, follows, reports } = harness()
    await settle()
    globalFeed.push(emit('api-session/added', { sessionId: 's1', running: true }))
    await settle()
    follows.get('s1')!.push({ type: 'snapshot', records: [turnEvent('turn/start')] })
    await settle()
    globalFeed.push(emit('api-session/status', 's1', false))
    follows.get('s1')!.push(turnEvent('turn/end', { reason: 'completed' }))
    await settle(150)
    tracker.stop()
    expect(reports.map((r) => [r.state, r.revision])).toEqual([['running', 1], ['done', 2]])
  })

  it('closes a turn as ended when the session stops and no turn/end follows', async () => {
    const { tracker, globalFeed, follows, reports } = harness()
    await settle()
    globalFeed.push(emit('api-session/added', { sessionId: 's1', running: true }))
    await settle()
    follows.get('s1')!.push({ type: 'snapshot', records: [turnEvent('turn/start')] })
    await settle()
    globalFeed.push(emit('api-session/status', 's1', false))
    await settle(10)
    expect(reports.map((r) => r.state)).toEqual(['running'])
    await settle(150)
    tracker.stop()
    expect(reports.map((r) => [r.state, r.revision])).toEqual([['running', 1], ['ended', 2]])
    expect(reports[1]!.runRef).toBe(reports[0]!.runRef)
  })

  it('keeps the turn open when the session reports running again within the grace period', async () => {
    const { tracker, globalFeed, follows, reports } = harness()
    await settle()
    globalFeed.push(emit('api-session/added', { sessionId: 's1', running: true }))
    await settle()
    follows.get('s1')!.push({ type: 'snapshot', records: [turnEvent('turn/start')] })
    await settle()
    globalFeed.push(emit('api-session/status', 's1', false), emit('api-session/status', 's1', true))
    await settle(150)
    expect(reports.map((r) => r.state)).toEqual(['running'])
    tracker.stop()
  })

  it('closes the previous turn as ended when a new turn starts in the same session', async () => {
    const { tracker, globalFeed, follows, reports } = harness()
    await settle()
    globalFeed.push(emit('api-session/added', { sessionId: 's1', running: true }))
    await settle()
    follows.get('s1')!.push({ type: 'snapshot', records: [turnEvent('turn/start')] })
    await settle()
    follows.get('s1')!.push(turnEvent('turn/start'))
    await settle()
    tracker.stop()
    // tracker.stop() then closes the second turn as ended too.
    expect(reports.map((r) => [r.state, r.revision])).toEqual([['running', 1], ['ended', 2], ['running', 1], ['ended', 2]])
    expect(reports[2]!.runRef).not.toBe(reports[0]!.runRef)
    expect(reports[1]!.runRef).toBe(reports[0]!.runRef)
    expect(reports[3]!.runRef).toBe(reports[2]!.runRef)
  })

  it('closes a turn as ended when the follow stream closes on its own', async () => {
    const { tracker, globalFeed, follows, reports } = harness()
    await settle()
    globalFeed.push(emit('api-session/added', { sessionId: 's1', running: true }))
    await settle()
    const feed = follows.get('s1')!
    feed.push({ type: 'snapshot', records: [turnEvent('turn/start')] })
    await settle()
    feed.closed = true
    feed.push()
    await settle()
    tracker.stop()
    expect(reports.map((r) => [r.state, r.revision])).toEqual([['running', 1], ['ended', 2]])
  })
})
