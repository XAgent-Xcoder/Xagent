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
  /** `managedAgent/chatState`. */
  chatState(sessionId: string): Promise<unknown>
  /** Fresh idempotency key for one send attempt. */
  newRequestId(): string
  /** The Host's image limits for this session, as published in the agent's capabilities. Absent when the
   *  session's agent accepts no images; pasted images are then refused with a clear reason. */
  imageLimits?(sessionId: string): Promise<ImageLimits | undefined>
  /** The session's model directory, from `client/managed-model-directory.ts`. Resolves to undefined when
   *  the Host offers none for a session, and the composer then shows no model menu. */
  modelDirectory?(sessionId: string): ModelDirectoryLike | undefined
}

interface ChatState {
  questions: Array<{ requestId: string }>
  queue: Array<{ requestId: string; state: string }>
  paused: boolean
  /** Whether a turn is in progress. Absent on a Host that predates the field. */
  running: boolean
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

/**
 * Text composer body for managed sessions. Images, model selection and the
 * approval/question entries live in separate tasks and are not rendered here.
 *
 * Send idempotency: one draft text maps to one `requestId` until the send is
 * accepted, so a retry after a failure replays the same id and the Host
 * deduplicates it. Editing the draft produces a new id.
 */
export function createComposerBody(React: ClientReact, chinese: boolean, dependencies: ManagedComposerDependencies) {
  const lookupDirectory = dependencies.modelDirectory
    ? (sessionId: string) => dependencies.modelDirectory!(sessionId) ?? undefined : undefined
  const ModelPicker = lookupDirectory ? createModelPicker(React, { directory: lookupDirectory }, chinese) : undefined
  return function ManagedComposerBody(props: { matched?: ManagedComposerMatch; sessionId?: string }): unknown {
    const sessionId = props.sessionId ?? props.matched?.sessionId ?? ''
    const [draft, setDraft] = React.useState('')
    const [sending, setSending] = React.useState(false)
    const [error, setError] = React.useState('')
    const [notice, setNotice] = React.useState('')
    const [queued, setQueued] = React.useState(false)
    const [queueRunning, setQueueRunning] = React.useState(false)
    const [turnRunning, setTurnRunning] = React.useState(false)
    // Pending images live outside React state: the list owns the image bytes and drops them on
    // remove, while `imageCount` only tells React when to draw the strip again.
    const images = React.useRef<ReturnType<typeof createPendingImages> | undefined>(undefined)
    // The hidden file input the picker button opens.
    const fileInput = React.useRef<HTMLInputElement | null>(null)
    if (images.current === undefined) images.current = createPendingImages()
    const [imageCount, setImageCount] = React.useState(0)
    const [imageError, setImageError] = React.useState('')
    const [dragging, setDragging] = React.useState(false)
    // The Host's limits for this session, read once per session; the defaults apply until they arrive.
    const limits = React.useRef<ImageLimits | undefined>(undefined)
    React.useEffect(() => {
      let live = true
      limits.current = undefined
      void (dependencies.imageLimits?.(sessionId) ?? Promise.resolve(undefined)).then(value => { if (live) limits.current = value }, () => undefined)
      return () => { live = false }
    }, [sessionId])
    const inFlight = React.useRef(false)
    // The idempotency key belongs to the draft text, not to the click: a retry
    // of the same text must reuse it, a different text must not.
    const attempt = React.useRef<{ text: string; requestId: string } | undefined>(undefined)

    React.useEffect(() => {
      let live = true, pending = false, unavailable = false
      setQueued(false); setQueueRunning(false); setTurnRunning(false); setError(''); setNotice('')
      setDragging(false)
      // Images belong to the session they were pasted into; never carry them into another one.
      images.current!.clear(); setImageCount(0); setImageError('')
      attempt.current = undefined
      const refresh = async () => {
        if (pending || unavailable) return
        pending = true
        try {
          const state = readChatState(await dependencies.chatState(sessionId))
          if (live) {
            setQueueRunning(state.queue.some(item => item.state === 'dispatching'))
            setTurnRunning(state.running)
          }
        } catch (reason) {
          // A missing session or a transient transport failure must not hide the
          // composer; stop polling only when the session itself is gone.
          if (live && errorCode(reason).includes('MANAGED_SESSION_NOT_FOUND')) unavailable = true
        } finally { pending = false }
      }
      void refresh()
      const timer = setInterval(() => { void refresh() }, CHAT_STATE_POLL_MS)
      return () => { live = false; clearInterval(timer) }
    }, [sessionId])

    const hasImages = imageCount > 0
    const canSend = (draft.trim() !== '' || hasImages) && !sending
    // The Host's running flag covers a turn that survives a page reload, when nothing is in
    // flight here. The other two signals keep Stop available on an older Host without the flag.
    const running = sending || queueRunning || turnRunning

    /** Add pasted or picked images. Each is checked against the session's limits before it is read. */
    const addImages = async (files: File[]) => {
      setError(''); setImageError('')
      // An agent without image support publishes no limits at all. A session that does publish them may
      // still be loading: saying "not supported" then would be wrong, and the paste can simply be retried.
      if (dependencies.imageLimits === undefined) {
        setImageError(chinese ? '此 Agent 当前不支持图片。' : 'This agent does not accept images.')
        return
      }
      if (limits.current === undefined) {
        setImageError(chinese ? '图片设置尚未加载完成，请稍后再试。' : 'Image settings are still loading. Try again in a moment.')
        return
      }
      const supported = files.filter(file => isSupportedImageType(file.type, limits.current))
      if (supported.length === 0) { setImageError(describeImageError('unsupported-type', chinese, limits.current)); return }
      for (const file of supported) {
        const result = await images.current!.add(file, undefined, limits.current)
        if (!result.ok) { setImageError(describeImageError(result.error, chinese, limits.current)); break }
      }
      setImageCount(images.current!.count())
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
      if (imagesFromClipboard((event as DragEvent).dataTransfer, limits.current).length === 0) return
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
      if ((!text && !hasImages) || inFlight.current) return
      inFlight.current = true
      setSending(true); setError(''); setNotice(''); setQueued(false)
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
        // Accepted, queued or dispatched: the message is now the Host's, so drop the draft,
        // the pending images and the attempt. A queued acceptance only means "waiting".
        attempt.current = undefined
        images.current!.clear(); setImageCount(0)
        setDraft('')
        if (result.queued === true) { setQueued(true); setNotice(chinese ? '已排队' : 'Queued') }
      } catch (reason) {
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
        inFlight.current = false
        setSending(false)
      }
    }

    const stop = async () => {
      setError(''); setNotice('')
      try { await dependencies.cancel(sessionId) }
      catch (reason) { setError(errorCode(reason)) }
    }

    const onKeyDown = (event: Event) => {
      const key = event as KeyboardEvent
      if (key.key !== 'Enter' || key.shiftKey || key.isComposing) return
      key.preventDefault()
      void send()
    }

    return React.createElement('div', {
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
            onClick: () => removeImage(index),
          }, '×')))) : null,
      React.createElement('textarea', {
        className: 'xcodexManagedComposerInput',
        'aria-label': chinese ? '消息' : 'Message',
        placeholder: chinese ? '给托管会话发消息…' : 'Message the managed session…',
        rows: 3,
        value: draft,
        disabled: sending,
        onChange: (event: Event) => {
          setDraft((event.target as HTMLTextAreaElement).value)
          setError(''); setNotice(''); setQueued(false)
        },
        onKeyDown,
      }),
      React.createElement('div', { className: 'xcodexManagedComposerActions' },
        // An agent without image support publishes no limits; the picker is then not offered.
        dependencies.imageLimits ? React.createElement('input', {
          type: 'file', accept: COMPOSER_IMAGE_MEDIA_TYPES.join(','), multiple: true, hidden: true,
          'data-testid': 'managed-composer-image-input', 'aria-hidden': true, tabIndex: -1,
          ref: fileInput,
          onChange: onPick,
        }) : null,
        dependencies.imageLimits ? React.createElement('button', {
          type: 'button',
          'data-testid': 'managed-composer-image-pick', title: chinese ? '添加图片' : 'Add images',
          'aria-label': chinese ? '添加图片' : 'Add images',
          onClick: () => { fileInput.current?.click() },
        }, chinese ? '添加图片' : 'Add images') : null,
        // The model menu sits where DSH's own composer had it; it is absent without a model directory.
        ModelPicker ? React.createElement(ModelPicker, { sessionId }) : null,
        React.createElement('small', null, chinese ? 'Enter 发送，Shift+Enter 换行' : 'Enter sends, Shift+Enter adds a line'),
        queued ? React.createElement('small', { 'data-state': 'queued' }, chinese ? '已排队' : 'Queued') : null,
        running ? React.createElement('button', {
          type: 'button',
          'data-testid': 'managed-composer-stop',
          disabled: false,
          onClick: () => { void stop() },
        }, chinese ? '停止' : 'Stop') : null,
        React.createElement('button', {
          type: 'button',
          className: 'xaPrimary',
          'data-testid': 'managed-composer-send',
          disabled: !canSend,
          onClick: () => { void send() },
        }, sending ? chinese ? '发送中…' : 'Sending…' : chinese ? '发送' : 'Send')),
      error ? React.createElement('p', { className: 'xaError', role: 'alert' }, error) : null,
      imageError ? React.createElement('p', { className: 'xaError', role: 'alert' }, imageError) : null,
      notice ? React.createElement('p', { role: 'status' }, notice) : null)
  }
}