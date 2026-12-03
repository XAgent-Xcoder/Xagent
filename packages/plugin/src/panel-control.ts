// Desktop panel requests use the selected authenticated carrier without changing
// the native DSH gateway target. Only the operations used by the panel are exposed.
import { z } from 'zod'
import type { RemoteTypertGateway } from './remote-typert-gateway.js'

const id = z.string().min(1).max(512)
const target = z.object({ hostId: id })
const session = target.extend({ workspaceId: id, sessionId: id })
const row = (v: unknown): Record<string, unknown> =>
  typeof v === 'object' && v !== null ? v as Record<string, unknown> : {}

// Some DSH session methods return a business result inside the carrier result.
async function invoke(gateway: RemoteTypertGateway, request: Parameters<RemoteTypertGateway['invoke']>[0]) {
  const value = await gateway.invoke(request)
  const result = row(value)
  if (result.ok === false) {
    const error = row(result.error)
    throw new Error(typeof error.message === 'string' ? error.message : 'Remote request rejected')
  }
  return result.ok === true ? result.value : value
}

async function baseline(gateway: RemoteTypertGateway, endpoint: string, args: Record<string, unknown>, signal: AbortSignal) {
  const stop = new AbortController()
  const source = await gateway.open(endpoint, { args }, AbortSignal.any([signal, stop.signal]))
  const iterator = source[Symbol.asyncIterator]()
  try {
    const first = await iterator.next()
    if (first.done) throw Error('Remote stream closed')
    return row(first.value)
  } finally {
    stop.abort()
    await iterator.return?.()
  }
}

interface PanelSession {
  sessionId: string
  title: string
  agent: string
  current: unknown
}

interface PanelWorkspace {
  workspaceId: string
  title: string
  path: string
  sessions: PanelSession[]
}

async function catalog(gateway: RemoteTypertGateway, signal: AbortSignal): Promise<PanelWorkspace[]> {
  const [workspaceFeed, list] = await Promise.all([
    baseline(gateway, 'workspace/follow', {}, signal),
    invoke(gateway, { namespace: 'session', method: 'list', args: { _request: {} }, signal }),
  ])
  const workspaces = row(workspaceFeed.value)
  const sessions = row(list).items
  if (workspaceFeed.type !== 'baseline' || !Array.isArray(workspaces.items) || !Array.isArray(sessions)) throw Error('Invalid remote catalog')
  const archived = new Set(Array.isArray(workspaces.archivedSessionIds) ? workspaces.archivedSessionIds : [])
  const byId = new Map(sessions.map(item => [item.sessionId, item]))
  return workspaces.items.map(item => ({
    workspaceId: String(item.workspaceId), title: String(item.title || item.path), path: String(item.path),
    sessions: (Array.isArray(item.sessionIds) ? item.sessionIds : []).flatMap((id: string) => {
      const s = byId.get(id)
      if (!s || archived.has(id) || s.parentSessionId || s.origin === 'subagent') return []
      const values = s.projections?.values
      return [{ sessionId: id, title: String(s.title || values?.title || ''), agent: String(values?.managedAgent?.agentId || 'dsh'),
        current: values?.modelSelection?.next ?? values?.modelSelection?.lastUsed ?? null }]
    }),
  }))
}

export async function panelControl(gateway: RemoteTypertGateway, action: string, payload: unknown, signal: AbortSignal) {
  if (action === 'catalog') return catalog(gateway, signal)
  if (action === 'createWorkspace') {
    const { path } = target.extend({ path: z.string().trim().min(1).max(4096) }).parse(payload)
    return invoke(gateway, { namespace: 'workspace', method: 'create', args: { request: { path } }, signal })
  }
  const { sessionId, workspaceId } = session.parse(payload)
  const workspaces = await catalog(gateway, signal)
  const found = workspaces.find(w => w.workspaceId === workspaceId)?.sessions.find(s => s.sessionId === sessionId)
  if (!found) throw Error('Session no longer belongs to this workspace')
  const call = (method: string, request: Record<string, unknown>) =>
    invoke(gateway, { namespace: 'session', method, args: { request: { sessionId, ...request } }, signal })
  if (action === 'models') {
    const result = row(await call('modelCatalog', {}))
    if (!Array.isArray(result.groups)) throw Error('Invalid remote model catalog')
    return { current: result.current ?? found.current ?? result.default,
      groups: result.groups.filter(group => found.agent === 'dsh' || group.id === found.agent) }
  }
  if (action === 'selectModel') {
    const { provider, model } = session.extend({ provider: id, model: id }).parse(payload)
    if (found.agent !== 'dsh' && provider !== found.agent) throw Error('Model belongs to another harness')
    return call('selectModel', { provider, model })
  }
  if (action === 'send') {
    const { text, requestId } = session.extend({ text: z.string().trim().min(1).max(65536), requestId: id }).parse(payload)
    return call('prompt', { requestId, mode: 'queue', content: [{ type: 'text', text }] })
  }
  if (action === 'history') {
    const request = { address: { kind: 'session', sessionId }, maxMessages: 50 }
    const cursor = session.extend({ cursor: z.object({ throughSeq: z.number().int().nonnegative(), beforeSeq: z.number().int().positive() }).optional() }).parse(payload).cursor
    const page = cursor ? row(await invoke(gateway, { namespace: 'session', method: 'page', args: { request: { ...request, ...cursor } }, signal }))
      : await baseline(gateway, 'session/follow', { request }, signal)
    if (!Array.isArray(page.records)) throw Error('Invalid remote history')
    const messages = page.records.flatMap(item => {
      const event = item.event
      if (!event || !['user/message', 'assistant/message', 'tool/result'].includes(event.type)) return []
      const data = event.data?.message ?? event.data
      const content = data?.content ?? data?.text ?? data?.output
      const text = Array.isArray(content) ? content.map(part => typeof part === 'string' ? part : part?.text || '').filter(Boolean).join('\n') : typeof content === 'string' ? content : ''
      return text ? [{ seq: event.seq, role: event.type.split('/')[0], text }] : []
    })
    const first = page.records[0]?.event?.seq
    return { messages, cursor: page.hasMore && first > 0 ? { throughSeq: cursor?.throughSeq ?? page.cursor, beforeSeq: first } : null }
  }
  throw Error('Unsupported panel operation')
}
