import { open, readdir, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, basename } from 'node:path'

/** Qoder persists Claude-Code-style transcripts at ~/.qoder/projects/<encoded-cwd>/<session-id>.jsonl. */
export function qoderProjectsDir(): string {
  return join(homedir(), '.qoder', 'projects')
}

/** Qoder encodes a workspace path by replacing both '/' and '.' with '-' (e.g. /Users/mac/.qoder → -Users-mac--qoder). */
export function encodeQoderCwd(cwd: string): string {
  return cwd.replace(/[/.]/g, '-')
}

interface HeadMeta { sessionId?: string; cwd?: string; title?: string }

function parseHead(text: string): HeadMeta {
  const meta: HeadMeta = {}
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed) continue
    let record: Record<string, unknown>
    try { record = JSON.parse(trimmed) as Record<string, unknown> } catch { continue }
    const type = record.type
    if (type === 'workspace-directories') {
      if (typeof record.sessionId === 'string') meta.sessionId ??= record.sessionId
      const dirs = record.directories
      if (Array.isArray(dirs) && typeof dirs[0] === 'string') meta.cwd ??= dirs[0]
    } else if (type === 'ai-title') {
      if (typeof record.aiTitle === 'string' && record.aiTitle.trim()) meta.title ??= record.aiTitle.trim()
    } else if ((type === 'user' || type === 'assistant') && typeof record.cwd === 'string') {
      meta.cwd ??= record.cwd
      if (typeof record.sessionId === 'string') meta.sessionId ??= record.sessionId
    }
    if (meta.sessionId && meta.cwd && meta.title) break
  }
  return meta
}

async function readHead(file: string, bytes = 65_536): Promise<string> {
  let handle
  try { handle = await open(file, 'r') } catch { return '' }
  try {
    const buffer = Buffer.alloc(bytes)
    const { bytesRead } = await handle.read(buffer, 0, bytes, 0)
    return buffer.subarray(0, bytesRead).toString('utf8')
  } catch { return '' } finally { await handle.close().catch(() => undefined) }
}

export interface QoderSessionEntry { sessionId: string; cwd: string; title?: string; updatedAt?: string }

/**
 * Host-side session catalog for Qoder. Reads transcript metadata from disk; no CLI process
 * or login is required to list existing sessions.
 */
export async function listQoderSessions(cwd?: string): Promise<{ sessions: QoderSessionEntry[]; nextCursor: null }> {
  const root = qoderProjectsDir()
  if (!existsSync(root)) return { sessions: [], nextCursor: null }
  const entries: QoderSessionEntry[] = []
  let dirs: string[] = []
  try { dirs = await readdir(root) } catch { return { sessions: [], nextCursor: null } }
  for (const dir of dirs) {
    const dirPath = join(root, dir)
    let files: string[] = []
    try { files = (await readdir(dirPath)).filter(name => name.endsWith('.jsonl')) } catch { continue }
    for (const name of files) {
      const file = join(dirPath, name)
      const sessionIdFromFile = basename(name, '.jsonl')
      let head: HeadMeta = {}
      try { head = parseHead(await readHead(file)) } catch { continue }
      const sessionId = head.sessionId ?? sessionIdFromFile
      const sessionCwd = head.cwd
      if (!sessionCwd) continue
      if (cwd && sessionCwd !== cwd) continue
      let updatedAt: string | undefined
      try { updatedAt = (await stat(file)).mtime.toISOString() } catch { /* ignore */ }
      entries.push({ sessionId, cwd: sessionCwd, ...(head.title ? { title: head.title } : {}), ...(updatedAt ? { updatedAt } : {}) })
    }
  }
  entries.sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
  return { sessions: entries, nextCursor: null }
}

/** Locate the transcript file for a session, preferring the encoded-cwd directory then a full scan. */
export async function findQoderTranscript(sessionId: string, cwd?: string): Promise<string | undefined> {
  const root = qoderProjectsDir()
  if (!existsSync(root)) return undefined
  const safeId = basename(sessionId)
  if (cwd) {
    const direct = join(root, encodeQoderCwd(cwd), `${safeId}.jsonl`)
    if (existsSync(direct)) return direct
  }
  let dirs: string[] = []
  try { dirs = await readdir(root) } catch { return undefined }
  for (const dir of dirs) {
    const candidate = join(root, dir, `${safeId}.jsonl`)
    if (existsSync(candidate)) return candidate
  }
  return undefined
}