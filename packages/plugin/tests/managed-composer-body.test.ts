import { afterEach, describe, expect, it, vi } from 'vitest'
import { createManagedComposer, type ManagedComposerDependencies } from '../src/client/managed-composer/managed-composer.js'
import type { ClientReact } from '../src/client/types.js'
import type { ModelDirectoryLike } from '../src/client/managed-composer/composer-model.js'

type Node = { type: unknown; props: Record<string, any>; children: unknown[] }
/**
 * Same minimal React stand-in as managed-agent-ui.test.ts, plus effect cleanup
 * collection: the composer polls chatState on an interval, so tests must unmount
 * to clear the timer instead of leaking it into the next case.
 */
function harness() {
  const values: any[] = [], deps: unknown[][] = [], effects: Array<() => void> = [], cleanups: Array<() => void> = []
  let index = 0
  const React = {
    createElement: (type: unknown, props: Record<string, unknown> | null, ...children: unknown[]) => ({ type, props: props ?? {}, children }),
    useState(initial: unknown) {
      const i = index++
      if (!(i in values)) values[i] = typeof initial === 'function' ? initial() : initial
      return [values[i], (next: any) => { values[i] = typeof next === 'function' ? next(values[i]) : next }]
    },
    useRef(initial: unknown) { const i = index++; return values[i] ??= { current: initial } },
    useEffect(effect: () => void, next: unknown[]) {
      const i = index++
      if (!deps[i] || next.some((value, n) => value !== deps[i][n])) {
        deps[i] = next
        effects.push(() => {
          // React cleans up the previous session's effect before installing the next one.
          cleanups[i]?.()
          delete cleanups[i]
          const cleanup = effect()
          if (typeof cleanup === 'function') cleanups[i] = cleanup
        })
      }
    },
  } as unknown as ClientReact
  return {
    React,
    render(component: () => unknown) { index = 0; const result = component(); effects.splice(0).forEach(effect => effect()); return result },
    unmount() { cleanups.splice(0).forEach(cleanup => cleanup()) },
  }
}
function nodes(root: unknown): Node[] {
  if (!root || typeof root !== 'object' || !('children' in root)) return []
  const node = root as Node
  // The composer renders child components (the model menu) as component nodes; render them so
  // their output is inspectable here as it is in the real React tree.
  const children = typeof node.type === 'function' ? [(node.type as (props: unknown) => unknown)(node.props)] : node.children
  return [node, ...children.flatMap(nodes)]
}
const flush = () => new Promise<void>(resolve => setImmediate(resolve))
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** Fixtures register here so each case clears the composer's chatState interval. */
const mounted: Array<() => void> = []
afterEach(() => { mounted.splice(0).forEach(unmount => unmount()); vi.useRealTimers() })

function fixture(options: { chinese?: boolean; chatState?: () => Promise<unknown>; prompt?: (payload: Record<string, unknown>) => Promise<unknown>; modelDirectory?: (sessionId: string) => ModelDirectoryLike } = {}) {
  const call = vi.fn(async (endpoint: string, payload: Record<string, unknown>): Promise<unknown> => {
    if (endpoint === 'managedAgent/chatState') return options.chatState ? options.chatState() : { questions: [], queue: [], paused: false }
    if (endpoint === 'session/prompt') return options.prompt ? options.prompt(payload) : { accepted: true }
    if (endpoint === 'session/cancel') return { accepted: true }
    if (endpoint === 'session/updateQueue') return { accepted: true }
    if (endpoint === 'managedAgent.resumeQueue') return { accepted: true }
    throw new Error(`unexpected endpoint ${endpoint}`)
  })
  const deps: ManagedComposerDependencies = {
    prompt: payload => call('session/prompt', payload),
    cancel: sessionId => call('session/cancel', { sessionId }),
    removeFromQueue: (sessionId, requestId) => call('session/updateQueue', { sessionId, itemId: requestId, action: { kind: 'remove' } }),
    resumeQueue: sessionId => call('managedAgent.resumeQueue', { sessionId }),
    chatState: sessionId => call('managedAgent/chatState', { sessionId }),
    newRequestId: () => crypto.randomUUID(),
    ...(options.modelDirectory === undefined ? {} : { modelDirectory: options.modelDirectory }),
  }
  const h = harness()
  mounted.push(() => h.unmount())
  const Composer = createManagedComposer(h.React, options.chinese === true, deps)
  const render = (sessionId = 'managed-1') => h.render(() => Composer({ sessionId }))
  const find = (root: unknown, predicate: (node: Node) => boolean) => { const node = nodes(root).find(predicate); expect(node, 'node').toBeDefined(); return node! }
  const textarea = (root: unknown) => find(root, node => node.type === 'textarea')
  const sendButton = (root: unknown) => find(root, node => node.type === 'button' && node.props['data-testid'] === 'managed-composer-send')
  const stopButton = (root: unknown) => nodes(root).find(node => node.type === 'button' && node.props['data-testid'] === 'managed-composer-stop')
  const alerts = (root: unknown) => nodes(root).filter(node => node.props.role === 'alert').flatMap(node => node.children)
  const type = (root: unknown, text: string) => textarea(root).props.onChange({ target: { value: text } })
  const key = (root: unknown, event: Partial<{ key: string; shiftKey: boolean; isComposing: boolean }>) => textarea(root).props.onKeyDown({ preventDefault: vi.fn(), ...event })
  return { ...h, call, render, textarea, sendButton, stopButton, alerts, type, key }
}

describe('managed composer body', () => {
  it('keeps the takeover container, session id and a textarea bound to the draft', () => {
    const f = fixture({ chinese: true })
    const root = f.render('managed-1')
    const container = nodes(root).find(node => node.props['data-testid'] === 'managed-composer')
    expect(container).toBeDefined()
    expect(container!.props['data-session-id']).toBe('managed-1')
    expect(f.textarea(root).props.value).toBe('')
    f.type(root, 'hello')
    expect(f.textarea(f.render()).props.value).toBe('hello')
  })

  it('sends text on Enter with a fresh requestId and clears the draft on success', async () => {
    const f = fixture()
    let root = f.render()
    f.type(root, '  hello world  ')
    root = f.render()
    f.key(root, { key: 'Enter' })
    await flush(); root = f.render()
    const sends = f.call.mock.calls.filter(([endpoint]) => endpoint === 'session/prompt')
    expect(sends).toHaveLength(1)
    const [endpoint, payload] = sends[0]!
    expect(endpoint).toBe('session/prompt')
    expect(payload).toEqual({ sessionId: 'managed-1', requestId: expect.stringMatching(UUID), content: [{ type: 'text', text: 'hello world' }] })
    expect(f.textarea(root).props.value).toBe('')
  })

  it('inserts a newline on Shift+Enter and does not send', async () => {
    const f = fixture()
    let root = f.render()
    f.type(root, 'line one')
    f.key(root, { key: 'Enter', shiftKey: true })
    await flush(); root = f.render()
    expect(f.call.mock.calls.filter(([endpoint]) => endpoint === 'session/prompt')).toHaveLength(0)
    // The textarea keeps the browser default (a newline); the model only sees the draft when sent.
    expect(f.textarea(root).props.value).toBe('line one')
  })

  it('does not send blank text and disables the send button while the draft is blank', async () => {
    const f = fixture()
    let root = f.render()
    f.type(root, '   \n  ')
    root = f.render()
    expect(f.sendButton(root).props.disabled).toBe(true)
    f.key(root, { key: 'Enter' })
    f.sendButton(root).props.onClick()
    await flush()
    expect(f.call.mock.calls.filter(([endpoint]) => endpoint === 'session/prompt')).toHaveLength(0)
  })

  it('sends from the send button as well and trims the text', async () => {
    const f = fixture()
    let root = f.render()
    f.type(root, '  via button  ')
    root = f.render()
    expect(f.sendButton(root).props.disabled).toBe(false)
    f.sendButton(root).props.onClick()
    await flush()
    expect(f.call).toHaveBeenCalledWith('session/prompt', { sessionId: 'managed-1', requestId: expect.stringMatching(UUID), content: [{ type: 'text', text: 'via button' }] })
  })

  it('disables send while a prompt is in flight so the same draft cannot be submitted twice', async () => {
    let resolve!: (value: unknown) => void
    const f = fixture({ prompt: () => new Promise(done => { resolve = done }) })
    let root = f.render()
    f.type(root, 'slow')
    root = f.render()
    f.key(root, { key: 'Enter' })
    root = f.render()
    expect(f.sendButton(root).props.disabled).toBe(true)
    f.sendButton(root).props.onClick()
    await flush()
    expect(f.call.mock.calls.filter(([endpoint]) => endpoint === 'session/prompt')).toHaveLength(1)
    resolve({ accepted: true })
    await flush(); root = f.render()
    expect(f.sendButton(root).props.disabled).toBe(true) // draft is empty now
    expect(f.textarea(root).props.value).toBe('')
  })

  it('does not carry text or a late send acknowledgement into another session', async () => {
    let finish!: (value: unknown) => void
    const f = fixture({ prompt: () => new Promise(resolve => { finish = resolve }) })
    f.type(f.render(), 'first')
    f.key(f.render(), { key: 'Enter' })
    f.render('second')
    expect(f.textarea(f.render('second')).props.value).toBe('')
    f.type(f.render('second'), 'second draft')
    finish({ accepted: true })
    await flush()
    expect(f.textarea(f.render('second')).props.value).toBe('second draft')
  })

  it('keeps the draft and shows the reason when the session is busy', async () => {
    const f = fixture({ prompt: async () => { throw new Error('MANAGED_SESSION_BUSY') }, chinese: true })
    let root = f.render()
    f.type(root, 'busy text')
    root = f.render()
    f.key(root, { key: 'Enter' })
    await flush(); root = f.render()
    expect(f.textarea(root).props.value).toBe('busy text')
    expect(f.alerts(root).some(text => String(text).includes('会话正忙') && String(text).includes('停止'))).toBe(true)
    expect(f.sendButton(root).props.disabled).toBe(false)
  })

  it('never resends an unknown outcome automatically and asks the user to check first', async () => {
    const f = fixture({ prompt: async () => { throw new Error('MANAGED_SEND_OUTCOME_UNKNOWN') }, chinese: true })
    let root = f.render()
    f.type(root, 'uncertain')
    root = f.render()
    f.key(root, { key: 'Enter' })
    await flush(); root = f.render()
    expect(f.call.mock.calls.filter(([endpoint]) => endpoint === 'session/prompt')).toHaveLength(1)
    expect(f.textarea(root).props.value).toBe('uncertain')
    expect(f.alerts(root).some(text => String(text).includes('结果未知') && String(text).includes('核对'))).toBe(true)
    // No retry button: the only path forward is the user deciding what to do.
    expect(nodes(root).some(node => node.type === 'button' && nodes(node).some(child => child.children.includes('重试')))).toBe(false)
  })

  it('keeps the draft and shows the message for any other failure', async () => {
    const f = fixture({ prompt: async () => { throw new Error('boom') } })
    let root = f.render()
    f.type(root, 'other')
    root = f.render()
    f.sendButton(root).props.onClick()
    await flush(); root = f.render()
    expect(f.textarea(root).props.value).toBe('other')
    expect(f.alerts(root)).toContain('boom')
  })

  it('reuses the requestId when the same draft is retried after a failure', async () => {
    let fail = true
    const f = fixture({ prompt: async () => { if (fail) throw new Error('lost'); return { accepted: true } } })
    let root = f.render()
    f.type(root, 'same draft')
    root = f.render()
    f.key(root, { key: 'Enter' })
    await flush(); root = f.render()
    fail = false
    f.sendButton(root).props.onClick()
    await flush()
    const sends = f.call.mock.calls.filter(([endpoint]) => endpoint === 'session/prompt')
    expect(sends).toHaveLength(2)
    expect(sends[0]![1].requestId).toBe(sends[1]![1].requestId)
  })

  it('uses a new requestId once the draft text changes', async () => {
    let fail = true
    const f = fixture({ prompt: async () => { if (fail) throw new Error('lost'); return { accepted: true } } })
    let root = f.render()
    f.type(root, 'first')
    root = f.render()
    f.key(root, { key: 'Enter' })
    await flush(); root = f.render()
    fail = false
    f.type(root, 'second')
    root = f.render()
    f.sendButton(root).props.onClick()
    await flush()
    const sends = f.call.mock.calls.filter(([endpoint]) => endpoint === 'session/prompt')
    expect(sends[0]![1].requestId).not.toBe(sends[1]![1].requestId)
  })

  it('issues a new requestId when the same text is sent again after a successful send', async () => {
    // A second identical message is a new message, not a retry; reusing the id would make the Host dedupe it away.
    const f = fixture()
    let root = f.render()
    f.type(root, 'again')
    root = f.render()
    f.key(root, { key: 'Enter' })
    await flush(); root = f.render()
    f.type(root, 'again')
    root = f.render()
    f.key(root, { key: 'Enter' })
    await flush()
    const sends = f.call.mock.calls.filter(([endpoint]) => endpoint === 'session/prompt')
    expect(sends).toHaveLength(2)
    expect(sends[0]![1].requestId).not.toBe(sends[1]![1].requestId)
  })

  it('treats a queued acceptance as sent: clears the draft and says so', async () => {
    const f = fixture({ prompt: async () => ({ accepted: true, queued: true }), chinese: true })
    let root = f.render()
    f.type(root, 'later')
    root = f.render()
    f.key(root, { key: 'Enter' })
    await flush(); root = f.render()
    expect(f.textarea(root).props.value).toBe('')
    expect(nodes(root).some(node => node.children.includes('已排队'))).toBe(true)
  })

  it('renders Chinese or English copy from the chinese flag', () => {
    const zh = fixture({ chinese: true }), en = fixture({ chinese: false })
    expect(nodes(zh.render()).some(node => node.children.includes('发送'))).toBe(true)
    expect(nodes(en.render()).some(node => node.children.includes('Send'))).toBe(true)
    expect(nodes(en.render()).some(node => node.children.includes('发送'))).toBe(false)
  })

  it('polls chatState every second and shows a stop button while the session is running', async () => {
    vi.useFakeTimers()
    let running = false
    const f = fixture({ chatState: async () => ({ questions: [], queue: running ? [{ requestId: 'q', state: 'dispatching' }] : [], paused: false }) })
    let root = f.render()
    await vi.advanceTimersByTimeAsync(0)
    root = f.render()
    expect(f.stopButton(root)).toBeUndefined()
    running = true
    await vi.advanceTimersByTimeAsync(1000)
    root = f.render()
    expect(f.stopButton(root)).toBeDefined()
    f.stopButton(root)!.props.onClick()
    await vi.advanceTimersByTimeAsync(0)
    expect(f.call).toHaveBeenCalledWith('session/cancel', { sessionId: 'managed-1' })
  })

  it('does not treat a paused queue as a running session', async () => {
    // `paused` means "the queue is held" (after a stop or a Host restart), not "a turn is running".
    const f = fixture({ chatState: async () => ({ questions: [], queue: [{ requestId: 'q', state: 'queued' }], paused: true }) })
    let root = f.render()
    await flush()
    root = f.render()
    expect(f.stopButton(root)).toBeUndefined()
  })

  it('renders queued rows in a dock above the composer instead of a tiny notice', async () => {
    const f = fixture({ chatState: async () => ({ questions: [], queue: [
      { requestId: 'one', state: 'queued', content: [{ type: 'text', text: 'first pending' }] },
      { requestId: 'two', state: 'queued', content: [{ type: 'text', text: 'second' }, { type: 'image', attachment: { mediaType: 'image/png', bytes: 70 } }] },
    ], paused: false }) })
    let root = f.render()
    await flush()
    root = f.render()
    const dock = nodes(root).find(node => node.props['data-testid'] === 'managed-queue-dock')
    expect(dock).toBeDefined()
    const previews = nodes(root).filter(node => node.props.className === 'xcodexManagedQueuePreview').flatMap(node => node.children)
    expect(previews).toContain('first pending')
    // A text-plus-image row names its pictures; the fixture renders English.
    expect(previews.some(child => typeof child === 'string' && child.includes('1 image'))).toBe(true)
  })

  it('removes a queued row through session/updateQueue and clears it on the next poll', async () => {
    vi.useFakeTimers()
    let queued = true
    const f = fixture({ chatState: async () => ({ questions: [], queue: queued ? [{ requestId: 'q', state: 'queued', content: [{ type: 'text', text: 'pending' }] }] : [], paused: false }) })
    let root = f.render()
    await vi.advanceTimersByTimeAsync(0)
    root = f.render()
    const remove = nodes(root).find(node => node.props['data-testid'] === 'managed-queue-remove')
    expect(remove).toBeDefined()
    remove!.props.onClick()
    await vi.advanceTimersByTimeAsync(0)
    expect(f.call).toHaveBeenCalledWith('session/updateQueue', { sessionId: 'managed-1', itemId: 'q', action: { kind: 'remove' } })
    // The Host has spliced the queue; the next 1s poll drops the row and the dock.
    queued = false
    await vi.advanceTimersByTimeAsync(1000)
    root = f.render()
    expect(nodes(root).find(node => node.props['data-testid'] === 'managed-queue-dock')).toBeUndefined()
  })

  it('offers resume next to the rows when the queue is paused, not in the session header', async () => {
    const f = fixture({ chatState: async () => ({ questions: [], queue: [{ requestId: 'q', state: 'queued', content: [{ type: 'text', text: 'pending' }] }], paused: true }) })
    let root = f.render()
    await flush()
    root = f.render()
    const resume = nodes(root).find(node => node.props['data-testid'] === 'managed-queue-resume')
    expect(resume).toBeDefined()
    const resumeButton = nodes(root).find(node => node.type === 'button' && (node.children ?? []).includes('Resume queued messages'))
    resumeButton!.props.onClick()
    await flush()
    expect(f.call).toHaveBeenCalledWith('managedAgent.resumeQueue', { sessionId: 'managed-1' })
  })

  it('hides the queue dock and resume affordance when nothing is queued', async () => {
    const f = fixture()
    let root = f.render()
    await flush()
    root = f.render()
    expect(nodes(root).find(node => node.props['data-testid'] === 'managed-queue-dock')).toBeUndefined()
    expect(nodes(root).find(node => node.props['data-testid'] === 'managed-queue-resume')).toBeUndefined()
  })

  it('shows a stop button for a turn that is running with no queued item, as after a page reload', async () => {
    // After a reload nothing is in flight on the client and the queue is empty, yet the Agent is
    // still working. Only the Host's `running` flag can say so; without it the turn could not be stopped.
    const f = fixture({ chatState: async () => ({ questions: [], queue: [], paused: false, running: true }) })
    let root = f.render()
    await flush()
    root = f.render()
    expect(f.stopButton(root)).toBeDefined()
    f.stopButton(root)!.props.onClick()
    await flush()
    expect(f.call).toHaveBeenCalledWith('session/cancel', { sessionId: 'managed-1' })
  })

  it('hides the stop button once the Host reports the turn has ended', async () => {
    vi.useFakeTimers()
    let running = true
    const f = fixture({ chatState: async () => ({ questions: [], queue: [], paused: false, running }) })
    let root = f.render()
    await vi.advanceTimersByTimeAsync(0)
    root = f.render()
    expect(f.stopButton(root)).toBeDefined()
    running = false
    await vi.advanceTimersByTimeAsync(1000)
    root = f.render()
    expect(f.stopButton(root)).toBeUndefined()
  })

  it('shows the stop button during the prompt flight even when chatState has no signal yet', async () => {
    let resolve!: (value: unknown) => void
    const f = fixture({ prompt: () => new Promise(done => { resolve = done }), chatState: async () => ({ questions: [], queue: [], paused: false }) })
    let root = f.render()
    expect(f.stopButton(root)).toBeUndefined()
    f.type(root, 'in flight')
    root = f.render()
    f.key(root, { key: 'Enter' })
    root = f.render()
    expect(f.stopButton(root)).toBeDefined()
    resolve({ accepted: true })
    await flush(); root = f.render()
    expect(f.stopButton(root)).toBeUndefined()
  })

  it('renders the model menu in the composer when the session has a model directory', async () => {
    // Taking over the composer removed DSH's own model button, so the plugin composer carries one.
    let state: Record<string, unknown> = { current: { provider: 'codex', model: 'saved-model' }, groups: [], status: 'idle', error: null }
    const load = vi.fn(async () => state)
    const select = vi.fn(async (next: Record<string, unknown>) => { state = { ...state, current: next }; return { ok: true } })
    const modelDirectory = () => ({ store: { getSnapshot: () => state, subscribe: () => () => {} }, load, select })
    const f = fixture({ modelDirectory })
    let root = f.render()
    await flush()
    root = f.render()
    const button = nodes(root).find(node => node.type === 'button' && node.props['data-testid'] === 'managed-composer-model')
    expect(button, 'model button').toBeDefined()
    expect(button!.children).toContain('saved-model')
    // The catalog is not read until the menu opens.
    expect(load).not.toHaveBeenCalled()
  })

  it('omits the model menu when the session has no model directory', async () => {
    const f = fixture()
    let root = f.render()
    await flush()
    root = f.render()
    expect(nodes(root).some(node => node.props['data-testid'] === 'managed-composer-model')).toBe(false)
  })
})
