import { readFile } from 'node:fs/promises'
import type { CursorAcpInbound } from '../cursor-process.js'
import { claudeHistoryEvents } from '../claude-history.js'
import { findQoderTranscript } from './sessions.js'

type Block = Record<string, unknown>

function textOf(content: unknown): string {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content.flatMap(item => {
      if (item && typeof item === 'object' && (item as Block).type === 'text' && typeof (item as Block).text === 'string') return [(item as Block).text as string]
      return []
    }).join('\n')
  }
  return content === undefined || content === null ? '' : JSON.stringify(content)
}

function notification(sessionId: string, update: Record<string, unknown>): CursorAcpInbound {
  return { kind: 'notification', method: 'session/update', params: { sessionId, update } }
}

/** Project one persisted Qoder message into the ACP replay notifications claudeHistoryEvents consumes. */
function messageNotifications(sessionId: string, role: string, content: unknown): CursorAcpInbound[] {
  const out: CursorAcpInbound[] = []
  const blocks: Block[] = typeof content === 'string'
    ? [{ type: 'text', text: content }]
    : Array.isArray(content) ? content.filter((item): item is Block => !!item && typeof item === 'object') : []
  for (const block of blocks) {
    const type = block.type
    if (type === 'text' && typeof block.text === 'string') {
      out.push(notification(sessionId, { sessionUpdate: role === 'user' ? 'user_message_chunk' : 'agent_message_chunk', content: { type: 'text', text: block.text } }))
    } else if (type === 'thinking' && typeof block.thinking === 'string' && block.thinking.trim()) {
      out.push(notification(sessionId, { sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: block.thinking } }))
    } else if (type === 'tool_use' && typeof block.id === 'string') {
      out.push(notification(sessionId, { sessionUpdate: 'tool_call', toolCallId: block.id, title: typeof block.name === 'string' ? block.name : 'tool', rawInput: block.input ?? {} }))
    } else if (type === 'tool_result' && typeof block.tool_use_id === 'string') {
      const text = textOf(block.content)
      out.push(notification(sessionId, { sessionUpdate: 'tool_call_update', toolCallId: block.tool_use_id, status: block.is_error === true ? 'failed' : 'completed',
        content: text ? [{ type: 'content', content: { type: 'text', text } }] : [], rawOutput: text }))
    }
  }
  return out
}

/**
 * Replay a Qoder transcript as Host history events. Qoder stores Claude-Code-style JSONL,
 * so we project each message into ACP session/update notifications and reuse the shared
 * Claude history projection (labelled provider 'qoder').
 */
export async function qoderHistoryEvents(sessionId: string, cwd: string): Promise<unknown[]> {
  const file = await findQoderTranscript(sessionId, cwd)
  if (!file) return []
  let raw: string
  try { raw = await readFile(file, 'utf8') } catch { return [] }
  const messages: CursorAcpInbound[] = []
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed) continue
    let record: Record<string, unknown>
    try { record = JSON.parse(trimmed) as Record<string, unknown> } catch { continue }
    const type = record.type
    if (type !== 'user' && type !== 'assistant') continue
    const message = record.message as { role?: string; content?: unknown } | undefined
    if (!message) continue
    const role = typeof message.role === 'string' ? message.role : type
    messages.push(...messageNotifications(sessionId, role, message.content))
  }
  return claudeHistoryEvents(messages, sessionId, 'qoder')
}