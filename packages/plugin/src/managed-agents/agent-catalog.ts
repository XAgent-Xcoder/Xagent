import type { CursorAcpLike } from '../acp/adapters/cursor-process.js'
import { CursorAcpClient } from '../acp/adapters/cursor-process.js'
import { AntigravityAcpClient } from '../acp/adapters/antigravity-process.js'
import { QoderAcpClient } from '../acp/adapters/qoder-process.js'
import { HermesAcpClient } from '../acp/adapters/hermes-process.js'
import { PiAcpClient } from '../acp/adapters/pi-process.js'
import { OpencodeAcpClient } from '../acp/adapters/opencode-process.js'
import { IsolatedAcpClient } from '../acp/adapters/isolated-process.js'
import type { ManagedAgentOpen } from './types.js'

/**
 * A user-configured CLI agent. ACP over stdio is the universal transport seam:
 * any agent that speaks the Agent Client Protocol can be registered by command,
 * so the catalog is not limited to a fixed list of hand-written adapters.
 */
export interface ManagedAgentSpec {
  id: string
  title: string
  icon?: string
  command: string
  args?: string[]
}

export interface BuiltinAcpAgent {
  id: string
  title: string
  icon: string
  createClient: (input: ManagedAgentOpen) => CursorAcpLike
}

/**
 * Built-in ACP agents reuse the verified Host adapters from the ACP domain.
 * Registration only advertises the agent; opening a session spawns its CLI,
 * which must be installed and pre-authenticated on the Host. Availability is
 * reported as `unverified` — registration never proves installation.
 * Binary names and default arguments mirror the ACP domain defaults (config.ts).
 */
export const BUILTIN_ACP_AGENTS: readonly BuiltinAcpAgent[] = [
  { id: 'antigravity', title: 'Antigravity', icon: 'antigravity', createClient: input => new AntigravityAcpClient('agy', undefined, undefined, { args: ['--input-format', 'stream-json', '--output-format', 'stream-json'], cwd: input.workspacePath }) },
  { id: 'cursor', title: 'Cursor', icon: 'cursor', createClient: input => new IsolatedAcpClient('agent', undefined, { args: ['acp'], cwd: input.workspacePath, backend: 'cursor' }) },
  { id: 'pi', title: 'Pi', icon: 'pi', createClient: input => new PiAcpClient('pi-acp', undefined, { args: [], cwd: input.workspacePath }) },
  { id: 'opencode', title: 'OpenCode', icon: 'opencode', createClient: input => new OpencodeAcpClient('opencode', undefined, undefined, { args: ['acp'], cwd: input.workspacePath }) },
  { id: 'hermes', title: 'Hermes', icon: 'hermes', createClient: input => new HermesAcpClient('hermes', undefined, undefined, { args: ['acp'], cwd: input.workspacePath }) },
  { id: 'qoder', title: 'Qoder', icon: 'qoder', createClient: input => new QoderAcpClient('qodercli', undefined, undefined, { args: ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json'], cwd: input.workspacePath }) },
]

/**
 * Generic ACP client for a user-configured agent: one pre-authenticated stdio
 * process per session, no interactive login (authenticationMethod null). The
 * surrounding ManagedAcpAdapter owns lifecycle, approvals and event mapping.
 */
export function customAcpClient(spec: ManagedAgentSpec, input: ManagedAgentOpen): CursorAcpLike {
  return new CursorAcpClient(spec.command, undefined, undefined, { args: spec.args ?? ['acp'], cwd: input.workspacePath, authenticationMethod: null })
}
