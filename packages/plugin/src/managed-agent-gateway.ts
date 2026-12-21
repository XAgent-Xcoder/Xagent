import { AsyncValueQueue } from './codex/virtual-contract.js'
import type { RemoteTypertGatewayTarget, TypertGatewayLike, TypertRpcResult } from './typert-gateway-contract.js'
import type { NativeLiveActivityTracker, NativeTrackResult } from './native-live-activity.js'

export interface ManagedAgentCatalogEntry {
  sessionId: string
  workspaceId: string
  agentId: string
  archived?: boolean
  summary: Record<string, unknown>
}
export interface ManagedAgentNativeBackend extends RemoteTypertGatewayTarget {
  dispatch(endpoint: string, payload: unknown, signal: AbortSignal, peer?: unknown): Promise<TypertRpcResult>
  ownsSession(id: string): boolean
  /** Fast ownership resolution for persisted sessions without building full catalog summaries. */
  ownsPersistedSession?(id: string, signal: AbortSignal): Promise<boolean>
  catalog(signal: AbortSignal): Promise<readonly ManagedAgentCatalogEntry[]>
  subscribeCatalog(listener: () => void): () => void
  managedModelCatalog?(signal: AbortSignal): Promise<{ groups: readonly Record<string, unknown>[]; routableProviders: readonly string[]; failures: readonly Record<string, unknown>[]; default?: unknown }>
}

type Row = Record<string, unknown>
const row = (value: unknown): Row | undefined => typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Row : undefined
const argsOf = (payload: unknown): Row => row(row(payload)?.args) ?? {}
const requestOf = (payload: unknown): Row => row(argsOf(payload).request) ?? argsOf(payload)

function isLiveOwner(peer: unknown): boolean {
  const value = row(peer)
  return row(value?.principal)?.kind === 'owner' && value?.signal instanceof AbortSignal && !value.signal.aborted
}
function ownerDenied(): Error {
  return Object.assign(new Error('Managed Agent sessions require a live owner peer.'), { code: 'remote-access/denied', isDSHRemoteError: true, details: {} })
}
function ownerSignal(signal: AbortSignal, peer: unknown): AbortSignal {
  return AbortSignal.any([signal, (peer as { signal: AbortSignal }).signal])
}

/** Only the plugin registry confers ownership; a matching-looking ID is not authority. */
export function managedAgentOwnsRequest(backend: ManagedAgentNativeBackend, endpoint: string, payload: unknown): boolean {
  if (endpoint.startsWith('managedAgent/')) return true
  if (endpoint === '$events/result') return typeof argsOf(payload).eventId === 'string' && (argsOf(payload).eventId as string).startsWith('managed-agent:')
  const request = requestOf(payload)
  const id = request.sessionId ?? row(request.address)?.sessionId ?? row(request.address)?.id
  return typeof id === 'string' && backend.ownsSession(id)
    && (endpoint.startsWith('session/') || endpoint.startsWith('workspace/'))
}

/** Native create may name a blank from the merged list. Managed blanks are
 * not native drafts: decline only that reuse hint, preserving native validation,
 * workspace/preset selection and the original caller's authority. */
function withoutManagedBlank(args: unknown): Row {
  const outer = row(args) ?? {}
  const nested = row(outer.request)
  const { sessionId: _ignored, ...request } = nested ?? outer
  return nested ? { ...outer, request } : request
}

/** Merge membership into existing native workspaces; never invent a workspace or import Agent history. */
export function mergeManagedWorkspaces(value: unknown, entries: readonly ManagedAgentCatalogEntry[]): unknown {
  const source = row(value)
  if (!source || !Array.isArray(source.items)) return value
  return { ...source, archivedSessionIds: [...new Set([...(Array.isArray(source.archivedSessionIds) ? source.archivedSessionIds : []), ...entries.filter(entry => entry.archived).map(entry => entry.sessionId)])], items: source.items.map(item => {
    const workspace = row(item)
    if (!workspace || typeof workspace.workspaceId !== 'string' || !Array.isArray(workspace.sessionIds)) return item
    return { ...workspace, sessionIds: [...new Set([...workspace.sessionIds, ...entries.filter(entry => entry.workspaceId === workspace.workspaceId).map(entry => entry.sessionId)])] }
  }) }
}
function mergeSessions(value: unknown, entries: readonly ManagedAgentCatalogEntry[]): unknown {
  const source = row(value)
  if (!source || !Array.isArray(source.items)) return value
  const nativeIds = new Set(source.items.map(item => row(item)?.sessionId))
  return { ...source, items: [...source.items, ...entries.filter(entry => !nativeIds.has(entry.sessionId)).map(entry => entry.summary)] }
}
function mergeBusiness(result: TypertRpcResult, endpoint: string, entries: readonly ManagedAgentCatalogEntry[]): TypertRpcResult {
  if (!result.ok) return result
  if (endpoint === 'workspace/archiveSession' || endpoint === 'workspace/unarchiveSession') {
    const value = row(result.value) ?? {}
    return { ...result, value: { ...value, archivedSessionIds: [...new Set([...(Array.isArray(value.archivedSessionIds) ? value.archivedSessionIds : []), ...entries.filter(entry => entry.archived).map(entry => entry.sessionId)])] } }
  }
  return { ...result, value: endpoint === 'workspace/list' ? mergeManagedWorkspaces(result.value, entries) : mergeSessions(result.value, entries) }
}

function globalModelCatalog(endpoint: string, payload: unknown): boolean {
  const request = requestOf(payload)
  // DSH 0.3 renamed the global selector catalog to `models/catalog`; the old
  // `session/modelCatalog` name is still answered by 0.2.x Hosts. A request that
  // names a Session or address is scoped to that Session and is never global.
  if (endpoint !== 'session/modelCatalog' && endpoint !== 'models/catalog') return false
  return request.sessionId === undefined && request.address === undefined
}
async function mergeModels(result: TypertRpcResult, backend: ManagedAgentNativeBackend, signal: AbortSignal): Promise<TypertRpcResult> {
  if (!backend.managedModelCatalog) return result
  const extra = await backend.managedModelCatalog(signal)
  signal.throwIfAborted()
  if (!result.ok && !extra.groups.length) return result
  const native = result.ok ? row(result.value) ?? {} : {}
  const groups: Row[] = (Array.isArray(native.groups) ? native.groups : []).flatMap(value => row(value) ? [{ ...row(value)! }] : [])
  for (const group of extra.groups) {
    const existing = groups.find(value => value.id === group.id)
    if (!existing) groups.push({ ...group })
    else if (Array.isArray(existing.models) && Array.isArray(group.models)) {
      const ids = new Set(existing.models.map(value => row(value)?.id))
      existing.models = [...existing.models, ...group.models.filter(value => !ids.has(row(value)?.id))]
    }
  }
  return { ok: true, value: { ...native,
    ...(native.default === undefined && extra.default !== undefined ? { default: extra.default } : {}),
    groups,
    routableProviders: [...new Set([...(Array.isArray(native.routableProviders) ? native.routableProviders : []), ...extra.routableProviders])],
    failures: [...(Array.isArray(native.failures) ? native.failures : []), ...extra.failures,
      ...(!result.ok ? [{ id: 'native', name: 'DSH', message: 'The native DSH model catalog is unavailable.' }] : [])],
  } }
}

/** Install before TypertGatewaySwitch captures its local face. Native calls keep their original peer/uplink. */
export function installManagedAgentGateway(gateway: TypertGatewayLike, backend: ManagedAgentNativeBackend): () => void {
  type Runtime = TypertGatewayLike & { dispatchRpc?: (...args: any[]) => Promise<TypertRpcResult>; openWireStream?: (...args: any[]) => Promise<AsyncIterable<unknown>> }
  const runtime = gateway as Runtime
  const invoke = runtime.invoke
  const dispatch = runtime.dispatchRpc
  const stream = runtime.stream
  const open = runtime.openWireStream
  // A phone may resume directly after Host restart without listing sessions first.
  // Resolve persisted membership for trusted callers before deciding native vs managed.
  const owns = async (endpoint: string, payload: unknown, signal: AbortSignal, peer: unknown) => {
    if (managedAgentOwnsRequest(backend, endpoint, payload)) return true
    const request = requestOf(payload)
    const id = request.sessionId ?? row(request.address)?.sessionId ?? row(request.address)?.id
    if (typeof id === 'string' && (endpoint.startsWith('session/') || endpoint.startsWith('workspace/'))
      && (peer === undefined || isLiveOwner(peer))) {
      const effectiveSignal = isLiveOwner(peer) ? ownerSignal(signal, peer) : signal
      if (backend.ownsPersistedSession) return backend.ownsPersistedSession(id, effectiveSignal)
      await backend.catalog(effectiveSignal)
      return managedAgentOwnsRequest(backend, endpoint, payload)
    }
    return false
  }
  const merge = async (endpoint: string, result: TypertRpcResult, signal: AbortSignal, payload: unknown) => globalModelCatalog(endpoint, payload)
    ? mergeModels(result, backend, signal) : ['session/list', 'workspace/list', 'workspace/archiveSession', 'workspace/unarchiveSession'].includes(endpoint)
    ? mergeBusiness(result, endpoint, await backend.catalog(signal)) : result
  runtime.invoke = async request => {
    const endpoint = `${request.namespace}/${request.method}`
    if (await owns(endpoint, { args: request.args }, request.signal ?? new AbortController().signal, request.peer)) {
      if (!isLiveOwner(request.peer)) throw ownerDenied()
      if (endpoint === 'session/create') request = { ...request, args: withoutManagedBlank(request.args) }
      else return backend.invoke({ ...request, peer: request.peer, signal: ownerSignal(request.signal ?? new AbortController().signal, request.peer) })
    }
    let value: unknown
    try {
      const scopedNativeCatalog = endpoint === 'session/modelCatalog' && typeof requestOf({ args: request.args }).sessionId === 'string'
      value = await invoke.call(runtime, scopedNativeCatalog ? { ...request, args: {} } : request)
    }
    catch (error) {
      if (isLiveOwner(request.peer) && globalModelCatalog(endpoint, { args: request.args })) {
        const fallback = await mergeModels({ ok: false, error: { code: 'native-model-catalog/unavailable', message: 'Native catalog unavailable.', details: {} } }, backend, ownerSignal(request.signal ?? new AbortController().signal, request.peer))
        if (fallback.ok) return fallback.value
      }
      throw error
    }
    if (!isLiveOwner(request.peer)) return value
    const result = await merge(endpoint, { ok: true, value }, ownerSignal(request.signal ?? new AbortController().signal, request.peer), { args: request.args })
    return result.ok ? result.value : value
  }
  if (dispatch) runtime.dispatchRpc = async (...args) => {
    const [endpoint, payload, signal] = args as [string, unknown, AbortSignal]
    const peer = args[3]
    if (await owns(endpoint, payload, signal, peer)) {
      if (!isLiveOwner(peer)) return { ok: false, error: { code: 'remote-access/denied', message: ownerDenied().message, details: {} } }
      if (endpoint === 'session/create') args[1] = { ...row(payload), args: withoutManagedBlank(argsOf(payload)) }
      else return backend.dispatch(endpoint, payload, ownerSignal(signal, peer), peer)
    }
    if (endpoint === 'session/modelCatalog' && typeof requestOf(payload).sessionId === 'string') args[1] = { args: {} }
    const result = await dispatch.apply(runtime, args)
    return isLiveOwner(peer) ? merge(endpoint, result, ownerSignal(signal, peer), payload) : result
  }
  const mapStream = async (endpoint: string, openSource: (signal: AbortSignal) => Promise<AsyncIterable<unknown>>, signal: AbortSignal): Promise<AsyncIterable<unknown>> => {
    if (!['workspace/follow', '$events', 'session/control'].includes(endpoint)) return openSource(signal)
    const queue = new AsyncValueQueue(signal)
    const lifetime = new AbortController()
    const combined = AbortSignal.any([signal, lifetime.signal])
    let nativeWorkspace: Row | undefined
    // The native controller publishes api-session/activity only when a session receives a
    // user message, carrying that message's own time (dsh-api-session-controller:
    // ctx.on('session/event', user/message -> emit activity, event.time)). Managed turns
    // append many event kinds, and the store's updatedAt follows the newest event of any
    // kind, so broadcasting activity from every catalog change would re-stamp sibling rows
    // and drift the chatting row away from the message time. Track each session's last
    // observed user-prompt time instead and emit activity only when it advances.
    const lastPromptAtOf = (summary: Record<string, unknown>): number | undefined => {
      const projections = summary.projections as { values?: { sessionListMetadata?: { lastPromptAt?: unknown } } } | undefined
      const at = projections?.values?.sessionListMetadata?.lastPromptAt
      return typeof at === 'number' && at > 0 ? at : undefined
    }
    let knownManagedIds = new Set<string>()
    const knownLastPromptAt = new Map<string, number>()
    const knownSummaries = new Map<string, string>()
    const knownSummaryRefs = new Map<string, Record<string, unknown>>()
    const knownRunning = new Map<string, boolean>()
    if (endpoint === '$events') {
      // Seed diff baselines from the catalog present at stream open so the very first
      // catalog change after reconnect emits only the changed session(s), never a burst
      // of every pre-existing managed session (which would exceed relay frame budgets).
      const initialEntries = await backend.catalog(combined)
      knownManagedIds = new Set(initialEntries.map(entry => entry.sessionId))
      for (const entry of initialEntries) {
        knownSummaryRefs.set(entry.sessionId, entry.summary)
        knownSummaries.set(entry.sessionId, JSON.stringify(entry.summary))
        knownRunning.set(entry.sessionId, entry.summary.running === true)
        const lastPromptAt = lastPromptAtOf(entry.summary)
        if (lastPromptAt !== undefined) knownLastPromptAt.set(entry.sessionId, lastPromptAt)
      }
    }
    const runRefresh = async () => {
      if (combined.aborted) return
      if (endpoint === 'workspace/follow') {
        if (!nativeWorkspace) return
        const entries = await backend.catalog(combined)
        if (!combined.aborted && nativeWorkspace) queue.push({ type: 'replace', value: mergeManagedWorkspaces(nativeWorkspace, entries) })
        return
      }
      if (endpoint === '$events') {
        const entries = await backend.catalog(combined)
        if (combined.aborted) return
        const currentIds = new Set(entries.map(entry => entry.sessionId))
        const membershipChanged = currentIds.size !== knownManagedIds.size || [...currentIds].some(id => !knownManagedIds.has(id))
        for (const id of knownManagedIds) if (!currentIds.has(id)) {
          queue.push({ type: 'emit', event: 'api-session/removed', args: [id] })
          knownLastPromptAt.delete(id)
          knownSummaries.delete(id)
          knownSummaryRefs.delete(id)
          knownRunning.delete(id)
        }
        for (const entry of entries) {
          if (knownSummaryRefs.get(entry.sessionId) === entry.summary) continue
          knownSummaryRefs.set(entry.sessionId, entry.summary)
          const summary = JSON.stringify(entry.summary)
          if (knownSummaries.get(entry.sessionId) !== summary) {
            knownSummaries.set(entry.sessionId, summary)
            queue.push({ type: 'emit', event: 'api-session/added', args: [entry.summary] })
          }
          // Native DSH does not update an attached Session's running flag
          // from added summaries. Explicit status is required when the flag
          // changes; unchanged catalog refreshes must not replay every session
          // because relay frames share the Server's per-connection frame budget.
          const running = entry.summary.running === true
          if (knownRunning.get(entry.sessionId) !== running) {
            knownRunning.set(entry.sessionId, running)
            queue.push({ type: 'emit', event: 'api-session/status', args: [entry.sessionId, running] })
          }
          // Native controllers refresh a sidebar row's updatedAt only from an
          // api-session/activity mutation, and only for a user message, carrying
          // that message's own time. A managed turn appends assistant and tool
          // events too, and the store's updatedAt follows whichever came last, so
          // broadcasting activity on every catalog change would re-stamp sibling
          // rows and drift the chatting row away from the message time. Emit only
          // when the session's lastPromptAt advances; the row created by `added`
          // on reconnect already carries the store's updatedAt.
          const lastPromptAt = lastPromptAtOf(entry.summary)
          const previous = knownLastPromptAt.get(entry.sessionId)
          if (lastPromptAt !== undefined && (previous === undefined || lastPromptAt > previous)) {
            knownLastPromptAt.set(entry.sessionId, lastPromptAt)
            queue.push({ type: 'emit', event: 'api-session/activity', args: [entry.sessionId, lastPromptAt] })
          }
        }
        if (membershipChanged) queue.push({ type: 'emit', event: 'llm/models-updated', args: ['xcodex-remote'] })
        knownManagedIds = currentIds
      }
    }
    let refreshing = false
    let refreshPending = false
    // session/control merges projections directly from backend.open('session/control');
    // subscribing to catalog refreshes there only wastes full catalog scans.
    const unsubscribe = endpoint === 'session/control' ? () => {} : backend.subscribeCatalog(() => {
      if (combined.aborted) return
      if (refreshing) { refreshPending = true; return }
      refreshing = true
      void (async () => {
        try {
          do {
            refreshPending = false
            if (combined.aborted) return
            await runRefresh()
          } while (refreshPending && !combined.aborted)
        } catch (error) {
          const message = error instanceof Error ? error.message : ''
          if (combined.aborted || message === 'MANAGED_AUTH_CHANGED' || message === 'MANAGED_AUTH_REQUIRED') {
            lifetime.abort(); queue.close()
          }
        } finally {
          refreshing = false
        }
      })()
    })
    void (async () => {
      try {
        for await (const frame of await openSource(combined)) {
          if (combined.aborted) break
          const item = row(frame)
          if (endpoint === 'workspace/follow' && (item?.type === 'baseline' || item?.type === 'replace')) {
            nativeWorkspace = row(item.value)
            queue.push({ ...item, value: mergeManagedWorkspaces(item.value, await backend.catalog(combined)) })
          } else if (endpoint === 'workspace/follow' && item?.type === 'upsert') {
            const workspace = row(item.workspace)
            if (nativeWorkspace && Array.isArray(nativeWorkspace.items) && workspace) {
              nativeWorkspace = { ...nativeWorkspace, items: [...nativeWorkspace.items.filter(value => row(value)?.workspaceId !== workspace.workspaceId), workspace] }
            }
            const merged = row(mergeManagedWorkspaces({ items: [item.workspace] }, await backend.catalog(combined)))
            queue.push({ ...item, workspace: (merged?.items as unknown[])[0] })
          } else {
            if (endpoint === 'workspace/follow' && item?.type === 'remove' && nativeWorkspace && Array.isArray(nativeWorkspace.items)) nativeWorkspace = { ...nativeWorkspace, items: nativeWorkspace.items.filter(value => row(value)?.workspaceId !== item.workspaceId) }
            if (endpoint === 'workspace/follow' && nativeWorkspace) {
              if (item?.type === 'archived') nativeWorkspace = { ...nativeWorkspace, archivedSessionIds: item.archivedSessionIds }
              if (item?.type === 'pinned') nativeWorkspace = { ...nativeWorkspace, pinnedSessionIds: item.pinnedSessionIds }
              if (item?.type === 'order' && Array.isArray(item.workspaceIds) && Array.isArray(nativeWorkspace.items)) {
                const items = nativeWorkspace.items
                nativeWorkspace = { ...nativeWorkspace, items: item.workspaceIds.flatMap(id => items.filter(value => row(value)?.workspaceId === id)) }
              }
            }
            if (endpoint === 'workspace/follow' && item?.type === 'archived') {
              const entries = await backend.catalog(combined)
              queue.push({ ...item, archivedSessionIds: [...new Set([...(Array.isArray(item.archivedSessionIds) ? item.archivedSessionIds : []), ...entries.filter(entry => entry.archived).map(entry => entry.sessionId)])] })
            } else queue.push(frame)
          }
        }
      } finally { lifetime.abort(); unsubscribe(); queue.close() }
    })().catch(() => queue.close())
    if (endpoint === '$events' || endpoint === 'session/control') void (async () => {
      const extra = await backend.open(endpoint, { args: {} }, combined)
      for await (const frame of extra) {
        if (combined.aborted) break
        // Native carrier owns ready/baseline; never replace the native baseline.
        if (row(frame)?.type !== 'ready' && row(frame)?.type !== 'baseline') queue.push(frame)
      }
    })().catch(() => { lifetime.abort(); queue.close() })
    return queue.iterate(() => { lifetime.abort(); unsubscribe() })
  }
  if (stream) runtime.stream = async request => {
    const endpoint = `${request.namespace}/${request.method}`
    const signal = request.signal ?? new AbortController().signal
    if (await owns(endpoint, { args: request.args }, request.signal ?? new AbortController().signal, request.peer)) {
      if (!isLiveOwner(request.peer)) throw ownerDenied()
      return backend.open(endpoint, { args: request.args }, ownerSignal(signal, request.peer))
    }
    if (!isLiveOwner(request.peer)) return stream.call(runtime, request)
    return mapStream(endpoint, streamSignal => stream.call(runtime, { ...request, signal: streamSignal }), ownerSignal(signal, request.peer))
  }
  if (open) runtime.openWireStream = async (...args) => {
    const [endpoint, payload] = args as [string, unknown]
    const signal = (args.length >= 5 ? args[4] : args[2]) as AbortSignal
    const peer = args.length >= 5 ? args[3] : undefined
    if (await owns(endpoint, payload, signal, peer)) {
      if (!isLiveOwner(peer)) throw ownerDenied()
      return backend.open(endpoint, payload, ownerSignal(signal, peer))
    }
    if (!isLiveOwner(peer)) return open.apply(runtime, args)
    return mapStream(endpoint, streamSignal => { const forwarded = [...args]; forwarded[args.length >= 5 ? 4 : 2] = streamSignal; return open.apply(runtime, forwarded) }, ownerSignal(signal, peer))
  }
  if (open && runtime.openWireStream) Object.defineProperty(runtime.openWireStream, 'length', { value: open.length })
  return () => { runtime.invoke = invoke; runtime.dispatchRpc = dispatch; runtime.stream = stream; runtime.openWireStream = open }
}

/**
 * Unified liveActivity/track route. Intercepts the carrier's dispatchRpc before the managed
 * gateway's owns() check, routing the request to the managed backend when it owns the session,
 * or to the native DSH tracker otherwise. Works even when managedAgents.enabled === false.
 *
 *  The peer's peerDeviceId is the phone's authenticated identity — never the request body.
 *  When the managed backend owns the session it handles the full 3.0 protocol flow; the
 *  native tracker handles the same flow for native DSH sessions with source: 'dsh'.
 *
 *  Install order: installLiveActivityRoute() must be called BEFORE installManagedAgentGateway()
 *  so that the liveActivity wrapper captures the original (unwrapped) dispatchRpc, and the
 *  managed gateway's wrapper then sits on top. A liveActivity/track call reaches the live
 *  activity wrapper first, which routes to the native tracker without the managed gateway
 *  ever seeing it. Managed session tracking (managedAgent/trackLiveActivity) still goes to
 *  the managed gateway as before.
 */
export function installLiveActivityRoute(
  gateway: TypertGatewayLike,
  backendOf: () => ManagedAgentNativeBackend | undefined,
  tracker: NativeLiveActivityTracker | undefined,
  registrar: ((runRef: string, deviceId: string) => Promise<void>) | undefined,
): () => void {
  const runtime = gateway as TypertGatewayLike & { dispatchRpc?: (...args: any[]) => Promise<TypertRpcResult> }
  const original = runtime.dispatchRpc
  if (original === undefined) return () => {}
  runtime.dispatchRpc = async (...args: any[]) => {
    const [endpoint, payload, signal] = args as [string, unknown, AbortSignal]
    const peer = args[3]
    if (endpoint === 'liveActivity/track') {
      const request = requestOf(payload)
      const sessionId = str2(request.sessionId)
      if (sessionId === undefined) {
        return { ok: false, error: { code: 'gateway/bad-request', message: 'liveActivity/track requires a sessionId.', details: {} } }
      }
      if (!isLiveOwner(peer)) {
        return { ok: false, error: { code: 'remote-access/denied', message: 'liveActivity/track requires a live owner peer.', details: {} } }
      }
      const deviceId = peerDeviceId(peer)
      if (deviceId === undefined) {
        return { ok: false, error: { code: 'MANAGED_DEVICE_IDENTITY_REQUIRED', message: 'No authenticated device identity found on the peer.', details: {} } }
      }
      const backend = backendOf()
      // Route to the managed backend when it owns the session (full 3.0 protocol flow).
      let managedOwns = backend?.ownsSession(sessionId) === true
      if (!managedOwns && backend !== undefined) {
        // The session may have been created before this Host's restart; re-read membership
        // so a phone that resumes directly is still routed to the managed backend.
        try {
          const effectiveSignal = ownerSignal(signal, peer)
          managedOwns = backend.ownsPersistedSession
            ? await backend.ownsPersistedSession(sessionId, effectiveSignal)
            : (await backend.catalog(effectiveSignal)).some(entry => entry.sessionId === sessionId)
        }
        catch { managedOwns = false }
      }
      if (managedOwns && backend !== undefined) {
        return backend.dispatch('managedAgent/trackLiveActivity', { args: { sessionId } }, ownerSignal(signal, peer), peer)
      }
      // Route to the native DSH tracker.
      if (tracker === undefined) {
        return { ok: false, error: { code: 'TURN_NOT_ACTIVE', message: 'This session is not a native DSH session or has no active turn.', details: {} } }
      }
      const result = await tracker.track(sessionId, deviceId, registrar, ownerSignal(signal, peer)).catch(error => {
        if (error instanceof Error && 'code' in error && typeof error.code === 'string') {
          return { ok: false as const, error: { code: error.code, message: error.message, details: {} } }
        }
        return { ok: false as const, error: { code: 'TURN_NOT_ACTIVE', message: 'This session has no active native DSH turn.', details: {} } }
      })
      if (typeof result === 'object' && result !== null && 'ok' in result) return result as TypertRpcResult
      return { ok: true, value: result }
    }
    return original.apply(runtime, args)
  }
  return () => { runtime.dispatchRpc = original }
}

function peerDeviceId(peer: unknown): string | undefined {
  const value = row(peer)
  const id = value?.peerDeviceId
  return typeof id === 'string' && id !== '' ? id : undefined
}
function str2(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined
}
