import { readQoderModels, cachedQoderModels, qoderSelectionArgs, type QoderCatalog, type QoderSelection } from './qoder/models.js'
import { listQoderSessions } from './qoder/sessions.js'
import { qoderHistoryEvents } from './qoder/history.js'
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { Buffer } from 'node:buffer'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { SafeLogger } from '../../logging.js'
import type {
  CursorAcpInbound,
  CursorAcpInboundHandler,
  CursorAcpLike,
  CursorAcpUnavailableHandler,
} from './cursor-process.js'

const ACP_REQUEST_TIMEOUT_MS = 60_000
const ACP_PROMPT_TIMEOUT_MS = 10 * 60_000
const ACP_START_TIMEOUT_MS = 20_000
const MAX_STDERR_CAPTURE_BYTES = 4 * 1024

export type SpawnQoderAcp = (binary: string, args: string[], cwd?: string) => ChildProcessWithoutNullStreams

export class QoderAcpError extends Error {
  constructor(readonly code: string, message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'QoderAcpError'
  }
}

export function resolveQoderBinary(preferred?: string): string {
  if (preferred && preferred.trim() !== '' && preferred !== 'qoder' && preferred !== 'qodercli') {
    return preferred.trim()
  }
  const local = join(homedir(), '.local', 'bin', 'qodercli')
  if (existsSync(local)) return local
  const defaultLocal = '/var/lib/dsh/.local/bin/qodercli'
  if (existsSync(defaultLocal)) return defaultLocal
  return 'qodercli'
}

export interface QoderAcpClientOptions {
  skipPermissions?: boolean
  conversationId?: string
  /** Internal process bound to one conversation. */
  sessionWorker?: boolean
  cwd?: string
  args?: string[]
  readModels?: () => Promise<QoderCatalog>
}

/**
 * Host-local stdio client for Qoder CLI (`qodercli -p --input-format stream-json --output-format stream-json`).
 * Qoder speaks the Claude-Code stream-json NDJSON family ({type:'system'|'assistant'|'user'|'result'}),
 * which is mapped to the standard Agent ACP gateway protocol. Session catalog and history are read
 * from Qoder's Claude-Code-style transcripts at ~/.qoder/projects, so no CLI login is needed to list them.
 */
export class QoderAcpClient implements CursorAcpLike {
  private process?: ChildProcessWithoutNullStreams
  private readonly inboundHandlers = new Set<CursorAcpInboundHandler>()
  private readonly unavailableHandlers = new Set<CursorAcpUnavailableHandler>()
  private stdoutBuffer: Buffer = Buffer.alloc(0)
  private stderrBytes = 0
  private ready = false
  private closed = false
  private startPromise?: Promise<void>
  private activeConversationId?: string
  private readonly skipPermissions: boolean
  private readonly sessionWorker: boolean
  private initialConversationClaimed = false
  private readonly sessions = new Map<string, QoderAcpClient>()
  private spare?: Promise<QoderAcpClient>
  private spareCwd?: string
  private readonly args: string[]
  private readonly cwd: string
  private readonly readModels: () => Promise<QoderCatalog>
  private readonly selections = new Map<string, QoderSelection>()
  private readonly selecting = new Set<string>()
  private currentPromptPending?: {
    sessionId: string
    resolve: (result: unknown) => void
    reject: (error: Error) => void
    timer: ReturnType<typeof setTimeout>
  }

  constructor(
    private readonly binary: string = 'qodercli',
    private readonly logger?: SafeLogger,
    private readonly spawnAcp: SpawnQoderAcp = (bin, args, cwd) => spawn(bin, args, {
      cwd,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
      env: process.env,
    }),
    options: QoderAcpClientOptions = {},
  ) {
    const loadModels = options.readModels ?? (() => readQoderModels(resolveQoderBinary(this.binary)))
    this.readModels = options.sessionWorker ? loadModels : cachedQoderModels(loadModels)
    this.args = options.args ?? ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json']
    this.cwd = options.cwd ?? process.cwd()
    this.sessionWorker = options.sessionWorker === true
    this.initialConversationClaimed = options.conversationId !== undefined
    this.skipPermissions = options.skipPermissions === true
    this.activeConversationId = options.conversationId
  }

  start(): Promise<void> {
    if (this.closed) return Promise.reject(new QoderAcpError('QODER_CLOSED', 'The Qoder domain is closed.'))
    if (this.ready) return Promise.resolve()
    this.startPromise ??= this.startOnce().finally(() => { this.startPromise = undefined })
    return this.startPromise
  }

  isReady(): boolean { return this.ready }

  /** Host-side history replay from Qoder transcripts; independent of the live CLI process. */
  async history(sessionId: string, cwd: string): Promise<unknown[]> {
    return qoderHistoryEvents(sessionId, cwd)
  }

  private prepareSession(conversationId?: string, cwd = this.cwd, selectionArgs?: string[]): Promise<QoderAcpClient> {
    if (this.closed) return Promise.reject(new QoderAcpError('QODER_CLOSED', 'The Qoder domain is closed.'))
    const worker = new QoderAcpClient(this.binary, this.logger, this.spawnAcp, {
      args: selectionArgs ? [...withoutSelectionArgs(this.args), ...selectionArgs] : this.args,
      readModels: this.readModels,
      skipPermissions: this.skipPermissions,
      sessionWorker: true,
      cwd,
      ...(conversationId === undefined ? {} : { conversationId }),
    })
    worker.onInbound(frame => { for (const handler of this.inboundHandlers) handler(frame) })
    return worker.start().then(async () => {
      if (this.closed) {
        await worker.close()
        throw new QoderAcpError('QODER_CLOSED', 'The Qoder domain is closed.')
      }
      if (!worker.activeConversationId || (conversationId !== undefined && worker.activeConversationId !== conversationId)) {
        await worker.close()
        throw new QoderAcpError('SESSION_MISMATCH', 'Qoder initialized the wrong conversation.')
      }
      return worker
    }).catch(async error => { await worker.close(); throw error })
  }

  private warmNextSession(cwd = this.cwd): void {
    if (this.sessionWorker || this.closed || this.spare !== undefined) return
    const spare = this.prepareSession(undefined, cwd)
    this.spareCwd = cwd
    this.spare = spare
    void spare.catch(() => { if (this.spare === spare) this.spare = undefined })
  }

  prewarmSession(cwd: string): void {
    if (this.sessionWorker || this.closed || (this.spare !== undefined && this.spareCwd === cwd)) return
    const previous = this.spare
    this.spare = undefined
    if (previous !== undefined) void previous.then(worker => worker.close()).catch(() => undefined)
    this.warmNextSession(cwd)
  }

  async call(method: string, params: unknown, timeoutMs?: number): Promise<unknown> {
    // Catalog listing reads transcripts from disk; it must not require a live (logged-in) CLI process.
    if (method === 'session/list') {
      const cwd = typeof (params as Record<string, unknown>)?.cwd === 'string' ? (params as Record<string, unknown>).cwd as string : undefined
      return listQoderSessions(cwd)
    }
    if (method === 'initialize') {
      return {
        protocolVersion: 1,
        capabilities: { loadSession: true, promptTypes: ['text'] },
        agentInfo: { name: 'qoder', version: '1.1.95' },
        backend: 'qoder',
      }
    }

    if (!this.ready) {
      if (this.startPromise) {
        await this.startPromise
      } else if (!this.closed) {
        await this.start()
      }
    }
    if (!this.ready) throw new QoderAcpError('QODER_UNAVAILABLE', 'Qoder ACP is not ready.')

    if (method === 'session/new') {
      if (this.currentPromptPending) throw new QoderAcpError('PROMPT_IN_PROGRESS', 'A prompt is in progress.')
      const cwd = typeof (params as Record<string, unknown>)?.cwd === 'string' ? (params as Record<string, unknown>).cwd as string : this.cwd
      if (!this.initialConversationClaimed && this.activeConversationId !== undefined && cwd === this.cwd) {
        this.initialConversationClaimed = true
        this.warmNextSession(cwd)
        return { sessionId: this.activeConversationId }
      }
      const cached = this.spare
      const pending = cached !== undefined && this.spareCwd === cwd ? cached : this.prepareSession(undefined, cwd)
      if (cached !== undefined && this.spareCwd !== cwd) void cached.then(worker => worker.close()).catch(() => undefined)
      this.spare = undefined
      const worker = await pending
      const sessionId = worker.activeConversationId!
      if (sessionId === this.activeConversationId || this.sessions.has(sessionId)) {
        await worker.close()
        throw new QoderAcpError('SESSION_MISMATCH', 'Qoder reused an existing conversation for session/new.')
      }
      this.sessions.set(sessionId, worker)
      this.warmNextSession(cwd)
      return { sessionId }
    }

    if (method === 'dsh/sessionModels') {
      const sessionId = String((params as Record<string, unknown>).sessionId)
      const catalog = await this.readModels()
      return { current: this.selections.get(sessionId) ?? { provider: 'qoder', model: 'host-settings' },
        routable: true, groups: catalog.groups, failures: [] }
    }
    if (method === 'dsh/selectModel') {
      const p = params as { sessionId: string; model: string; reasoningEffort?: string; cwd?: string }
      if (this.selecting.has(p.sessionId)) throw new QoderAcpError('PROMPT_IN_PROGRESS', 'A model change is already in progress.')
      const current = this.sessions.get(p.sessionId) ?? (p.sessionId === this.activeConversationId ? this : undefined)
      if (!current && !p.cwd) throw new QoderAcpError('SESSION_MISMATCH', 'Load the conversation before selecting its model.')
      if (current?.currentPromptPending) throw new QoderAcpError('PROMPT_IN_PROGRESS', 'Stop the reply before changing its model.')
      this.selecting.add(p.sessionId)
      try {
        const chosen = qoderSelectionArgs(await this.readModels(), p.model, p.reasoningEffort)
        const previous = this.selections.get(p.sessionId)
        if (current?.isReady() && previous?.model === chosen.selection.model
          && previous.reasoningEffort === chosen.selection.reasoningEffort) return { selected: previous }
        // Resume the same conversation with real CLI flags. Keep the old process usable on startup failure.
        const replacement = await this.prepareSession(p.sessionId, current?.cwd ?? p.cwd!, chosen.args)
        if (current?.currentPromptPending) { await replacement.close(); throw new QoderAcpError('PROMPT_IN_PROGRESS', 'A reply started during model selection.') }
        this.sessions.set(p.sessionId, replacement)
        this.selections.set(p.sessionId, chosen.selection)
        replacement.selections.set(p.sessionId, chosen.selection)
        if (current && current !== this) await current.close()
        else if (current === this) {
          const child = this.process
          this.process = undefined
          child?.stdout.removeAllListeners('data')
          if (child && !child.killed) child.kill('SIGTERM')
        }
        this.emitNotification('session/update', { sessionId: p.sessionId, update: { sessionUpdate: 'model_selection', selected: chosen.selection } })
        return { selected: chosen.selection }
      } finally { this.selecting.delete(p.sessionId) }
    }

    const sessionId = typeof (params as Record<string, unknown>)?.sessionId === 'string'
      ? (params as Record<string, unknown>).sessionId as string : undefined
    if (sessionId !== undefined && this.selecting.has(sessionId)) throw new QoderAcpError('PROMPT_IN_PROGRESS', 'A model change is in progress.')
    if (!this.sessionWorker && sessionId !== undefined && (sessionId !== this.activeConversationId || this.sessions.has(sessionId))) {
      let worker = this.sessions.get(sessionId)
      if (worker === undefined) {
        worker = await this.prepareSession(sessionId, typeof (params as Record<string, unknown>).cwd === 'string' ? (params as Record<string, unknown>).cwd as string : this.cwd)
        this.sessions.set(sessionId, worker)
      }
      return worker.call(method, params, timeoutMs)
    }
    if (method === 'session/load') {
      if (sessionId !== this.activeConversationId) throw new QoderAcpError('SESSION_MISMATCH', 'The process is bound to another conversation.')
      return { sessionId }
    }

    if (method === 'session/cancel') {
      await this.cancelTurn()
      return { cancelled: true }
    }

    if (method === 'session/prompt') {
      const p = params as { sessionId: string; prompt: Array<{ type: string; text?: string }> }
      const promptText = p.prompt.filter(item => item.type === 'text').map(item => item.text ?? '').join('\n')
      return this.sendPrompt(p.sessionId, promptText, timeoutMs ?? ACP_PROMPT_TIMEOUT_MS)
    }

    throw new QoderAcpError('METHOD_NOT_SUPPORTED', `Method ${method} is not supported by Qoder ACP adapter.`)
  }

  async respond(_id: string | number, _result: unknown): Promise<void> {
    // Currently auto-approved or handled via session permissions
  }

  async respondError(_id: string | number, _code: number, _message: string): Promise<void> {
    // Currently auto-approved or handled via session permissions
  }

  onInbound(handler: CursorAcpInboundHandler): () => void {
    this.inboundHandlers.add(handler)
    return () => this.inboundHandlers.delete(handler)
  }

  onUnavailable(handler: CursorAcpUnavailableHandler): () => void {
    this.unavailableHandlers.add(handler)
    return () => this.unavailableHandlers.delete(handler)
  }

  async cancelTurn(): Promise<void> {
    if (this.currentPromptPending) {
      clearTimeout(this.currentPromptPending.timer)
      const pending = this.currentPromptPending
      this.currentPromptPending = undefined
      pending.resolve({ stopReason: 'cancelled' })
    }

    const child = this.process
    this.process = undefined
    this.ready = false
    this.stdoutBuffer = Buffer.alloc(0)

    if (child !== undefined && child.exitCode === null && !child.killed) {
      child.stdout.removeAllListeners('data')
      child.stderr.removeAllListeners('data')
      child.kill('SIGINT')
      const timer = setTimeout(() => {
        if (child.exitCode === null && !child.killed) child.kill('SIGKILL')
      }, 1_000)
      timer.unref?.()
    }

    if (this.activeConversationId && !this.closed) {
      void this.start().catch(err => {
        this.logger?.warn('Failed to restart Qoder process after cancellation', { error: String(err) })
      })
    }
  }

  async close(): Promise<void> {
    if (this.closed) return
    this.closed = true
    const spare = this.spare
    this.spare = undefined
    void spare?.then(worker => worker.close()).catch(() => undefined)
    await Promise.all([...this.sessions.values()].map(worker => worker.close()))
    this.sessions.clear()
    this.ready = false
    if (this.currentPromptPending) {
      clearTimeout(this.currentPromptPending.timer)
      this.currentPromptPending.reject(new QoderAcpError('QODER_CLOSED', 'Qoder ACP was closed.'))
      this.currentPromptPending = undefined
    }
    const child = this.process
    this.process = undefined
    if (child === undefined || child.exitCode !== null || child.killed) return
    await new Promise<void>(resolve => {
      const timer = setTimeout(() => {
        child.kill('SIGKILL')
        resolve()
      }, 2_000)
      timer.unref?.()
      child.once('exit', () => {
        clearTimeout(timer)
        resolve()
      })
      child.kill('SIGTERM')
    })
  }

  private async startOnce(): Promise<void> {
    if (this.process !== undefined) {
      throw new QoderAcpError('QODER_STARTING', 'Qoder ACP is already starting.')
    }
    const bin = resolveQoderBinary(this.binary)
    if (this.closed) throw new QoderAcpError('QODER_CLOSED', 'The Qoder domain is closed.')
    const args = [...this.args]
    if (this.activeConversationId) {
      args.push('--resume', this.activeConversationId)
    }
    if (this.skipPermissions) {
      args.push('--dangerously-skip-permissions')
    }
    const child = this.spawnAcp(bin, args, this.cwd)
    this.process = child
    this.stdoutBuffer = Buffer.alloc(0)
    this.stderrBytes = 0

    let initResolved = false
    let rejectInit: ((error: Error) => void) | undefined
    const initPromise = new Promise<void>((resolve, reject) => {
      rejectInit = reject
      const timer = setTimeout(() => {
        if (!initResolved) {
          reject(new QoderAcpError('QODER_INIT_TIMEOUT', 'Timed out waiting for Qoder init event.'))
        }
      }, ACP_START_TIMEOUT_MS)
      timer.unref?.()

      const checkInit = (chunk: Buffer) => {
        this.consumeStdout(chunk, (event) => {
          if (event.type === 'system' && event.subtype === 'init') {
            initResolved = true
            clearTimeout(timer)
            const sessionId = event.session_id
            if (typeof sessionId === 'string') this.activeConversationId = sessionId
            resolve()
          }
        })
      }

      child.stdout.on('data', chunk => {
        if (!initResolved) {
          checkInit(Buffer.from(chunk as Uint8Array))
        } else {
          this.consumeStdout(Buffer.from(chunk as Uint8Array))
        }
      })
    })

    child.stderr.on('data', chunk => {
      this.stderrBytes = Math.min(MAX_STDERR_CAPTURE_BYTES, this.stderrBytes + Buffer.byteLength(chunk))
    })

    child.on('error', error => {
      if (this.process !== child) return
      this.ready = false
      if (!initResolved) {
        rejectInit?.(new QoderAcpError('QODER_BINARY_UNAVAILABLE', 'Failed to start the Qoder CLI.', { cause: error }))
      }
      if (!this.closed) {
        this.logger?.warn('Qoder binary error', { message: error.message })
        this.notifyUnavailable('QODER_BINARY_UNAVAILABLE')
      }
    })

    child.on('exit', (code, signal) => {
      if (this.process !== child) return
      this.process = undefined
      this.ready = false
      if (!initResolved) {
        rejectInit?.(new QoderAcpError('QODER_EXITED', 'Qoder exited before initialization.'))
      }
      if (this.currentPromptPending) {
        clearTimeout(this.currentPromptPending.timer)
        this.currentPromptPending.reject(new QoderAcpError('QODER_EXITED', 'Qoder exited unexpectedly.'))
        this.currentPromptPending = undefined
      }
      if (!this.closed) {
        this.logger?.warn('Qoder process exited', { code: code ?? 'none', signal: signal ?? 'none' })
        this.notifyUnavailable('QODER_EXITED')
      }
    })

    try {
      await initPromise
      this.ready = true
      this.warmNextSession()
      this.logger?.info('Qoder ACP ready', { conversationId: this.activeConversationId })
    } catch (err) {
      child.kill('SIGTERM')
      throw err
    }
  }

  private sendPrompt(sessionId: string, promptText: string, timeoutMs: number): Promise<unknown> {
    if (this.currentPromptPending) {
      throw new QoderAcpError('PROMPT_IN_PROGRESS', 'Another prompt is already in progress.')
    }
    const selected = this.selections.get(sessionId)
    if (selected) this.emitNotification('session/update', { sessionId, update: { sessionUpdate: 'model_selection', selected } })
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.currentPromptPending) {
          this.currentPromptPending = undefined
          reject(new QoderAcpError('QODER_REQUEST_TIMEOUT', 'Qoder turn timed out.'))
        }
      }, timeoutMs)
      timer.unref?.()

      this.currentPromptPending = { sessionId, resolve, reject, timer }

      // Claude-Code stream-json input frame.
      const payload = {
        type: 'user',
        message: { role: 'user', content: [{ type: 'text', text: promptText }] },
      }
      const data = Buffer.from(`${JSON.stringify(payload)}\n`, 'utf8')
      this.process?.stdin.write(data)
    })
  }

  private consumeStdout(chunk: Buffer, onRawEvent?: (event: Record<string, unknown>) => void): void {
    this.stdoutBuffer = Buffer.concat([this.stdoutBuffer, chunk])
    while (true) {
      const newlineIndex = this.stdoutBuffer.indexOf(0x0a)
      if (newlineIndex === -1) break

      const line = this.stdoutBuffer.subarray(0, newlineIndex).toString('utf8').trim()
      this.stdoutBuffer = this.stdoutBuffer.subarray(newlineIndex + 1)
      if (line === '') continue

      try {
        const parsed = JSON.parse(line) as Record<string, unknown>
        if (onRawEvent) {
          onRawEvent(parsed)
        }
        this.handleQoderEvent(parsed)
      } catch (err) {
        this.logger?.debug('Failed to parse qoder stdout line', { code: 'INVALID_QODER_STREAM_EVENT' })
      }
    }
  }

  private handleQoderEvent(event: Record<string, unknown>): void {
    const type = event.type
    const current = this.currentPromptPending
    const sessionId = current?.sessionId ?? this.activeConversationId ?? 'default'

    if (type === 'assistant' || type === 'user') {
      const message = event.message as { content?: unknown } | undefined
      const content = message?.content
      const blocks: Array<Record<string, unknown>> = typeof content === 'string'
        ? [{ type: 'text', text: content }]
        : Array.isArray(content) ? content.filter((item): item is Record<string, unknown> => !!item && typeof item === 'object') : []
      for (const block of blocks) {
        const blockType = block.type
        if (blockType === 'text' && typeof block.text === 'string' && block.text.length > 0) {
          this.emitNotification('session/update', { sessionId, update: {
            sessionUpdate: type === 'user' ? 'user_message_chunk' : 'agent_message_chunk', text: block.text } })
        } else if (blockType === 'thinking' && typeof block.thinking === 'string' && block.thinking.trim()) {
          this.emitNotification('session/update', { sessionId, update: { sessionUpdate: 'agent_thought_chunk', text: block.thinking } })
        } else if (blockType === 'tool_use' && typeof block.id === 'string') {
          this.emitNotification('session/update', { sessionId, update: {
            sessionUpdate: 'tool_call', callId: block.id, name: typeof block.name === 'string' ? block.name : 'tool', parameters: block.input ?? {} } })
        } else if (blockType === 'tool_result' && typeof block.tool_use_id === 'string') {
          const output = toolResultText(block.content)
          this.emitNotification('session/update', { sessionId, update: {
            sessionUpdate: 'tool_call_update', callId: block.tool_use_id, status: block.is_error === true ? 'failed' : 'completed', output } })
        }
      }
    } else if (type === 'result') {
      if (current) {
        clearTimeout(current.timer)
        this.currentPromptPending = undefined
        const subtype = event.subtype
        if (subtype === 'success') {
          current.resolve({ stopReason: 'end_turn', response: typeof event.result === 'string' ? event.result : undefined })
        } else {
          current.reject(new QoderAcpError('QODER_TURN_FAILED', String(event.result ?? event.error ?? 'Execution error')))
        }
      }
    }
  }

  private emitNotification(method: string, params: unknown): void {
    const notification: CursorAcpInbound = { kind: 'notification', method, params }
    for (const handler of this.inboundHandlers) {
      try {
        handler(notification)
      } catch (err) {
        this.logger?.warn('Error in inbound ACP handler', { error: String(err) })
      }
    }
  }

  private notifyUnavailable(code: string): void {
    for (const handler of this.unavailableHandlers) {
      try {
        handler(code)
      } catch (err) {
        this.logger?.warn('Error in unavailable ACP handler', { error: String(err) })
      }
    }
  }
}

function toolResultText(content: unknown): string {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content.flatMap(item => {
      if (item && typeof item === 'object' && (item as Record<string, unknown>).type === 'text' && typeof (item as Record<string, unknown>).text === 'string') {
        return [(item as Record<string, unknown>).text as string]
      }
      return []
    }).join('\n')
  }
  return content === undefined || content === null ? '' : JSON.stringify(content)
}

function withoutSelectionArgs(args: string[]): string[] {
  const filtered: string[] = []
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '-m' || args[i] === '--model' || args[i] === '--reasoning-effort') { i++; continue }
    if (args[i]!.startsWith('--model=') || args[i]!.startsWith('--reasoning-effort=') || args[i]!.startsWith('-m=')) continue
    filtered.push(args[i]!)
  }
  return filtered
}