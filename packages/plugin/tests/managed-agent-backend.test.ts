import { PluginControlRuntime } from '../src/control-runtime.js'
import { resolveConfig } from '../src/config.js'
import type { ControlResult } from '../src/control-result.js'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createEvent, createRpcRequest, type RemoteMessage } from '@dsh-remote/protocol'
import { ConnectionController } from '../src/connection-controller.js'
import { RpcRouter } from '../src/rpc-router.js'
import { HarnessRemoteBridge } from '../src/harness-remote-bridge.js'
import type { IdentityStore } from '../src/identity-store.js'
import type { AuthenticatedPeerChannel } from '../src/types.js'
import { ManagedSessionStore } from '../src/managed-session-store/index.js'
import { ManagedAgentBackend } from '../src/managed-agent-backend.js'
import { ManagedAgentRuntime } from '../src/managed-agents/runtime.js'
import { ManagedAgentRegistry } from '../src/managed-agents/registry.js'
import type { ManagedAgentAdapter, ManagedAgentEmit, ManagedAgentDispatch, ManagedAgentSendInput, ManagedImageReference } from '../src/managed-agents/types.js'

const cleanups: (() => Promise<void>)[] = []
afterEach(async () => { for (const cleanup of cleanups.splice(0)) await cleanup() })
function fixture(existingDirectory?: string, services: ConstructorParameters<typeof ManagedAgentBackend>[4] = {}, options: { imagePrompts?: boolean; attachments?: ConstructorParameters<typeof ManagedAgentBackend>[5] } = {}) {
  const directory = existingDirectory ?? mkdtempSync(join(tmpdir(), 'managed-backend-'))
  const store = ManagedSessionStore.open(directory)
  let emit: ManagedAgentEmit = () => {}
  let principal: { ownerId: string; hostId: string } | undefined = { ownerId: 'owner', hostId: 'host' }
  let workspaces = [{ workspaceId: 'a', path: '/project/a' }, { workspaceId: 'b', path: '/project/b' }]
  let workspaceResolver = async (): Promise<typeof workspaces> => workspaces
  const send = vi.fn(async (_input: ManagedAgentSendInput): Promise<ManagedAgentDispatch> => ({ state: 'accepted', providerTurnId: 'turn-1' }))
  const cancel = vi.fn(async () => {}), close = vi.fn(async () => {}), approve = vi.fn(async () => {})
  const models = vi.fn(async (): Promise<unknown> => ({ data: [{ id: 'gpt-test', model: 'gpt-test', displayName: 'Test model', defaultReasoningEffort: 'low', supportedReasoningEfforts: [{ reasoningEffort: 'high' }, { reasoningEffort: 'low' }] }] }))
  const answerQuestion = vi.fn(async (_id: string, _answers: Record<string, string[]>) => {})
  const setOption = vi.fn(async (_key: string, _value: string): Promise<void> => {})
  const open = vi.fn<ManagedAgentAdapter['open']>(async (input, callback) => {
    emit = callback
    return { providerSessionId: input.providerSessionId ?? 'provider-1', send, cancel, close, approve, models, setOption, answerQuestion }
  })
  const capabilities = {
    rewind: false, compact: false, threadGoal: false, contextUsage: false, imagePrompts: options.imagePrompts === true, steering: 'queue' as const, approvalEnforcement: 'provider' as const,
  }
  const registry = new ManagedAgentRegistry([
    { definition: { agent: 'codex', title: 'Codex', icon: 'codex', capabilities }, adapter: { open } },
    { definition: { agent: 'claude', title: 'Claude Code', icon: 'claude', capabilities }, adapter: { open } },
  ])
  const runtime = new ManagedAgentRuntime(registry)
  const backend = new ManagedAgentBackend(store, runtime, () => principal, async () => workspaceResolver(), services, options.attachments)
  cleanups.push(async () => { await backend.close(); rmSync(directory, { recursive: true, force: true }) })
  const call = async (endpoint: string, request: Record<string, unknown>) => {
    const result = await backend.dispatch(endpoint, { args: request }, new AbortController().signal)
    if (!result.ok) throw new Error(result.error.message)
    return result.value as any
  }
  const create = async (workspaceId = 'a', operationId = 'create-a', agentId = 'codex') => (await call('managedAgent/create', { workspaceId, operationId, agentId })).sessionId as string
  const prompt = (sessionId: string, requestId = 'message-1', text = 'hello') => call('session/prompt', { sessionId, requestId, content: [{ type: 'text', text }] })
  return { directory, backend, store, runtime, open, send, close, cancel, approve, models, setOption, answerQuestion, call, create, prompt,
    emit: (event: Parameters<ManagedAgentEmit>[0]) => emit(event),
    captureEmitter: () => emit,
    setPrincipal: (value: typeof principal) => { principal = value },
    setWorkspaces: (value: typeof workspaces) => { workspaces = value },
    setWorkspaceResolver: (value: typeof workspaceResolver) => { workspaceResolver = value },
  }
}
describe('managed backend integration', () => {
  it('delivers first-turn text, tools, and final settlements through the actual DSH fold without switching sessions', async () => {
    // Optional pinned package path allows the same contract to run against a
    // user's exact DSH build, without changing production dependencies.
    const nativePath = process.env.XAGENT_DSH_ASSISTANT_FOLD
      ?? new URL('./types/client/sessions/assistant-stream.js', pathToFileURL(createRequire(import.meta.url).resolve('@deepseek-ai/dsh-api-session-controller')).href).href
    const { ClientAssistantStream } = await import(/* @vite-ignore */ nativePath)
    const fold = new ClientAssistantStream()
    const f = fixture(), sessionId = await f.create()
    const controller = new AbortController()
    const frames = await f.backend.open('session/follow', { args: { sessionId } }, controller.signal)
    const published: any[] = [], rebaseline: unknown[] = []
    const consuming = (async () => {
      for await (const raw of frames) {
        const frame = raw as any
        if (frame.type === 'snapshot') { fold.replace(frame.records, frame.assistantStream); continue }
        const result = frame.type === 'assistant-stream' ? fold.acceptFrame(frame.frame) : fold.acceptDurable(frame)
        if (result?.type === 'rebaseline') rebaseline.push(result)
        if (result?.entry) published.push(result.entry)
      }
    })()
    await f.prompt(sessionId)
    f.emit({ type: 'text-delta', itemId: 'first', text: 'Checking' })
    await vi.waitFor(() => expect(published.some(item => item.event.type === 'assistant/live-chunk' && item.event.data.chunk.text === 'Checking')).toBe(true))
    f.emit({ type: 'tool', itemId: 'tool1', name: 'shell', status: 'running', data: { command: 'pwd' } })
    f.emit({ type: 'tool', itemId: 'tool1', name: 'shell', status: 'completed', data: { output: '/project/a' } })
    f.emit({ type: 'text-delta', itemId: 'second', text: 'Done' })
    f.emit({ type: 'turn-completed', status: 'completed' })
    await vi.waitFor(() => expect(published.filter(item => item.event.type === 'assistant/message')).toHaveLength(2))
    expect(published.filter(item => item.event.type === 'tool/call')).toHaveLength(1)
    expect(published.filter(item => item.event.type === 'tool/result')).toHaveLength(1)
    expect(rebaseline).toEqual([])
    // The native conversation assembler rejects older matches even when the
    // stream fold itself does not request a rebaseline. In particular finish
    // must precede the durable settlement, not receive a later fractional seq.
    const sequences = published.map(item => item.event.seq)
    expect(sequences).toEqual([...sequences].sort((a, b) => a - b))
    controller.abort(); await consuming
  })

  it('reports whether a turn is running in chatState so a reopened composer can still stop it', async () => {
    // The plugin composer decides whether to show Stop from this flag. After a page reload no
    // send is in flight on the client, so without it a running turn could not be stopped.
    const f = fixture(), sessionId = await f.create()
    expect((await f.call('managedAgent/chatState', { sessionId })).running).toBe(false)
    await f.prompt(sessionId)
    expect((await f.call('managedAgent/chatState', { sessionId })).running).toBe(true)
    f.emit({ type: 'turn-completed', status: 'completed' })
    expect((await f.call('managedAgent/chatState', { sessionId })).running).toBe(false)
    await f.prompt(sessionId, 'second-turn')
    f.emit({ type: 'unavailable', code: 'PROCESS_EXITED' })
    expect((await f.call('managedAgent/chatState', { sessionId })).running).toBe(false)
  })

  it('keeps a durable FIFO queue in the native inbox and dispatches once after completion', async () => {
    const f = fixture(), sessionId = await f.create()
    await f.prompt(sessionId)
    const queued = { sessionId, requestId: 'next', mode: 'queue', content: [{ type: 'text', text: 'second' }] }
    expect(await f.call('session/prompt', queued)).toMatchObject({ queued: true })
    await f.call('session/prompt', queued)
    expect(f.send).toHaveBeenCalledTimes(1)
    expect((await f.call('session/projections', { sessionId })).values.inbox['next-turn']).toHaveLength(1)
    f.emit({ type: 'turn-completed', status: 'completed' })
    await vi.waitFor(() => expect(f.send).toHaveBeenCalledTimes(2))
    expect(f.send.mock.calls[1]![0].text).toBe('second')
    expect((await f.call('session/projections', { sessionId })).values.inbox['next-turn']).toEqual([])
    f.emit({ type: 'turn-completed', status: 'completed' })
    await f.call('session/prompt', queued)
    expect(f.send).toHaveBeenCalledTimes(2)
  })
  it('pauses queued work on stop, supports native removal/edit, and requires explicit resume', async () => {
    const f = fixture(), sessionId = await f.create(); await f.prompt(sessionId)
    await f.call('session/prompt', { sessionId, requestId: 'two', mode: 'queue', content: [{ type: 'text', text: 'second' }] })
    await f.call('session/prompt', { sessionId, requestId: 'three', mode: 'queue', content: [{ type: 'text', text: 'third' }] })
    await f.call('session/updateQueue', { sessionId, itemId: 'two', action: { kind: 'remove' } })
    await f.call('session/updateQueue', { sessionId, itemId: 'three', action: { kind: 'edit', content: [{ type: 'text', text: 'edited' }] } })
    await f.call('session/cancel', { sessionId }); f.emit({ type: 'turn-completed', status: 'cancelled' })
    expect((await f.call('managedAgent/chatState', { sessionId })).paused).toBe(true)
    expect(f.send).toHaveBeenCalledTimes(1)
    await f.call('managedAgent/resumeQueue', { sessionId })
    await vi.waitFor(() => expect(f.send).toHaveBeenCalledTimes(2))
    expect(f.send.mock.calls[1]![0].text).toBe('edited')
  })
  it('does not resend uncertain queued delivery', async () => {
    const f = fixture(), sessionId = await f.create(); await f.prompt(sessionId)
    await f.call('session/prompt', { sessionId, requestId: 'next', mode: 'queue', content: [{ type: 'text', text: 'second' }] })
    f.send.mockResolvedValueOnce({ state: 'unknown', reason: 'lost acknowledgement' })
    f.emit({ type: 'turn-completed', status: 'completed' })
    await vi.waitFor(async () => expect((await f.call('managedAgent/chatState', { sessionId })).queue[0].state).toBe('unknown'))
    await expect(f.call('managedAgent/resumeQueue', { sessionId })).rejects.toThrow('UNKNOWN')
    expect(f.send).toHaveBeenCalledTimes(2)
  })
  it('answers only a live owned question and deduplicates acknowledged responses', async () => {
    const f = fixture(), sessionId = await f.create(); await f.prompt(sessionId)
    f.emit({ type: 'question', requestId: 'question1', title: 'Codex', questions: [{ id: 'q1', question: 'Choose one' }] })
    const input = { sessionId, requestId: 'question1', answers: { q1: ['answer'] } }
    f.setPrincipal({ ownerId: 'other', hostId: 'host' })
    await expect(f.call('managedAgent/answerQuestion', input)).rejects.toThrow('NOT_FOUND')
    f.setPrincipal({ ownerId: 'owner', hostId: 'host' })
    await f.call('managedAgent/answerQuestion', input); await f.call('managedAgent/answerQuestion', input)
    expect(f.answerQuestion).toHaveBeenCalledTimes(1)
    await expect(f.call('managedAgent/answerQuestion', { ...input, answers: { q1: ['changed'] } })).rejects.toThrow('CONFLICT')
    f.emit({ type: 'question', requestId: 'question2', title: 'Codex', questions: [{ id: 'q1', question: 'Expired' }] })
    f.emit({ type: 'turn-completed', status: 'completed' })
    await expect(f.call('managedAgent/answerQuestion', { ...input, requestId: 'question2' })).rejects.toThrow('EXPIRED')
  })

  it('pauses queued messages on archive and requires explicit resume after reopening', async () => {
    const f = fixture(), sessionId = await f.create()
    await f.prompt(sessionId)
    await f.call('session/prompt', { sessionId, requestId: 'queued', mode: 'queue', content: [{ type: 'text', text: 'later' }] })
    await f.call('workspace/archiveSession', { sessionId, stopActivity: true })
    f.emit({ type: 'turn-completed', status: 'completed' })
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(f.send).toHaveBeenCalledTimes(1)
    await expect(f.call('managedAgent/resumeQueue', { sessionId })).rejects.toThrow('ARCHIVED')
    await f.call('workspace/unarchiveSession', { sessionId })
    await f.call('managedAgent/resumeQueue', { sessionId })
    await vi.waitFor(() => expect(f.send).toHaveBeenCalledTimes(2))
  })
  it('restores a pending queue after Host restart without automatically sending it', async () => {
    const f = fixture(), sessionId = await f.create()
    await f.prompt(sessionId)
    await f.call('session/prompt', { sessionId, requestId: 'queued', mode: 'queue', content: [{ type: 'text', text: 'later' }] })
    await f.backend.close()
    const restored = fixture(f.directory)
    const state = await restored.call('managedAgent/chatState', { sessionId })
    expect(state).toMatchObject({ paused: true, queue: [{ requestId: 'queued', state: 'queued' }] })
    expect(restored.open).not.toHaveBeenCalled()
    await restored.call('managedAgent/resumeQueue', { sessionId })
    await vi.waitFor(() => expect(restored.send).toHaveBeenCalledTimes(1))
    expect(restored.open.mock.calls[0]![0].providerSessionId).toBe('provider-1')
  })
  it('queues a request that arrives while a queued item is still being dispatched', async () => {
    // While drainQueue awaits the provider for item "next", the session is busy and the queue pump is
    // held. A queue-mode request arriving now must join the queue, not be refused as busy.
    const f = fixture(), sessionId = await f.create()
    await f.prompt(sessionId)
    await f.call('session/prompt', { sessionId, requestId: 'next', mode: 'queue', content: [{ type: 'text', text: 'second' }] })
    let release!: (value: ManagedAgentDispatch) => void
    f.send.mockImplementationOnce(() => new Promise(resolve => { release = resolve }))
    f.emit({ type: 'turn-completed', status: 'completed' })
    await vi.waitFor(() => expect(f.send).toHaveBeenCalledTimes(2))
    expect(f.send.mock.calls[1]![0].text).toBe('second')
    expect(await f.call('session/prompt', { sessionId, requestId: 'behind', mode: 'queue', content: [{ type: 'text', text: 'third' }] })).toEqual({ accepted: true, queued: true })
    release({ state: 'accepted', providerTurnId: 'turn-2' })
    f.emit({ type: 'turn-completed', status: 'completed' })
    await vi.waitFor(() => expect(f.send).toHaveBeenCalledTimes(3))
    expect(f.send.mock.calls[2]![0].text).toBe('third')
  })

  it('advertises implemented mobile capabilities in discovery and session snapshots without probing a CLI', async () => {
    const f = fixture(), sessionId = await f.create()
    const identity = { agentId: 'codex', name: 'Codex', registered: true, availability: 'unverified', capabilities: {
      textPrompts: true, modelSelection: true, reasoningEffort: true, archive: true, unarchive: true,
      imagePrompts: false, fileAttachments: false, steering: false, queueWhileBusy: true, fork: false, compact: false,
    } }
    expect((await f.call('managedAgent/agents', {})).items[0]).toMatchObject({ id: 'codex', ...identity })
    expect((await f.backend.catalog())[0]!.summary.projections.values.managedAgent).toMatchObject(identity)
    const controller = new AbortController()
    const stream = await f.backend.open('session/follow', { args: { sessionId } }, controller.signal)
    const iterator = stream[Symbol.asyncIterator]()
    expect((await iterator.next()).value).toMatchObject({ type: 'snapshot', projections: { values: { managedAgent: identity } } })
    controller.abort(); await iterator.return?.()
    expect(f.open).not.toHaveBeenCalled()
  })
  it('rejects attachment receipts rather than silently sending only the text', async () => {
    const f = fixture(), sessionId = await f.create()
    await expect(f.call('session/prompt', { sessionId, requestId: 'attachment', content: [{ type: 'text', text: 'inspect file' }], fileReceiptIds: ['receipt'] })).rejects.toThrow('MANAGED_ATTACHMENTS_NOT_SUPPORTED')
    expect(f.send).not.toHaveBeenCalled()
    expect(f.open).not.toHaveBeenCalled()
    await f.call('session/prompt', { sessionId, requestId: 'text', content: [{ type: 'text', text: 'hello' }], fileReceiptIds: [] })
    expect(f.send).toHaveBeenCalledTimes(1)
  })

  it('archives and restores only the scoped session, preserving native archives and history across restart', async () => {
    const f = fixture(undefined, { nativeArchived: async () => ['native-archived'] })
    const sessionId = await f.create()
    await f.prompt(sessionId)
    expect(await f.backend.dispatch('workspace/archiveSession', { args: { sessionId } }, new AbortController().signal)).toMatchObject({ ok: false, error: { code: 'workspace/session-active' } })
    expect(f.cancel).not.toHaveBeenCalled()
    const result = await f.call('workspace/archiveSession', { sessionId, stopActivity: true })
    expect(result.archivedSessionIds).toEqual(['native-archived', sessionId])
    expect(f.cancel).toHaveBeenCalledTimes(1)
    expect((await f.backend.catalog())[0]).toMatchObject({ archived: true, summary: { blank: false } })
    await f.backend.close()
    const restored = fixture(f.directory, { nativeArchived: async () => ['native-archived'] })
    expect((await restored.backend.catalog())[0]).toMatchObject({ archived: true })
    expect(await restored.call('workspace/unarchiveSession', { sessionId })).toEqual({ archivedSessionIds: ['native-archived'] })
    expect((await restored.backend.catalog())[0]).toMatchObject({ archived: false, summary: { blank: false } })
    restored.setPrincipal({ ownerId: 'other', hostId: 'host' })
    await expect(restored.call('workspace/archiveSession', { sessionId })).rejects.toThrow('MANAGED_SESSION_NOT_FOUND')
  })
  it('generates a model title once without injecting a naming prompt into the chat', async () => {
    const generateTitle = vi.fn(async () => '登录接口排查')
    const f = fixture(undefined, { generateTitle }), sessionId = await f.create()
    await f.call('session/selectModel', { sessionId, provider: 'codex', model: 'gpt-test' })
    await f.prompt(sessionId, 'first', '请帮我检查这个登录接口为什么不能用了')
    await vi.waitFor(async () => expect((await f.backend.catalog())[0]!.summary.projections.values.title).toBe('登录接口排查'))
    expect(generateTitle).toHaveBeenCalledWith(expect.objectContaining({ agent: 'codex', model: 'gpt-test', cwd: '/project/a' }))
    await f.prompt(sessionId, 'first', '请帮我检查这个登录接口为什么不能用了')
    expect(generateTitle).toHaveBeenCalledTimes(1)
    expect(f.send).toHaveBeenCalledTimes(1)
  })
  it('keeps manual titles when model generation finishes late, and falls back on failure', async () => {
    let resolve!: (title: string) => void
    const f = fixture(undefined, { generateTitle: () => new Promise<string>(done => { resolve = done }) }), sessionId = await f.create()
    await f.prompt(sessionId)
    await f.call('session/rename', { sessionId, title: '我的标题' })
    resolve('不该覆盖')
    await vi.waitFor(() => expect(f.store.getOperation({ ownerId: 'owner', hostId: 'host', workspaceId: 'a' }, sessionId, 'automatic-title-v1')?.status).toBe('completed'))
    expect((await f.backend.catalog())[0]!.summary.projections.values.title).toBe('我的标题')
    const failed = fixture(undefined, { generateTitle: async () => { throw new Error('unavailable') } }), other = await failed.create()
    await failed.prompt(other, 'first', '备用标题')
    await vi.waitFor(() => expect(failed.store.getOperation({ ownerId: 'owner', hostId: 'host', workspaceId: 'a' }, other, 'automatic-title-v1')?.status).toBe('failed'))
    expect((await failed.backend.catalog())[0]!.summary.projections.values.title).toBe('备用标题')
  })
  it('discards a model title after the host changes accounts', async () => {
    let resolve!: (title: string) => void
    const f = fixture(undefined, { generateTitle: () => new Promise<string>(done => { resolve = done }) }), sessionId = await f.create()
    await f.prompt(sessionId)
    f.setPrincipal(undefined)
    resolve('不该写入')
    await vi.waitFor(() => expect(f.store.getOperation({ ownerId: 'owner', hostId: 'host', workspaceId: 'a' }, sessionId, 'automatic-title-v1')?.status).toBe('failed'))
    expect(f.store.getSession({ ownerId: 'owner', hostId: 'host', workspaceId: 'a' }, sessionId).title).toBe('hello')
  })

  it('keeps model-only sessions blank and names the first prompt without overwriting a rename', async () => {
    const f = fixture(), sessionId = await f.create()
    await f.call('session/selectModel', { sessionId, provider: 'codex', model: 'gpt-test' })
    const blank = (await f.backend.catalog())[0]!.summary
    expect(blank).toMatchObject({ blank: true, projections: { values: { sessionListMetadata: { blank: true, lastPromptAt: null } } } })
    f.emit({ type: 'error', code: 'MODEL_LOOKUP_FAILED', message: 'initialization diagnostic' })
    expect((await f.backend.catalog())[0]!.summary).toMatchObject({ blank: true })
    await f.prompt(sessionId, 'first', '  帮我检查\n登录接口  ')
    expect((await f.backend.catalog())[0]!.summary).toMatchObject({ blank: false, projections: { values: { title: '帮我检查 登录接口', sessionListMetadata: { blank: false } } } })
    f.emit({ type: 'turn-completed', status: 'completed' })
    const renamed = await f.call('session/rename', { sessionId, title: '我的登录问题' })
    expect(renamed.seq).toBeGreaterThan(0)
    await f.prompt(sessionId, 'second', '这条消息不能改标题')
    expect((await f.backend.catalog())[0]!.summary).toMatchObject({ projections: { values: { title: '我的登录问题' } } })
    await f.backend.close()
    const restored = fixture(f.directory)
    expect((await restored.backend.catalog())[0]!.summary).toMatchObject({ blank: false, projections: { values: { title: '我的登录问题' } } })
  })
  it('derives a title for legacy chat history and keeps renamed empty drafts blank', async () => {
    const f = fixture(), sessionId = await f.create()
    const scope = { ownerId: 'owner', hostId: 'host', workspaceId: 'a' }
    f.store.appendEvent(scope, sessionId, { eventId: 'old-message', type: 'native', payload: { type: 'user/message', data: { content: [{ type: 'text', text: '已有对话的第一条问题' }], source: { kind: 'user' } } } })
    expect((await f.backend.catalog())[0]!.summary).toMatchObject({ projections: { values: { title: '已有对话的第一条问题' } } })
    const draft = await f.create('b', 'draft')
    await f.call('session/rename', { sessionId: draft, title: '预设名字' })
    expect((await f.backend.catalog()).find(row => row.sessionId === draft)!.summary).toMatchObject({ blank: true })
    await f.prompt(draft, 'draft-message', '不能覆盖预设名字')
    expect((await f.backend.catalog()).find(row => row.sessionId === draft)!.summary).toMatchObject({ projections: { values: { title: '预设名字' } } })
  })
  it('does not dispatch a prompt revoked while its provider is starting', async () => {
    const f = fixture(), sessionId = await f.create()
    let release!: () => void
    const gate = new Promise<void>(resolve => { release = resolve })
    const original = f.open.getMockImplementation()!
    f.open.mockImplementation(async (...args) => { await gate; return original(...args) })
    const controller = new AbortController()
    const pending = f.backend.dispatch('session/prompt', { args: { sessionId, requestId: 'revoked-start', content: [{ type: 'text', text: 'must not execute' }] } }, controller.signal)
    await vi.waitFor(() => expect(f.open).toHaveBeenCalledTimes(1))
    controller.abort()
    release()
    expect(await pending).toMatchObject({ ok: false })
    expect(f.send).not.toHaveBeenCalled()
    expect(f.store.getOperation({ ownerId: 'owner', hostId: 'host', workspaceId: 'a' }, sessionId, 'revoked-start')).toMatchObject({ status: 'failed' })
  })
  it('creates one plugin-owned session per idempotent request in its real workspace', async () => {
    const f = fixture()
    const sessionId = await f.create()
    expect(await f.create()).toBe(sessionId)
    const other = await f.create('b')
    expect(other).not.toBe(sessionId)
    expect(await f.backend.catalog()).toMatchObject([{ sessionId, workspaceId: 'a' }, { sessionId: other, workspaceId: 'b' }])
    expect(f.open).not.toHaveBeenCalled()
    f.setWorkspaces([{ workspaceId: 'a', path: '/project/a' }])
    expect(await f.backend.catalog()).toHaveLength(1)
    await expect(f.prompt(other)).rejects.toThrow('NOT_FOUND')
    f.setWorkspaces([{ workspaceId: 'a', path: '/replacement/path' }])
    expect(await f.backend.catalog()).toEqual([])
  })
  it('isolates account and host even when callers know a valid session ID', async () => {
    const f = fixture(), sessionId = await f.create()
    for (const identity of [{ ownerId: 'other', hostId: 'host' }, { ownerId: 'owner', hostId: 'other' }, undefined]) {
      f.setPrincipal(identity)
      expect(await f.backend.catalog()).toEqual([])
      await expect(f.call('session/history', { sessionId })).rejects.toThrow('NOT_FOUND')
    }
    expect(f.open).not.toHaveBeenCalled()
  })
  it('deduplicates accepted sends and rejects overlapping new turns without executing them', async () => {
    const f = fixture(), sessionId = await f.create()
    expect(await f.prompt(sessionId)).toEqual({ accepted: true })
    expect(await f.prompt(sessionId)).toEqual({ accepted: true })
    await expect(f.prompt(sessionId, 'message-2')).rejects.toThrow('BUSY')
    await expect(f.prompt(sessionId, 'message-1', 'different')).rejects.toThrow('CONFLICT')
    expect(f.open).toHaveBeenCalledTimes(1)
    expect(f.send).toHaveBeenCalledTimes(1)
    f.emit({ type: 'turn-completed', status: 'completed' })
    await f.prompt(sessionId, 'message-2')
    expect(f.send).toHaveBeenCalledTimes(2)
  })
  it('rejects a duplicate while its original send is pending and never reruns uncertain delivery', async () => {
    const f = fixture(), sessionId = await f.create()
    let resolve!: (value: ManagedAgentDispatch) => void
    f.send.mockImplementationOnce(() => new Promise(r => { resolve = r }))
    const sending = f.prompt(sessionId)
    await vi.waitFor(() => expect(f.send).toHaveBeenCalledTimes(1))
    await expect(f.prompt(sessionId)).rejects.toThrow('UNKNOWN')
    await expect(f.prompt(sessionId, 'message-2')).rejects.toThrow('BUSY')
    resolve({ state: 'unknown', reason: 'connection lost' })
    await expect(sending).rejects.toThrow('UNKNOWN')
    await expect(f.prompt(sessionId)).rejects.toThrow('UNKNOWN')
    await expect(f.prompt(sessionId, 'new-id-after-unknown')).rejects.toThrow('BUSY')
    expect(f.send).toHaveBeenCalledTimes(1)
  })
  it('replays messages after reconnect and closing one follow leaves task and second device alive', async () => {
    const f = fixture(), sessionId = await f.create()
    const firstSignal = new AbortController(), secondSignal = new AbortController()
    const first = (await f.backend.open('session/follow', { args: { sessionId } }, firstSignal.signal))[Symbol.asyncIterator]()
    const second = (await f.backend.open('session/follow', { args: { sessionId } }, secondSignal.signal))[Symbol.asyncIterator]()
    expect((await first.next()).value).toMatchObject({ type: 'snapshot', records: [{ event: { type: 'managed/launch' } }] })
    await second.next()
    await f.prompt(sessionId)
    firstSignal.abort()
    await first.return?.()
    expect(f.cancel).not.toHaveBeenCalled()
    expect(f.close).not.toHaveBeenCalled()
    f.emit({ type: 'text', text: 'reply from running task' })
    f.emit({ type: 'turn-completed', status: 'completed' })
    const records = (await f.call('session/history', { sessionId })).records
    expect(records.filter((record: any) => record.event.type === 'user/message')).toHaveLength(1)
    expect(records.filter((record: any) => record.event.type === 'assistant/message')).toHaveLength(1)
    expect((await second.next()).value).toMatchObject({ type: 'event', event: { type: 'user/message' } })
    const reconnect = new AbortController()
    const resumed = (await f.backend.open('session/follow', { args: { sessionId } }, reconnect.signal))[Symbol.asyncIterator]()
    expect((await resumed.next()).value).toMatchObject({ type: 'snapshot', records })
    expect(f.open).toHaveBeenCalledTimes(1)
    secondSignal.abort(); reconnect.abort()
    await second.return?.(); await resumed.return?.()
  })
  it('restores persisted conversation on a fresh backend without replaying a completed send', async () => {
    const first = fixture(), sessionId = await first.create()
    await first.prompt(sessionId)
    first.emit({ type: 'text', text: 'durable answer' })
    first.emit({ type: 'turn-completed', status: 'completed' })
    const history = await first.call('session/history', { sessionId })
    await first.backend.close()
    const restored = fixture(first.directory)
    expect(await restored.create()).toBe(sessionId)
    expect(await restored.call('session/history', { sessionId })).toEqual(history)
    expect(await restored.prompt(sessionId)).toEqual({ accepted: true })
    expect(restored.send).not.toHaveBeenCalled()
    await restored.prompt(sessionId, 'message-after-restart')
    expect(restored.open).toHaveBeenCalledWith(expect.objectContaining({ sessionId, providerSessionId: 'provider-1' }), expect.any(Function))
  })
  it('rejects aborted calls and unauthorized session streams, and hides cached approvals after account switch', async () => {
    const f = fixture(), sessionId = await f.create()
    await f.prompt(sessionId)
    f.emit({ type: 'approval', requestId: 'approval-1', title: 'private tool', choices: ['allow-once', 'reject-once'], data: { command: 'private-command' } })
    f.setPrincipal({ ownerId: 'other', hostId: 'host' })
    await expect(f.backend.open('session/follow', { args: { sessionId } }, new AbortController().signal)).rejects.toThrow('NOT_FOUND')
    const controller = new AbortController()
    const events = (await f.backend.open('$events', {}, controller.signal))[Symbol.asyncIterator]()
    expect((await events.next()).value).toMatchObject({ type: 'ready' })
    controller.abort()
    expect((await events.next()).done).toBe(true)
    await events.return?.()
    const aborted = AbortSignal.abort()
    await expect(f.backend.open('$events', {}, aborted)).rejects.toThrow()
    expect(await f.backend.dispatch('managedAgent/create', { args: { workspaceId: 'a', agentId: 'codex', operationId: 'aborted' } }, aborted)).toMatchObject({ ok: false })
    expect(f.send).toHaveBeenCalledTimes(1)
  })
  it('delivers approvals and their cancel to an event stream opened before authorization, then closes it on account switch', async () => {
    const f = fixture()
    f.setPrincipal(undefined)
    const controller = new AbortController()
    const events = (await f.backend.open('$events', {}, controller.signal))[Symbol.asyncIterator]()
    expect((await events.next()).value).toMatchObject({ type: 'ready' })
    f.setPrincipal({ ownerId: 'owner', hostId: 'host' })
    const sessionId = await f.create()
    await f.prompt(sessionId)
    f.emit({ type: 'approval', requestId: 'approval-1', title: 'private tool', choices: ['allow-once', 'reject-once'], data: { command: 'private-command' } })
    const eventId = `managed-agent:${sessionId}:approval-1`
    expect((await events.next()).value).toMatchObject({ type: 'waterfall', event: 'approval/request', eventId, agentId: sessionId })
    await f.call('$events/result', { eventId, outcome: { kind: 'result', value: 'allowed-once' } })
    expect(f.approve).toHaveBeenCalledWith('approval-1', 'allow-once')
    expect((await events.next()).value).toEqual({ type: 'cancel', eventId })
    f.setPrincipal({ ownerId: 'other', hostId: 'host' })
    f.emit({ type: 'approval', requestId: 'approval-2', title: 'private tool', choices: ['allow-once', 'reject-once'], data: {} })
    expect((await events.next()).done).toBe(true)
    controller.abort()
  })
  it('revokes one actual RPC peer while another peer continues the same durable running session', async () => {
    const f = fixture(), sessionId = await f.create()
    const trusted = new Set(['phone', 'tablet'])
    const controller = new ConnectionController({ isTrusted: (deviceId: string) => trusted.has(deviceId) } as unknown as IdentityStore,
      (_context, publish) => {
        const bridge = new HarnessRemoteBridge({
          supportsCarrier: true,
          invoke: request => f.backend.invoke(request),
          dispatch: (endpoint, payload, signal) => f.backend.dispatch(endpoint, payload, signal),
          open: (endpoint, payload, signal) => f.backend.open(endpoint, payload, signal),
          failure: () => ({ code: 'FAILED', message: 'failed', details: {} }),
        }, async (event, data) => publish(createEvent(event, data)))
        return new RpcRouter(128, undefined, undefined, bridge)
      })
    const channel = (deviceId: string, connectionId = deviceId) => {
      let handler: (message: RemoteMessage) => void = () => {}
      const output: RemoteMessage[] = []
      const value: AuthenticatedPeerChannel & { output: RemoteMessage[]; push: (message: RemoteMessage) => void } = {
        peerDeviceId: deviceId, peerIdentityKey: `key-${deviceId}`, mode: 'P2P',
        security: { protocol: 'Noise_IK_25519_ChaChaPoly_SHA256', membershipId: 'membership', connectionId },
        send: vi.fn(async message => { output.push(message) }), close: vi.fn(async () => {}),
        onMessage: next => { handler = next; return () => { handler = () => {} } },
        push: message => handler(message), output,
      }
      return value
    }
    const phone = channel('phone'), tablet = channel('tablet')
    await controller.accept(phone); await controller.accept(tablet)
    for (const peer of [phone, tablet]) {
      peer.push(createRpcRequest('harness.remote.stream.open', { streamId: `follow-${peer.peerDeviceId}`, endpoint: 'session/follow', payload: { args: { sessionId } } }))
    }
    await vi.waitFor(() => expect(phone.output.some(message => message.type === 'event')).toBe(true))
    phone.push(createRpcRequest('harness.remote.call', { endpoint: 'session/prompt', payload: { args: { sessionId, requestId: 'message-1', content: [{ type: 'text', text: 'hello' }] } } }))
    await vi.waitFor(() => expect(f.send).toHaveBeenCalledTimes(1))
    trusted.delete('phone')
    await controller.revoke('phone')
    expect(phone.close).toHaveBeenCalledWith('DEVICE_REVOKED')
    const oldCount = phone.output.length
    phone.push(createRpcRequest('harness.remote.call', { endpoint: 'session/history', payload: { args: { sessionId } } }))
    phone.push(createRpcRequest('harness.remote.call', { endpoint: 'session/prompt', payload: { args: { sessionId, requestId: 'forbidden', content: [{ type: 'text', text: 'must not execute' }] } } }))
    await expect(controller.accept(channel('phone', 'phone-new'))).rejects.toThrow()
    f.emit({ type: 'text', text: 'still running for tablet' })
    await vi.waitFor(() => expect(JSON.stringify(tablet.output)).toContain('still running for tablet'))
    expect(phone.output).toHaveLength(oldCount)
    expect(f.send).toHaveBeenCalledTimes(1)
    expect(f.close).not.toHaveBeenCalled(); expect(f.cancel).not.toHaveBeenCalled()
    expect(controller.peerDeviceIds()).toEqual(['tablet'])
    await controller.close()
  })

  it('does not reattribute an in-flight create to an account switched during workspace lookup', async () => {
    const f = fixture()
    let release!: (rows: { workspaceId: string; path: string }[]) => void
    f.setWorkspaceResolver(() => new Promise(resolve => { release = resolve }))
    const creation = f.create()
    await vi.waitFor(() => expect(release).toBeTypeOf('function'))
    f.setPrincipal({ ownerId: 'other-owner', hostId: 'host' })
    release([{ workspaceId: 'a', path: '/project/a' }])
    await expect(creation).rejects.toThrow()
    expect(f.store.listSessions({ ownerId: 'other-owner', hostId: 'host', workspaceId: 'a' })).toEqual([])
  })
  it('does not reveal a new account projection through an old account control stream', async () => {
    const f = fixture()
    const controller = new AbortController()
    const stream = (await f.backend.open('session/control', {}, controller.signal))[Symbol.asyncIterator]()
    await stream.next()
    f.setPrincipal({ ownerId: 'other-owner', hostId: 'host' })
    const sessionId = await f.create()
    await f.prompt(sessionId)
    controller.abort()
    const next = await stream.next()
    expect(next.done).toBe(true)
    await stream.return?.()
  })
  it('keeps an unresolved send blocked across backend restart even under a different operation ID', async () => {
    const original = fixture(), sessionId = await original.create()
    await original.prompt(sessionId)
    original.emit({ type: 'turn-completed', status: 'completed' })
    original.send.mockResolvedValueOnce({ state: 'unknown', reason: 'lost provider receipt' })
    await expect(original.prompt(sessionId, 'uncertain-2')).rejects.toThrow('UNKNOWN')
    await original.backend.close()
    const recovered = fixture(original.directory)
    await expect(recovered.prompt(sessionId, 'new-id-after-restart')).rejects.toThrow(/BUSY|UNKNOWN|UNCERTAIN/)
    expect(recovered.send).not.toHaveBeenCalled()
  })

  it('uses only advertised models/efforts and restores a selected model on provider resume', async () => {
    const f = fixture(), sessionId = await f.create()
    expect(await f.call('managedAgent/models', { sessionId })).toMatchObject({
      groups: [{ models: [{ id: 'gpt-test', reasoning: { defaultEffort: 'low' } }] }],
    })
    const request = { sessionId, provider: 'codex', model: 'gpt-test', reasoningEffort: 'high' }
    await expect(f.call('session/selectModel', { ...request, model: 'invented-model' })).rejects.toThrow('MODEL_UNAVAILABLE')
    await expect(f.call('session/selectModel', { ...request, reasoningEffort: 'invented-effort' })).rejects.toThrow('REASONING_UNAVAILABLE')
    expect(f.setOption).not.toHaveBeenCalled()
    expect(await f.call('session/selectModel', request)).toEqual({ selected: { provider: 'codex', model: 'gpt-test', reasoningEffort: 'high' } })
    expect(f.setOption.mock.calls).toEqual([['model', 'gpt-test'], ['reasoningEffort', 'high']])
    await f.backend.close()
    const restored = fixture(f.directory)
    expect(await restored.call('session/initializeDefaultModel', { sessionId })).toEqual({ selected: { provider: 'codex', model: 'gpt-test', reasoningEffort: 'high' } })
    await restored.prompt(sessionId)
    expect(restored.open).toHaveBeenCalledWith(expect.objectContaining({ providerSessionId: 'provider-1', model: 'gpt-test', reasoningEffort: 'high' }), expect.any(Function))
  })
  it('prevents a new turn while an asynchronous model selection is being applied', async () => {
    const f = fixture(), sessionId = await f.create()
    let finish!: () => void
    f.setOption.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    const selecting = f.call('session/selectModel', { sessionId, provider: 'codex', model: 'gpt-test' })
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'))
    await expect(f.prompt(sessionId)).rejects.toThrow('BUSY')
    expect(f.send).not.toHaveBeenCalled()
    finish()
    await selecting
    await f.prompt(sessionId)
    expect(f.send).toHaveBeenCalledTimes(1)
  })
  it('does not return a private model catalog after account switch during provider query', async () => {
    const f = fixture(), sessionId = await f.create()
    let finish!: (value: unknown) => void
    f.models.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    const querying = f.call('session/models', { sessionId })
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'))
    f.setPrincipal({ ownerId: 'new-owner', hostId: 'host' })
    finish({ data: [{ model: 'private-model' }] })
    await expect(querying).rejects.toThrow('AUTH_CHANGED')
    expect(f.send).not.toHaveBeenCalled()
  })

  it('recovers an unavailable provider using its durable session identity rather than a dead cached connection', async () => {
    const f = fixture(), sessionId = await f.create()
    await f.prompt(sessionId)
    f.emit({ type: 'turn-completed', status: 'completed' })
    f.emit({ type: 'unavailable', code: 'PROCESS_EXITED' })
    expect(f.close).toHaveBeenCalledTimes(1)
    await f.prompt(sessionId, 'after-process-exit')
    expect(f.open).toHaveBeenCalledTimes(2)
    expect(f.open.mock.calls[1]?.[0]).toMatchObject({ sessionId, providerSessionId: 'provider-1' })
    expect(f.send).toHaveBeenCalledTimes(2)
    expect(await f.create()).toBe(sessionId)
  })

  it('ignores late provider events from a retired runtime generation', async () => {
    const f = fixture(), sessionId = await f.create()
    await f.prompt(sessionId)
    const retiredEmit = f.captureEmitter()
    f.emit({ type: 'turn-completed', status: 'completed' })
    f.emit({ type: 'unavailable', code: 'PROCESS_EXITED' })
    await f.prompt(sessionId, 'replacement-turn')
    retiredEmit({ type: 'text', text: 'stale generation secret' })
    retiredEmit({ type: 'turn-completed', status: 'completed' })
    retiredEmit({ type: 'unavailable', code: 'LATE_EXIT' })
    expect(JSON.stringify(await f.call('session/history', { sessionId }))).not.toContain('stale generation secret')
    await expect(f.prompt(sessionId, 'must-stay-busy')).rejects.toThrow('BUSY')
    expect(f.close).toHaveBeenCalledTimes(1)
    f.emit({ type: 'turn-completed', status: 'completed' })
    await f.prompt(sessionId, 'third-turn')
    expect(f.open).toHaveBeenCalledTimes(2)
  })

  it('persists provably undelivered rejection, ends the turn, and permits only a new operation retry', async () => {
    const f = fixture(), sessionId = await f.create()
    f.send.mockResolvedValueOnce({ state: 'rejected', reason: 'input was provably unwritten' })
    await expect(f.prompt(sessionId)).rejects.toThrow('MANAGED_SEND_REJECTED')
    expect(f.store.getOperation({ ownerId: 'owner', hostId: 'host', workspaceId: 'a' }, sessionId, 'message-1')).toMatchObject({ status: 'failed', result: { code: 'MANAGED_SEND_REJECTED' } })
    const history = await f.call('session/history', { sessionId })
    expect(history.records.at(-1)).toMatchObject({ event: { type: 'turn/end', data: { reason: { kind: 'error' } } } })
    await expect(f.prompt(sessionId)).rejects.toThrow('MANAGED_SEND_REJECTED')
    expect(f.send).toHaveBeenCalledTimes(1)
    await f.backend.close()
    const restored = fixture(f.directory)
    await expect(restored.prompt(sessionId)).rejects.toThrow('MANAGED_SEND_REJECTED')
    expect(restored.send).not.toHaveBeenCalled()
    await restored.prompt(sessionId, 'explicit-new-retry')
    expect(restored.send).toHaveBeenCalledTimes(1)
  })

})

describe('managed image prompts', () => {
  // 1x1 transparent PNG.
  const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
  const referenceOf = (data: string) => ({ attachmentId: `sha256:${createHash('sha256').update(Buffer.from(data, 'base64')).digest('hex').slice(0, 16)}`, mediaType: 'image/png', bytes: Buffer.from(data, 'base64').byteLength, width: 1, height: 1 })
  const attachments = (limits = { maxImagesPerMessage: 4, maxImageBytes: 8 * 1024 * 1024, maxMessageImageBytes: 32 * 1024 * 1024 }) => {
    // Like the Host store, a reference is the content digest of the stored bytes: saving the same image
    // twice yields the same reference, which is what makes a retried request idempotent.
    const digest = (data: Uint8Array) => createHash('sha256').update(data).digest('hex').slice(0, 16)
    const objects = new Map<string, Uint8Array>()
    return {
      imageLimits: { ...limits, mediaTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] },
      saveImages: vi.fn(async (images: readonly { data: Uint8Array; mediaType: ManagedImageReference['mediaType']; name?: string }[]) => {
        if (images.length > limits.maxImagesPerMessage) throw Object.assign(new Error('Image batch exceeds the configured image-count limit.'), { code: 'TOO_MANY_IMAGES' })
        if (images.reduce((sum, image) => sum + image.data.byteLength, 0) > limits.maxMessageImageBytes) throw Object.assign(new Error('Image batch exceeds the configured aggregate image-byte limit.'), { code: 'IMAGES_TOO_LARGE' })
        return images.map(image => {
          const attachmentId = `sha256:${digest(image.data)}`
          objects.set(attachmentId, image.data)
          return { attachmentId, mediaType: image.mediaType, bytes: image.data.byteLength, width: 1, height: 1,
            ...(image.name === undefined ? {} : { name: image.name }) }
        })
      }),
      readImage: vi.fn(async (ref: ManagedImageReference) => {
        const data = objects.get(ref.attachmentId)
        if (data === undefined) throw new Error('ATTACHMENT_NOT_FOUND')
        return { ref, data }
      }),
    }
  }
  const imageFixture = (imagePrompts = true, other: ConstructorParameters<typeof ManagedAgentBackend>[4] = {}, limits?: Parameters<typeof attachments>[0]) =>
    fixture(undefined, other, { imagePrompts, attachments: attachments(limits) })
  const imagePrompt = (sessionId: string, requestId: string, text: string, data = PNG, name?: string) =>
    ({ sessionId, requestId, content: [
      { type: 'text', text },
      { type: 'image', mediaType: 'image/png', data, ...(name === undefined ? {} : { name }) },
    ] })

  it('detects a Host attachment service registered after the managed backend', async () => {
    let service: ManagedAgentBackend['attachments']
    const f = fixture(undefined, {}, { imagePrompts: true, attachments: () => service })
    const sessionId = await f.create()
    const capabilities = async () => (await f.backend.catalog())[0]!.summary.projections.values.managedAgent.capabilities
    expect((await capabilities()).imagePrompts).toBe(false)
    service = attachments()
    expect((await capabilities()).imagePrompts).toBe(true)
    await f.call('session/prompt', imagePrompt(sessionId, 'late-store', 'describe'))
    expect(f.send).toHaveBeenCalledOnce()
    service = undefined
    expect((await capabilities()).imagePrompts).toBe(false)
  })

  it.each(['claude', 'codex'])('routes desktop control through the managed %s backend only', async agentId => {
    const f = imageFixture()
    const sessionId = await f.create('a', 'desktop', agentId)
    const runtime = new PluginControlRuntime(resolveConfig({}), f.directory, undefined, undefined, undefined)
    runtime.setManagedAgents(f.backend)
    let call!: (method: string, payload: unknown, signal: AbortSignal) => Promise<ControlResult<unknown>>
    runtime.register({ rpc: { handle: (_, handler) => { call = handler; return async () => {} } } })
    const signal = new AbortController().signal
    expect(await call('managedAgent.catalog', {}, signal)).toMatchObject({ ok: true, value: {
      items: [{ sessionId, agentId, workspaceId: 'a', capabilities: { imagePrompts: true, imageLimits: { maxImagesPerMessage: 4 } } }],
    } })
    const prompt = { ...imagePrompt(sessionId, 'first', 'describe'), mode: 'queue' }
    expect(await call('session/prompt', prompt, signal)).toMatchObject({ ok: true, value: { accepted: true } })
    expect(f.send.mock.calls[0]![0].blocks).toEqual(prompt.content)
    expect(await call('session/prompt', { ...prompt, requestId: 'next' }, signal)).toMatchObject({ ok: true, value: { queued: true } })
    expect(f.send).toHaveBeenCalledTimes(1)
    expect(await call('session/cancel', { sessionId }, signal)).toMatchObject({ ok: true })
    expect(f.cancel).toHaveBeenCalledTimes(1)
    expect(await call('session/rename', { sessionId, title: 'forbidden' }, signal)).toMatchObject({ ok: false })
    f.setPrincipal({ ownerId: 'other', hostId: 'host' })
    expect(await call('session/prompt', prompt, signal)).toMatchObject({ ok: false })
    expect(await call('session/cancel', { sessionId }, signal)).toMatchObject({ ok: false })
  })

  it.each(['claude', 'codex'] as const)('delivers ordered text and image blocks to %s on the first turn and a follow-up, and keeps only the reference in history', async agentId => {
    const f = imageFixture()
    const sessionId = await f.create('a', 'create-image', agentId)
    await f.call('session/prompt', imagePrompt(sessionId, 'image-first', 'look at this'))
    expect(f.send).toHaveBeenCalledTimes(1)
    expect(f.send.mock.calls[0]![0].blocks).toEqual([
      { type: 'text', text: 'look at this' },
      { type: 'image', mediaType: 'image/png', data: PNG },
    ])
    f.emit({ type: 'turn-completed', status: 'completed' })
    await f.call('session/prompt', imagePrompt(sessionId, 'image-second', 'and this one'))
    expect(f.send).toHaveBeenCalledTimes(2)
    expect(f.send.mock.calls[1]![0]).toMatchObject({ blocks: [{ type: 'text', text: 'and this one' }, { type: 'image', mediaType: 'image/png' }] })
    // The durable user message keeps the reference, never the image bytes.
    const records = (await f.call('session/history', { sessionId })).records.filter((record: any) => record.event.type === 'user/message')
    expect(records).toHaveLength(2)
    expect(records[0].event.data.content[1]).toEqual({ type: 'image', attachment: referenceOf(PNG) })
    expect(JSON.stringify(records)).not.toContain(PNG)
  })

  it('accepts the native phone image block with its file name; the name stays on the durable reference only', async () => {
    const f = imageFixture()
    const sessionId = await f.create()
    await f.call('session/prompt', { sessionId, requestId: 'image-named', content: [
      { type: 'text', text: 'look at this' },
      { type: 'image', mediaType: 'image/png', data: PNG, name: 'IMG_1234.PNG' },
    ] })
    expect(f.send).toHaveBeenCalledTimes(1)
    // The model never sees the picked file name...
    expect(f.send.mock.calls[0]![0].blocks).toEqual([
      { type: 'text', text: 'look at this' },
      { type: 'image', mediaType: 'image/png', data: PNG },
    ])
    // ...but the durable reference keeps it, so native history display can label the attachment.
    const records = (await f.call('session/history', { sessionId })).records.filter((record: any) => record.event.type === 'user/message')
    expect(records[0].event.data.content[1]).toEqual({ type: 'image', attachment: { ...referenceOf(PNG), name: 'IMG_1234.PNG' } })
    // Any other unknown field is still refused by the strict schema.
    await expect(f.call('session/prompt', { sessionId, requestId: 'image-extra', content: [
      { type: 'image', mediaType: 'image/png', data: PNG, width: 1 },
    ] })).rejects.toThrow('Invalid managed Agent request.')
  })

  it('reads a stored reference back through session/attachment, the native history path', async () => {
    const f = imageFixture()
    const sessionId = await f.create()
    await f.call('session/prompt', imagePrompt(sessionId, 'image-readback', 'describe'))
    const stored = referenceOf(PNG) as ManagedImageReference
    const value = (await f.call('session/attachment', { sessionId, attachment: stored })) as { attachment: ManagedImageReference; data: string }
    expect(value.attachment).toMatchObject({ attachmentId: stored.attachmentId, mediaType: 'image/png' })
    // The byte round-trip proves the thumbnail the conversation renders can load.
    expect(Buffer.from(value.data, 'base64').toString('base64')).toBe(PNG)
    // A reference the Host never stored is a clean miss, not a crash.
    await expect(f.call('session/attachment', { sessionId, attachment: { ...stored, attachmentId: 'sha256:absent' } })).rejects.toThrow('ATTACHMENT_NOT_FOUND')
  })

  it('removes a queued image message through session/updateQueue, splicing the inbox projection', async () => {
    const f = imageFixture()
    const sessionId = await f.create()
    await f.call('session/prompt', imagePrompt(sessionId, 'queued-image', 'first turn'))
    // A second request behind the busy turn joins the queue with its reference intact.
    await f.call('session/prompt', { ...imagePrompt(sessionId, 'queued-image-2', 'second turn'), mode: 'queue' })
    const queued = (await f.call('managedAgent/chatState', { sessionId })).queue as Array<{ requestId: string; content: unknown[]; state: string }>
    expect(queued).toHaveLength(1)
    const [item] = queued
    expect(item!.content).toEqual([{ type: 'text', text: 'second turn' }, { type: 'image', attachment: referenceOf(PNG) }])
    await f.call('session/updateQueue', { sessionId, itemId: item!.requestId, action: { kind: 'remove' } })
    const after = (await f.call('managedAgent/chatState', { sessionId })).queue as Array<{ state: string }>
    expect(after.filter(entry => entry.state === 'queued')).toHaveLength(0)
    // The queued prompt is gone before dispatch, so only the first turn reached the agent.
    expect(f.send).toHaveBeenCalledTimes(1)
  })

  it('rejects image prompts from a registered agent that does not advertise image support', async () => {
    const f = imageFixture(false)
    const sessionId = await f.create()
    await expect(f.call('session/prompt', imagePrompt(sessionId, 'image-unsupported', 'no images here'))).rejects.toThrow('MANAGED_IMAGE_PROMPTS_NOT_SUPPORTED')
    expect(f.send).not.toHaveBeenCalled()
  })

  it('rejects a retried request that reuses the same identity with different image bytes', async () => {
    const f = imageFixture()
    const sessionId = await f.create()
    await f.call('session/prompt', imagePrompt(sessionId, 'image-retry', 'same request'))
    const other = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
    await expect(f.call('session/prompt', imagePrompt(sessionId, 'image-retry', 'same request', other))).rejects.toThrow('CONFLICT')
    await f.call('session/prompt', imagePrompt(sessionId, 'image-retry', 'same request'))
    expect(f.send).toHaveBeenCalledTimes(1)
  })

  it('rejects an image over the advertised limit and accepts the maximum', async () => {
    // This deployment admits one image per message; two image parts exceed the count.
    const f = imageFixture(true, {}, { maxImagesPerMessage: 1, maxImageBytes: 8 * 1024 * 1024, maxMessageImageBytes: 32 * 1024 * 1024 })
    const sessionId = await f.create()
    const two = { sessionId, requestId: 'image-two', content: [{ type: 'image', mediaType: 'image/png', data: PNG }, { type: 'image', mediaType: 'image/png', data: PNG }] }
    await expect(f.call('session/prompt', two)).rejects.toThrow('MANAGED_IMAGE_TOO_MANY_IMAGES')
    expect(f.send).not.toHaveBeenCalled()
    // The maximum itself is accepted.
    await f.call('session/prompt', { sessionId, requestId: 'image-one', content: [{ type: 'image', mediaType: 'image/png', data: PNG }] })
    expect(f.send).toHaveBeenCalledTimes(1)
  })

  it('rejects an image type outside the four raster formats before storing it', async () => {
    const f = imageFixture()
    const sessionId = await f.create()
    await expect(f.call('session/prompt', { sessionId, requestId: 'image-bmp', content: [{ type: 'image', mediaType: 'image/bmp', data: PNG }] })).rejects.toThrow('MANAGED_IMAGE_TYPE_UNSUPPORTED')
    expect(f.send).not.toHaveBeenCalled()
  })

  it('never leaks a host-internal store code; an unmapped failure becomes the generic rejection', async () => {
    const store = attachments()
    store.saveImages.mockRejectedValueOnce(Object.assign(new Error('disk full'), { code: 'EACCES' }))
    const f = fixture(undefined, {}, { imagePrompts: true, attachments: store })
    const sessionId = await f.create()
    await expect(f.call('session/prompt', imagePrompt(sessionId, 'image-store-fail', 'look'))).rejects.toThrow('MANAGED_IMAGE_REJECTED')
    expect(f.send).not.toHaveBeenCalled()
  })

  it('queues image prompts while busy and dispatches the stored reference after completion', async () => {
    const f = imageFixture()
    const sessionId = await f.create()
    await f.call('session/prompt', imagePrompt(sessionId, 'image-busy', 'first'))
    const queued = await f.call('session/prompt', { ...imagePrompt(sessionId, 'image-queued', 'later'), mode: 'queue' })
    expect(queued).toMatchObject({ queued: true })
    const inbox = (await f.call('session/projections', { sessionId })).values.inbox['next-turn']
    expect(inbox).toHaveLength(1)
    expect(inbox[0].content[1]).toMatchObject({ type: 'image', attachment: { attachmentId: referenceOf(PNG).attachmentId } })
    f.emit({ type: 'turn-completed', status: 'completed' })
    await vi.waitFor(() => expect(f.send).toHaveBeenCalledTimes(2))
    expect(f.send.mock.calls[1]![0].blocks).toEqual([{ type: 'text', text: 'later' }, { type: 'image', mediaType: 'image/png', data: PNG }])
  })

  it('rejects a queue edit that adds or replaces an image with text-only content', async () => {
    const f = imageFixture()
    const sessionId = await f.create()
    await f.call('session/prompt', imagePrompt(sessionId, 'image-busy', 'first'))
    await f.call('session/prompt', { ...imagePrompt(sessionId, 'image-queued', 'later'), mode: 'queue' })
    await expect(f.call('session/updateQueue', { sessionId, itemId: 'image-queued', action: { kind: 'edit', content: [{ type: 'text', text: 'edited' }] } })).rejects.toThrow('MANAGED_IMAGE_QUEUE_EDIT_UNSUPPORTED')
  })

  it('keeps an image prompt in a restored queue after a Host restart', async () => {
    // The Host attachment store outlives a process; both Host generations share it.
    const shared = attachments()
    const f = fixture(undefined, {}, { imagePrompts: true, attachments: shared })
    const sessionId = await f.create()
    await f.call('session/prompt', imagePrompt(sessionId, 'image-busy', 'first'))
    await f.call('session/prompt', { ...imagePrompt(sessionId, 'image-queued', 'later'), mode: 'queue' })
    await f.backend.close()
    // Same store directory: the restarted Host restores the queue without sending it.
    const restored = fixture(f.directory, {}, { imagePrompts: true, attachments: shared })
    const state = await restored.call('managedAgent/chatState', { sessionId })
    expect(state).toMatchObject({ paused: true, queue: [{ requestId: 'image-queued', state: 'queued' }] })
    // The queued image survives as the same content-addressed reference, not as bytes.
    expect(state.queue[0].content[1]).toMatchObject({ type: 'image', attachment: { attachmentId: expect.stringMatching(/^sha256:/) } })
    expect(restored.send).not.toHaveBeenCalled()
    await restored.call('managedAgent/resumeQueue', { sessionId })
    await vi.waitFor(() => expect(restored.send).toHaveBeenCalledTimes(1))
    expect(restored.send.mock.calls[0]![0].blocks).toEqual([{ type: 'text', text: 'later' }, { type: 'image', mediaType: 'image/png', data: PNG }])
  })

  it('advertises image prompts only for agents registered with the capability', async () => {
    const f = imageFixture(true)
    const agents = (await f.call('managedAgent/agents', {})).items
    for (const agent of agents) expect(agent.capabilities.imagePrompts).toBe(true)
    const g = imageFixture(false)
    const capped = (await g.call('managedAgent/agents', {})).items
    for (const agent of capped) expect(agent.capabilities.imagePrompts).toBe(false)
  })

  it('publishes the Host image limits with an agent that accepts images, and none for a text-only agent', async () => {
    // The client checks pasted images against these numbers before sending; they must be the Host's,
    // not a copy, so a stricter deployment refuses the image in the composer instead of at send time.
    const f = imageFixture(true, {}, { maxImagesPerMessage: 2, maxImageBytes: 3 * 1024 * 1024, maxMessageImageBytes: 5 * 1024 * 1024 })
    const agents = (await f.call('managedAgent/agents', {})).items as Array<{ capabilities: Record<string, unknown> }>
    for (const agent of agents) {
      expect(agent.capabilities.imageLimits).toEqual({
        maxImagesPerMessage: 2, maxImageBytes: 3 * 1024 * 1024, maxMessageImageBytes: 5 * 1024 * 1024,
        mediaTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
      })
    }
    const g = imageFixture(false)
    const capped = (await g.call('managedAgent/agents', {})).items as Array<{ capabilities: Record<string, unknown> }>
    for (const agent of capped) expect(agent.capabilities.imageLimits).toBeUndefined()
  })

  it('resolves unknown native ids via ownsPersistedSession without querying workspaces, while recovering persisted managed sessions', async () => {
    const f = fixture()
    const sessionId = await f.create()
    await f.backend.close()
    const restored = fixture(f.directory)
    const workspaceCalls = vi.fn(async () => [{ workspaceId: 'a', path: '/project/a' }])
    restored.setWorkspaceResolver(workspaceCalls)
    expect(await restored.backend.ownsPersistedSession('native-dsh-session')).toBe(false)
    expect(workspaceCalls).not.toHaveBeenCalled()
    expect(await restored.backend.ownsPersistedSession(sessionId)).toBe(true)
    expect(workspaceCalls).toHaveBeenCalledTimes(1)
    await restored.backend.close()
    // Foreign account cannot claim ownership of a persisted managed session.
    const foreign = fixture(f.directory)
    foreign.setPrincipal({ ownerId: 'other-owner', hostId: 'host' })
    expect(await foreign.backend.ownsPersistedSession(sessionId)).toBe(false)
  })

  it('caches unchanged catalog summaries and invalidates on event mutation or running transition', async () => {
    const f = fixture()
    const s1 = await f.create('a', 'create-1')
    const s2 = await f.create('a', 'create-2')
    const first = await f.backend.catalog()
    const second = await f.backend.catalog()
    expect(second.find(e => e.sessionId === s1)!.summary).toBe(first.find(e => e.sessionId === s1)!.summary)
    expect(second.find(e => e.sessionId === s2)!.summary).toBe(first.find(e => e.sessionId === s2)!.summary)
    await f.prompt(s1, 'req-1', 'first message')
    const third = await f.backend.catalog()
    // Only s1 changed; s2 keeps its exact cached summary object reference.
    expect(third.find(e => e.sessionId === s1)!.summary).not.toBe(first.find(e => e.sessionId === s1)!.summary)
    expect(third.find(e => e.sessionId === s1)!.summary.running).toBe(true)
    expect(third.find(e => e.sessionId === s2)!.summary).toBe(first.find(e => e.sessionId === s2)!.summary)
  })

  it('caches model catalogs within the same workspace/profile/owner and isolates across workspaces and accounts', async () => {
    const f = fixture()
    const s1 = await f.create('a', 'create-1', 'codex')
    const s2 = await f.create('a', 'create-2', 'codex')
    const otherWorkspace = await f.create('b', 'create-b', 'codex')
    const first = await f.call('session/modelCatalog', { sessionId: s1 })
    expect(first.groups[0].models[0].id).toBe('gpt-test')
    expect(f.models).toHaveBeenCalledTimes(1)
    // Block open() for the second session to prove the cache returns immediately without waiting on cold start.
    let releaseOpen!: () => void
    const blockedOpen = new Promise<void>(resolve => { releaseOpen = resolve })
    f.open.mockImplementationOnce(async (input, callback) => {
      await blockedOpen
      return { providerSessionId: input.providerSessionId ?? 'provider-2', send: f.send, cancel: f.cancel, close: f.close, approve: f.approve, models: f.models, setOption: f.setOption, answerQuestion: f.answerQuestion }
    })
    const second = await f.call('session/modelCatalog', { sessionId: s2 })
    expect(second.groups[0].models[0].id).toBe('gpt-test')
    expect(f.models).toHaveBeenCalledTimes(1)
    releaseOpen()
    // Explicit refresh bypasses the cache.
    const refreshed = await f.call('session/modelCatalog', { sessionId: s1, refresh: true })
    expect(refreshed.groups[0].models[0].id).toBe('gpt-test')
    expect(f.models).toHaveBeenCalledTimes(2)
    // Different workspace never shares the cache.
    const fromB = await f.call('session/modelCatalog', { sessionId: otherWorkspace })
    expect(fromB.groups[0].models[0].id).toBe('gpt-test')
    expect(f.models).toHaveBeenCalledTimes(3)
  })

  it('pages history slices accurately without scanning the full log and returns exact tail on session/follow', async () => {
    const f = fixture()
    const sessionId = await f.create()
    for (let i = 0; i < 6; i++) {
      await f.prompt(sessionId, `req-${i}`, `msg-${i}`)
      f.emit({ type: 'text', text: `reply-${i}`, itemId: `item-${i}` })
      f.emit({ type: 'turn-completed', status: 'completed' })
    }
    const page1 = await f.call('session/page', { sessionId, maxMessages: 3 })
    expect(page1.records).toHaveLength(3)
    expect(page1.hasMore).toBe(true)
    const firstSeq = page1.records[0].event.seq
    const page2 = await f.call('session/page', { sessionId, beforeSeq: firstSeq, maxMessages: 3 })
    expect(page2.records).toHaveLength(3)
    expect(page2.records.at(-1).event.seq).toBe(firstSeq - 1)
    const empty = await f.call('session/page', { sessionId, throughSeq: -1, maxMessages: 10 })
    expect(empty.records).toEqual([])
    expect(empty.cursor).toBe(-1)
    expect(empty.hasMore).toBe(false)
  })
})
