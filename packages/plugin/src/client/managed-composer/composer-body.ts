import { agentGlyph } from '../managed-agent.js'
import { brandIcon } from '../brand.js'
import type { ClientReact } from '../types.js'
import { COMPOSER_IMAGE_MEDIA_TYPES, createPendingImages, imagesFromClipboard, imagesFromFileList, describeImageError, imageErrorId, isSupportedImageType, type ImageLimits, type ManagedImageBlock } from './composer-images.js'
import { createModelPicker, type ModelDirectoryLike } from './composer-model.js'

/** What the chain selector elects; becomes the component's `matched` prop. */
export interface ManagedComposerMatch { sessionId: string }

/** The managed-agent call surface the composer needs. `index.ts` wires the real `control`. */
export interface ManagedComposerDependencies {
  /** `session/prompt`. Returns `{ accepted: true }` or `{ accepted: true, queued: true }`. */
  prompt(payload: { sessionId: string; requestId: string; content: Array<ManagedImageBlock | { type: 'text'; text: string }> }): Promise<unknown>
  /** `session/cancel`. */
  cancel(sessionId: string): Promise<unknown>
  /** `session/updateQueue` — remove one queued row (the native dock's trash action). */
  removeFromQueue?(sessionId: string, requestId: string): Promise<unknown>
  /** `managedAgent.resumeQueue` — send a paused queue (the native dock's resume affordance). */
  resumeQueue?(sessionId: string): Promise<unknown>
  /** `managedAgent/chatState`. */
  chatState(sessionId: string): Promise<unknown>
  /** Fresh idempotency key for one send attempt. */
  newRequestId(): string
  /** The Host's image limits for this session, as published in the agent's capabilities. Absent when the
   *  session's agent accepts no images; pasted images are then refused with a clear reason. */
  agentId?(sessionId: string): string | undefined
  subscribeCapabilities?(listener: () => void): () => void
  imageLimits?(sessionId: string, refresh?: boolean): Promise<ImageLimits | undefined>
  /** The session's model directory, from `client/managed-model-directory.ts`. Resolves to undefined when
   *  the Host offers none for a session, and the composer then shows no model menu. */
  modelDirectory?(sessionId: string): ModelDirectoryLike | undefined
}

interface ChatState {
  questions: Array<{ requestId: string }>
  queue: Array<{ requestId: string; state: string; content?: Array<{ type: string; text?: string; attachment?: { mediaType?: string; bytes?: number } }> }>
  paused: boolean
  /** Whether a turn is in progress. Absent on a Host that predates the field. */
  running: boolean
}

/** The plain-text preview a queued row shows in the dock. Image rows name their pictures. */
function queuePreview(content: ChatState['queue'][number]['content'] | undefined, chinese: boolean): string {
  if (!Array.isArray(content) || content.length === 0) return chinese ? '待发送消息' : 'Pending message'
  let images = 0
  const text = content.filter(part => part.type === 'text' && typeof part.text === 'string')
    .map(part => part.text!.trim()).filter(Boolean).join(' ')
  for (const part of content) if (part.type === 'image') images += 1
  if (text === '') return chinese ? `${images} 张图片` : `${images} image${images === 1 ? '' : 's'}`
  return images === 0 ? text : `${text} · ${chinese ? `${images} 张图片` : `${images} image${images === 1 ? '' : 's'}`}`
}

const CHAT_STATE_POLL_MS = 1000

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? value as Record<string, unknown> : {}
}

/** Error codes survive `control` as either `message` or `code`, so both are consulted. */
function errorCode(reason: unknown): string {
  if (reason instanceof Error) return reason.message
  if (typeof reason === 'string') return reason
  return String(reason)
}

function readChatState(value: unknown): ChatState {
  const state = record(value)
  return {
    questions: Array.isArray(state.questions) ? state.questions as ChatState['questions'] : [],
    queue: Array.isArray(state.queue) ? state.queue as ChatState['queue'] : [],
    paused: state.paused === true,
    // Absent on an older Host, where only the client-side signals below apply.
    running: state.running === true,
  }
}

function glyph(React: ClientReact, name: 'attach' | 'send' | 'stop') {
  return React.createElement('svg', {
    width: 19, height: 19, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    strokeWidth: name === 'attach' ? 1.7 : 2.2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
  }, name === 'stop'
    ? React.createElement('rect', { x: 6, y: 6, width: 12, height: 12, rx: 2, fill: 'currentColor', stroke: 'none' })
    : React.createElement('path', { d: name === 'attach' ? 'M12 4v16M4 12h16' : 'M12 20V4m-7 7 7-7 7 7' }))
}

export function createComposerBody(React: ClientReact, chinese: boolean, dependencies: ManagedComposerDependencies) {
  const lookupDirectory = dependencies.modelDirectory
    ? (sessionId: string) => dependencies.modelDirectory!(sessionId) ?? undefined : undefined
  const ModelPicker = lookupDirectory ? createModelPicker(React, { directory: lookupDirectory }, chinese) : undefined
  return function ManagedComposerBody(props: { matched?: ManagedComposerMatch; sessionId?: string }): unknown {
    const sessionId = props.sessionId ?? props.matched?.sessionId ?? ''
    const agent = dependencies.agentId?.(sessionId)
    const agentName = agent === 'claude' || agent === 'claude-code' ? 'Claude Code' : agent === 'codex' ? 'Codex' : agent
    const [draft, setDraft] = React.useState('')
    const [sending, setSending] = React.useState(false)
    const [error, setError] = React.useState('')
    const [notice, setNotice] = React.useState('')
    const [queueRunning, setQueueRunning] = React.useState(false)
    const [turnRunning, setTurnRunning] = React.useState(false)
    // DSH-style queue dock: the rows waiting behind the running turn, and whether the queue is
    // paused (after a Stop) so a "resume" affordance is offered in place of a top-right button.
    const [queueItems, setQueueItems] = React.useState<ChatState['queue']>([])
    const [queuePaused, setQueuePaused] = React.useState(false)
    const queueBusy = React.useRef(false)
    // Pending images live outside React state: the list owns the image bytes and drops them on
    // remove, while `imageCount` only tells React when to draw the strip again.
    const images = React.useRef<ReturnType<typeof createPendingImages> | undefined>(undefined)
    // The hidden file input the picker button opens.
    const fileInput = React.useRef<HTMLInputElement | null>(null)
    if (images.current === undefined) images.current = createPendingImages()
    const [imageCount, setImageCount] = React.useState(0)
    const [imageError, setImageError] = React.useState('')
    const [dragging, setDragging] = React.useState(false)
    const limits = React.useRef<ImageLimits | undefined>(undefined)
    const [supportsImages, setSupportsImages] = React.useState(false)
    const showPicker = supportsImages || agent === 'claude' || agent === 'claude-code' || agent === 'codex'
    const sessionEpoch = React.useRef(0)
    const reading = React.useRef(false)
    const [loadingImage, setLoadingImage] = React.useState(false)
    React.useEffect(() => {
      let revision = 0
      const refresh = () => {
        const current = ++revision
        void dependencies.imageLimits?.(sessionId).then(value => {
          if (current !== revision) return
          limits.current = value
          setSupportsImages(!!value)
        }, () => {
          if (current === revision) { limits.current = undefined; setSupportsImages(false) }
        })
      }
      limits.current = undefined
      setSupportsImages(false)
      const unsubscribe = dependencies.subscribeCapabilities?.(refresh)
      refresh()
      return () => { revision++; unsubscribe?.() }
    }, [sessionId])
    const inFlight = React.useRef(false)
    // The idempotency key belongs to the draft text, not to the click: a retry
    // of the same text must reuse it, a different text must not.
    const attempt = React.useRef<{ text: string; requestId: string } | undefined>(undefined)

    React.useEffect(() => {
      let live = true, pending = false, unavailable = false
      setQueueRunning(false); setTurnRunning(false); setError(''); setNotice('')
      setDragging(false)
      setDraft(''); setSending(false); setLoadingImage(false)
      setQueueItems([]); setQueuePaused(false)
      queueBusy.current = false
      inFlight.current = false; reading.current = false
      images.current = createPendingImages()
      // Images belong to the session they were pasted into; never carry them into another one.
      setImageCount(0); setImageError('')
      attempt.current = undefined
      const refresh = async () => {
        if (pending || unavailable) return
        pending = true
        try {
          const state = readChatState(await dependencies.chatState(sessionId))
          if (live) {
            setQueueRunning(state.queue.some(item => item.state === 'dispatching'))
            setTurnRunning(state.running)
            setQueueItems(state.queue.filter(item => item.state === 'queued'))
            setQueuePaused(state.paused && state.queue.some(item => item.state === 'queued'))
          }
        } catch (reason) {
          // A missing session or a transient transport failure must not hide the
          // composer; stop polling only when the session itself is gone.
          if (live && errorCode(reason).includes('MANAGED_SESSION_NOT_FOUND')) unavailable = true
        } finally { pending = false }
      }
      void refresh()
      const timer = setInterval(() => { void refresh() }, CHAT_STATE_POLL_MS)
      return () => { live = false; sessionEpoch.current++; clearInterval(timer) }
    }, [sessionId])

    const hasImages = imageCount > 0
    const canSend = (draft.trim() !== '' || hasImages) && !sending && !loadingImage
    // The Host's running flag covers a turn that survives a page reload, when nothing is in
    // flight here. The other two signals keep Stop available on an older Host without the flag.
    const running = sending || queueRunning || turnRunning

    /** Add pasted or picked images. Each is checked against the session's limits before it is read. */
    const addImages = async (files: File[]) => {
      if (inFlight.current || reading.current) return
      setError(''); setImageError('')
      const epoch = sessionEpoch.current
      const pending = images.current!
      reading.current = true
      setLoadingImage(true)
      try {
        let policy = limits.current
        if (!policy && dependencies.imageLimits) {
          let timer: ReturnType<typeof setTimeout> | undefined
          try {
            policy = await Promise.race([
              dependencies.imageLimits(sessionId, true),
              new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), 8000) }),
            ])
          } catch {
            if (epoch === sessionEpoch.current) setImageError(chinese ? '无法读取主机图片设置，请检查连接后重试。' : 'Could not load image settings. Check the host connection.')
            return
          } finally { clearTimeout(timer) }
          if (epoch !== sessionEpoch.current) return
          limits.current = policy
          setSupportsImages(!!policy)
        }
        if (!policy) {
          setImageError(chinese ? '此会话不支持图片，请检查 DSH 主机的附件服务。' : 'This session does not accept images. Check the DSH attachment service.')
          return
        }
        for (const file of files) {
          if (!isSupportedImageType(file.type, policy)) { setImageError(describeImageError('unsupported-type', chinese, policy)); break }
          const result = await pending.add(file, undefined, policy)
          if (epoch !== sessionEpoch.current) return
          if (!result.ok) { setImageError(describeImageError(result.error, chinese, limits.current)); break }
        }
      } catch (reason) {
        if (epoch === sessionEpoch.current) setImageError(describeImageError(imageErrorId(errorCode(reason)), chinese, limits.current))
      } finally {
        if (epoch === sessionEpoch.current) {
          reading.current = false
          setLoadingImage(false)
          setImageCount(pending.count())
        }
      }
    }
    const removeImage = (index: number) => {
      images.current!.remove(index)
      setImageCount(images.current!.count())
    }
    const onPaste = (event: Event) => {
      const files = imagesFromClipboard((event as ClipboardEvent).clipboardData, limits.current)
      // Only an image paste is claimed; plain text keeps the browser's default paste.
      if (files.length === 0) return
      event.preventDefault()
      void addImages(files)
    }
    // A drag must be cancelled on dragover or the browser will not deliver a drop.
    const onDragOver = (event: Event) => {
      // Chromium protects file bytes until drop. Only inspect item metadata during dragover.
      const transfer = (event as DragEvent).dataTransfer
      if (!transfer || !Array.from(transfer.items ?? []).some(item => item.kind === 'file' && isSupportedImageType(item.type, limits.current))
        && !imagesFromFileList(transfer.files, limits.current).length) return
      event.preventDefault()
      if (!dragging) setDragging(true)
    }
    const onDragLeave = (event: Event) => { setDragging(false) }
    const onDrop = (event: Event) => {
      setDragging(false)
      const files = imagesFromClipboard((event as DragEvent).dataTransfer, limits.current)
      // A drop without an image is left to the page, which may open the file or do nothing.
      if (files.length === 0) return
      event.preventDefault()
      void addImages(files)
    }
    const onPick = (event: Event) => {
      const input = event.target as HTMLInputElement
      const files = imagesFromFileList(input.files, limits.current)
      // Reset so choosing the same file twice still fires a change event.
      input.value = ''
      if (files.length === 0) return
      void addImages(files)
    }

    const send = async () => {
      const text = draft.trim()
      if ((!text && !hasImages) || inFlight.current || reading.current) return
      const epoch = sessionEpoch.current
      inFlight.current = true
      setSending(true); setError(''); setNotice('')
      // Images lead, then the text, matching the DSH composer's order.
      const content: Array<ManagedImageBlock | { type: 'text'; text: string }> = [
        ...images.current!.blocks(),
        ...(text === '' ? [] : [{ type: 'text' as const, text }]),
      ]
      // The idempotency key belongs to what is sent, not to the click: a retry of the same message
      // must reuse it. Pending images keep their place in the list until the send succeeds.
      const signature = text + '\n' + images.current!.list().map(image => image.id).join(',')
      if (attempt.current?.text !== signature) attempt.current = { text: signature, requestId: dependencies.newRequestId() }
      const requestId = attempt.current.requestId
      try {
        const result = record(await dependencies.prompt({ sessionId, requestId, content }))
        if (epoch !== sessionEpoch.current) return
        // Accepted, queued or dispatched: the message is now the Host's, so drop the draft,
        // the pending images and the attempt. A queued acceptance only means "waiting".
        attempt.current = undefined
        images.current!.clear(); setImageCount(0)
        setDraft('')
        if (result.queued === true) { setNotice(chinese ? '已排队' : 'Queued') }
      } catch (reason) {
        if (epoch !== sessionEpoch.current) return
        const code = errorCode(reason)
        if (code.includes('MANAGED_SEND_OUTCOME_UNKNOWN')) {
          // Never resend automatically: the turn may already be running. Keep the
          // draft and the requestId so a manual retry stays idempotent.
          setError(chinese
            ? '发送结果未知，请先核对会话中的消息再决定是否重发。'
            : 'The send outcome is unknown. Check the conversation before sending again.')
        } else if (code.includes('MANAGED_SESSION_BUSY')) {
          setError(chinese
            ? '会话正忙，请稍候或先停止当前回答。'
            : 'The session is busy. Wait for it, or stop the current turn first.')
        } else {
          setError(code)
        }
      } finally {
        if (epoch === sessionEpoch.current) { inFlight.current = false; setSending(false) }
      }
    }

    const stop = async () => {
      setError(''); setNotice('')
      const epoch = sessionEpoch.current
      try { await dependencies.cancel(sessionId) }
      catch (reason) { if (epoch === sessionEpoch.current) setError(errorCode(reason)) }
    }

    // Drop one queued row. The backend splices the inbox projection, so the dock
    // clears on the next chatState poll — no local state to reconcile.
    const removeFromQueue = async (requestId: string) => {
      if (queueBusy.current) return
      queueBusy.current = true
      setError('')
      const epoch = sessionEpoch.current
      try {
        await dependencies.removeFromQueue?.(sessionId, requestId)
      } catch (reason) {
        if (epoch === sessionEpoch.current) setError(errorCode(reason))
      } finally { queueBusy.current = false }
    }
    // A stopped turn pauses the queue. Resume re-dispatches in FIFO order. The
    // affordance lives beside the rows, not in the session header.
    const resume = async () => {
      if (queueBusy.current) return
      queueBusy.current = true
      setError('')
      const epoch = sessionEpoch.current
      try {
        await dependencies.resumeQueue?.(sessionId)
      } catch (reason) {
        if (epoch === sessionEpoch.current) setError(errorCode(reason))
      } finally { queueBusy.current = false }
    }

    const onKeyDown = (event: Event) => {
      const key = event as KeyboardEvent
      if (key.key !== 'Enter' || key.shiftKey || key.isComposing) return
      key.preventDefault()
      void send()
    }

    const dockOpen = queueItems.length > 0
    return React.createElement('div', { className: 'xaManagedSeat' },
      agent && agentName ? React.createElement('div', { className: 'xaManagedHeading' },
        agentGlyph(React, agent), agentName) : null,
      dockOpen ? React.createElement('div', { className: 'xcodexManagedQueueDock', 'data-testid': 'managed-queue-dock' },
        React.createElement('ul', null,
          ...queueItems.map(item => React.createElement('li', {
            key: item.requestId, className: 'xcodexManagedQueueRow', 'data-state': item.state,
          },
            React.createElement('span', { className: 'xcodexManagedQueuePreview' }, queuePreview(item.content, chinese)),
            React.createElement('button', {
              type: 'button', 'data-testid': 'managed-queue-remove',
              'aria-label': chinese ? '移除排队消息' : 'Remove queued message',
              title: chinese ? '移除' : 'Remove', disabled: queueBusy.current,
              onClick: () => { void removeFromQueue(item.requestId) },
            }, '×'))))) : null,
      queuePaused ? React.createElement('div', { className: 'xcodexManagedQueueResume', 'data-testid': 'managed-queue-resume' },
        React.createElement('button', {
          type: 'button', disabled: queueBusy.current,
          onClick: () => { void resume() },
        }, chinese ? '继续发送排队消息' : 'Resume queued messages')) : null,
      React.createElement('div', {
      className: 'xcodexManagedComposer',
      'data-testid': 'managed-composer',
      'data-session-id': sessionId,
      'data-dragging': dragging ? 'true' : undefined,
      onPaste,
      onDragOver,
      onDragLeave,
      onDrop,
    },
      hasImages ? React.createElement('div', { className: 'xcodexManagedComposerImages' },
        ...images.current!.list().map((image, index) => React.createElement('span', {
          key: image.id, className: 'xcodexManagedComposerImage', 'data-testid': 'managed-composer-image',
        },
          // The preview is only a display copy; the sent bytes come from the pending list.
          React.createElement('img', { src: `data:${image.block.mediaType};base64,${image.block.data}`, alt: '' }),
          React.createElement('button', {
            type: 'button',
            'data-testid': 'managed-composer-image-remove',
            'aria-label': chinese ? '移除图片' : 'Remove image',
            disabled: sending, onClick: () => removeImage(index),
          }, '×')))) : null,
      React.createElement('textarea', {
        className: 'xcodexManagedComposerInput',
        'aria-label': chinese ? '消息' : 'Message',
        placeholder: agentName ? (chinese ? `给 ${agentName} 发送消息…` : `Message ${agentName}…`) : (chinese ? '输入消息…' : 'Send a message…'),
        rows: 1,
        value: draft,
        disabled: sending,
        onChange: (event: Event) => {
          setDraft((event.target as HTMLTextAreaElement).value)
          setError(''); setNotice('')
        },
        onKeyDown,
      }),
      React.createElement('div', { className: 'xcodexManagedComposerActions' },
        showPicker ? React.createElement('input', {
          type: 'file', accept: COMPOSER_IMAGE_MEDIA_TYPES.join(','), multiple: true, hidden: true,
          'data-testid': 'managed-composer-image-input', 'aria-hidden': true, tabIndex: -1,
          ref: fileInput,
          onChange: onPick,
        }) : null,
        showPicker ? React.createElement('button', {
          type: 'button',
          'data-testid': 'managed-composer-image-pick', title: chinese ? '添加图片' : 'Add images',
          'aria-label': chinese ? '添加图片' : 'Add images',
          className: 'xaAttach', disabled: sending || loadingImage,
          onClick: () => { fileInput.current?.click() },
        }, glyph(React, 'attach')) : null,
        // The model menu sits where DSH's own composer had it; it is absent without a model directory.
        ModelPicker ? React.createElement(ModelPicker, { key: sessionId, sessionId, agentId: agent }) : null,
        React.createElement('span', { className: 'xaComposerSpace' }),
        notice || loadingImage ? React.createElement('small', { role: 'status' },
          loadingImage ? (chinese ? '读取图片…' : 'Reading…') : notice) : null,
        React.createElement('span', { className: 'xaSignature', title: 'Xagent' },
          React.createElement('img', { src: brandIcon, alt: '', width: 16, height: 16 }), 'Xagent'),
        running ? React.createElement('button', {
          type: 'button', className: 'xaStop', 'aria-label': chinese ? '停止' : 'Stop',
          'data-testid': 'managed-composer-stop', title: chinese ? '停止' : 'Stop',
          onClick: () => { void stop() },
        }, glyph(React, 'stop')) : null,
        React.createElement('button', {
          type: 'button', className: 'xaSend',
          'data-testid': 'managed-composer-send', disabled: !canSend,
          title: chinese ? 'Enter 发送，Shift + Enter 换行' : 'Enter to send, Shift + Enter for a new line',
          onClick: () => { void send() },
        }, glyph(React, 'send'), React.createElement('span', { className: 'xaSrOnly' },
          sending ? chinese ? '发送中…' : 'Sending…' : chinese ? '发送' : 'Send'))),
      error ? React.createElement('p', { className: 'xaError', role: 'alert' }, error) : null,
      imageError ? React.createElement('p', { className: 'xaError', role: 'alert' }, imageError) : null))
  }
}