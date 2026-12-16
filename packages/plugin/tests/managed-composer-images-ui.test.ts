import { afterEach, describe, expect, it, vi } from 'vitest'
import { createManagedComposer, type ManagedComposerDependencies } from '../src/client/managed-composer/managed-composer.js'
import type { ImageLimits } from '../src/client/managed-composer/composer-images.js'
import type { ClientReact } from '../src/client/types.js'

// The plugin composer with images wired in: a pasted image is shown as pending, travels with the
// text in prompt order, survives a failed send, and can be removed before sending.

type Node = { type: unknown; props: Record<string, any>; children: unknown[] }
function harness() {
  const values: any[] = [], deps: unknown[][] = [], effects: Array<() => void> = []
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
      if (!deps[i] || next.some((value, n) => value !== deps[i][n])) { deps[i] = next; effects.push(effect) }
    },
  } as unknown as ClientReact
  const cleanups: Array<() => void> = []
  return { React, cleanups, render(component: () => unknown) { index = 0; const result = component(); effects.splice(0).forEach(effect => { const cleanup = effect(); if (typeof cleanup === 'function') cleanups.push(cleanup) }); return result } }
}
function nodes(root: unknown): Node[] {
  if (!root || typeof root !== 'object' || !('children' in root)) return []
  const node = root as Node
  return [node, ...node.children.flatMap(nodes)]
}
const flush = () => new Promise<void>(resolve => setImmediate(resolve))
// Reading an image file settles over several ticks; wait until the predicate holds.
const until = async (predicate: () => boolean) => {
  for (let i = 0; i < 20 && !predicate(); i++) await flush()
}
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
const PNG_BYTES = new Uint8Array(Buffer.from(PNG, 'base64'))
const imageFile = (name = 'shot.png', type = 'image/png', bytes = PNG_BYTES) => ({ name, type, size: bytes.byteLength, arrayBuffer: async () => bytes.buffer.slice(0) })
// A FileList as the browser exposes it: indexable by position, with length and item().
const fileList = (files: unknown[]) => { const list = { length: files.length, item: (index: number) => files[index] ?? null }; Object.assign(list, files); return list }

afterEach(() => { vi.useRealTimers() })

function fixture(options: { agent?: string; lookup?: ManagedComposerDependencies['imageLimits']; subscribeCapabilities?: ManagedComposerDependencies['subscribeCapabilities']; imageLimits?: ImageLimits; prompt?: (payload: Record<string, unknown>) => Promise<unknown>; chinese?: boolean; onLimitsRequested?: (resolve: (value: ImageLimits) => void) => void } = {}) {
  // A managed agent that accepts images publishes limits; the fixture defaults to the standard set.
  const limits = options.imageLimits ?? { maxImageBytes: 8 * 1024 * 1024, maxImagesPerMessage: 4, maxMessageImageBytes: 32 * 1024 * 1024, mediaTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] }
  const call = vi.fn(async (endpoint: string, payload: Record<string, unknown>): Promise<unknown> => {
    if (endpoint === 'managedAgent/chatState') return { questions: [], queue: [], paused: false, running: false }
    if (endpoint === 'session/prompt') return options.prompt ? options.prompt(payload) : { accepted: true }
    if (endpoint === 'session/cancel') return { accepted: true }
    throw new Error(`unexpected endpoint ${endpoint}`)
  })
  const deps: ManagedComposerDependencies = {
    prompt: payload => call('session/prompt', payload),
    cancel: sessionId => call('session/cancel', { sessionId }),
    chatState: sessionId => call('managedAgent/chatState', { sessionId }),
    newRequestId: () => crypto.randomUUID(),
    ...(options.subscribeCapabilities ? { subscribeCapabilities: options.subscribeCapabilities } : {}),
    agentId: () => options.agent,
    imageLimits: options.lookup ?? (() => new Promise(resolve => { if (options.onLimitsRequested) options.onLimitsRequested(resolve); else resolve(limits) })),
  }
  const h = harness()
  const Composer = createManagedComposer(h.React, options.chinese === true, deps)
  const render = () => h.render(() => Composer({ sessionId: 'managed-1' }))
  const textarea = (root: unknown) => nodes(root).find(node => node.type === 'textarea')!
  const sendButton = (root: unknown) => nodes(root).find(node => node.type === 'button' && node.props['data-testid'] === 'managed-composer-send')!
  const pending = (root: unknown) => nodes(root).filter(node => node.props['data-testid'] === 'managed-composer-image')
  const pasteZone = (root: unknown) => nodes(root).find(node => typeof node.props.onPaste === 'function' && node.props['data-testid'] === 'managed-composer')!
  const paste = async (root: unknown, files: unknown[]) => {
    // The session's limits load asynchronously; a user cannot paste before the composer settles.
    await flush()
    const settled = render()
    // A real DataTransferItem exposes `kind`, `type` and `getAsFile`.
    pasteZone(settled).props.onPaste({ clipboardData: { items: files.map(file => ({ kind: 'file', type: (file as { type: string }).type, getAsFile: () => file })) }, preventDefault: vi.fn() })
    for (let i = 0; i < 20; i++) {
      await flush()
      const next = render()
      if (pending(next).length > 0 || nodes(next).some(node => node.props.role === 'alert')) break
    }
  }
  return { ...h, call, render, textarea, sendButton, pending, paste }
}

describe('managed composer images', () => {
  it('adds a pasted image to the pending strip and sends it with the text in order', async () => {
    const f = fixture()
    let root = f.render()
    await f.paste(root, [imageFile()])
    root = f.render()
    expect(f.pending(root)).toHaveLength(1)
    f.textarea(root).props.onChange({ target: { value: 'describe this' } })
    root = f.render()
    await f.sendButton(root).props.onClick()
    expect(f.call).toHaveBeenCalledWith('session/prompt', expect.objectContaining({ content: [
      { type: 'image', mediaType: 'image/png', data: PNG }, { type: 'text', text: 'describe this' },
    ] }))
    root = f.render()
    expect(f.pending(root)).toHaveLength(0)
  })

  it('sends an image alone when there is no text', async () => {
    const f = fixture()
    let root = f.render()
    await f.paste(root, [imageFile()])
    root = f.render()
    // No text: Enter in the empty editor still sends, because the images carry the message.
    f.textarea(root).props.onKeyDown({ key: 'Enter', preventDefault: vi.fn() })
    expect(f.call).toHaveBeenCalledWith('session/prompt', expect.objectContaining({ content: [{ type: 'image', mediaType: 'image/png', data: PNG }] }))
  })

  it('keeps the pending image when the send fails so nothing is lost', async () => {
    const f = fixture({ prompt: async () => { throw new Error('MANAGED_SESSION_BUSY') } })
    let root = f.render()
    await f.paste(root, [imageFile()])
    root = f.render()
    f.textarea(root).props.onChange({ target: { value: 'describe this' } })
    root = f.render()
    await f.sendButton(root).props.onClick()
    root = f.render()
    expect(f.pending(root)).toHaveLength(1)
    expect(f.textarea(root).props.value).toBe('describe this')
  })

  it('lets the user remove a pending image before sending', async () => {
    const f = fixture()
    let root = f.render()
    await f.paste(root, [imageFile()])
    root = f.render()
    expect(f.pending(root)).toHaveLength(1)
    nodes(root).find(node => node.props['data-testid'] === 'managed-composer-image-remove')!.props.onClick()
    await flush()
    root = f.render()
    expect(f.pending(root)).toHaveLength(0)
  })

  it('refuses an image the session limits do not allow and says why, without sending', async () => {
    // The limit is one image of at most 8 bytes, which the test image exceeds.
    const f = fixture({ imageLimits: { maxImagesPerMessage: 1, maxImageBytes: 8, maxMessageImageBytes: 32, mediaTypes: ['image/png'] }, chinese: true })
    let root = f.render()
    await f.paste(root, [imageFile()])
    root = f.render()
    expect(f.pending(root)).toHaveLength(0)
    expect(nodes(root).some(node => node.props.role === 'alert' && node.children.some(text => String(text).includes('单张图片不能超过 8 B')))).toBe(true)
    expect(f.call).not.toHaveBeenCalledWith('session/prompt', expect.anything())
  })

  it('activates the picker when the managed projection arrives after mount', async () => {
    let refresh!: () => void
    let release!: (value: ImageLimits) => void
    const f = fixture({
      subscribeCapabilities: listener => { refresh = listener; return () => {} },
      onLimitsRequested: resolve => { release = resolve },
    })
    const picker = () => nodes(f.render()).find(node => node.props['data-testid'] === 'managed-composer-image-pick')
    expect(picker()).toBeUndefined()
    refresh()
    release({ maxImagesPerMessage: 1, maxImageBytes: 1024, maxMessageImageBytes: 1024, mediaTypes: ['image/png'] })
    await flush()
    expect(picker()).toBeDefined()
  })

  it('allows an image drag before the browser exposes the file bytes', () => {
    const f = fixture()
    const preventDefault = vi.fn()
    const getAsFile = vi.fn(() => null)
    nodes(f.render()).find(node => node.props.onDragOver)!.props.onDragOver({
      dataTransfer: { items: [{ kind: 'file', type: 'image/png', getAsFile }] }, preventDefault,
    })
    expect(preventDefault).toHaveBeenCalledOnce()
    expect(getAsFile).not.toHaveBeenCalled()
  })

  it('accepts an image dropped on the composer and sends it with the text', async () => {
    const f = fixture()
    f.render()
    await flush()
    let root = f.render()
    // A drop carries a DataTransfer, the same shape as a paste.
    nodes(root).find(node => node.props['data-testid'] === 'managed-composer')!.props.onDrop({ dataTransfer: { files: fileList([imageFile()]) }, preventDefault: vi.fn() })
    await until(() => f.pending(f.render()).length > 0)
    root = f.render()
    expect(f.pending(root)).toHaveLength(1)
    f.textarea(root).props.onChange({ target: { value: 'from a drop' } })
    root = f.render()
    await f.sendButton(root).props.onClick()
    expect(f.call).toHaveBeenCalledWith('session/prompt', expect.objectContaining({ content: [{ type: 'image', mediaType: 'image/png', data: PNG }, { type: 'text', text: 'from a drop' }] }))
  })

  it('offers a file picker and adds the images chosen in it', async () => {
    const f = fixture()
    f.render()
    await flush()
    let root = f.render()
    const input = nodes(root).find(node => node.type === 'input' && node.props.type === 'file')
    expect(input, 'file input').toBeDefined()
    expect(input!.props.accept).toContain('image/png')
    input!.props.onChange({ target: { files: fileList([imageFile('picked.png')]), value: 'C:\\fakepath\\picked.png' } })
    await until(() => f.pending(f.render()).length > 0)
    root = f.render()
    expect(f.pending(root)).toHaveLength(1)
  })

  it('ignores a drop or a pick that carries no image, without blocking the drop', async () => {
    const f = fixture()
    f.render()
    await flush()
    let root = f.render()
    const prevented = vi.fn()
    // A text drop is left to the browser: the composer neither adds anything nor claims the event.
    nodes(root).find(node => node.props['data-testid'] === 'managed-composer')!.props.onDrop({ dataTransfer: { files: fileList([{ name: 'notes.txt', type: 'text/plain', size: 3 }]) }, preventDefault: prevented })
    await flush()
    expect(f.pending(f.render())).toHaveLength(0)
    expect(prevented).not.toHaveBeenCalled()
  })

  it.each(['claude', 'codex'])('allows picking before %s projections arrive and distinguishes an unavailable host', async agent => {
    const lookup = vi.fn(async () => undefined)
    const f = fixture({ agent, lookup, chinese: true })
    const input = nodes(f.render()).find(n => n.props['data-testid'] === 'managed-composer-image-input')!
    input.props.onChange({ target: { files: fileList([imageFile()]), value: 'shot.png' } })
    await flush()
    expect(lookup).toHaveBeenCalledWith('managed-1', true)
    expect(nodes(f.render()).find(n => n.props.role === 'alert')?.children[0]).toContain('附件服务')
    expect(f.pending(f.render())).toHaveLength(0)
  })

  it('keeps the first paste while waiting for image limits', async () => {
    // The fixture holds the limits back until the test releases them, so the paste lands while pending.
    let release!: (value: ImageLimits) => void
    const f = fixture({ onLimitsRequested: resolve => { release = resolve }, chinese: true })
    f.render()
    await flush()
    const root = f.render()
    nodes(root).find(node => node.props['data-testid'] === 'managed-composer')!.props.onPaste({ clipboardData: { items: [{ kind: 'file', type: 'image/png', getAsFile: () => imageFile() }] }, preventDefault: vi.fn() })
    release({ maxImageBytes: 8 * 1024 * 1024, maxImagesPerMessage: 4, maxMessageImageBytes: 32 * 1024 * 1024, mediaTypes: ['image/png'] })
    await until(() => f.pending(f.render()).length > 0)
    expect(f.pending(f.render())).toHaveLength(1)
    expect(nodes(f.render()).some(node => node.props.role === 'alert')).toBe(false)
  })
})
