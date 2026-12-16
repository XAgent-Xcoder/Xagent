import { defaultManagedLaunchRegistry, type ManagedLaunchRegistry } from './launch.js'
import { ManagedAcpAdapter } from './acp-adapter.js'
import { ManagedClaudeAdapter } from './claude-adapter.js'
import { ManagedCodexAdapter } from './codex-adapter.js'
import { ManagedAgentRegistry } from './registry.js'
import { ManagedAgentRuntime } from './runtime.js'
import { BUILTIN_ACP_AGENTS, customAcpClient, type ManagedAgentSpec } from './agent-catalog.js'
import type { AgentSessionCapabilities } from './capabilities.js'
import type { ManagedAgentRegistration } from './types.js'

export * from './types.js'
export * from './capabilities.js'
export { ManagedAgentRegistry, ManagedAgentRuntime, ManagedAcpAdapter, ManagedCodexAdapter, ManagedClaudeAdapter }
export { BUILTIN_ACP_AGENTS, customAcpClient, type ManagedAgentSpec, type BuiltinAcpAgent } from './agent-catalog.js'

/**
 * Catalog-driven registration. Codex and Claude Code keep their native adapters;
 * the built-in ACP batch reuses the verified Host ACP clients; user-configured
 * agents (config.managedAgents.agents) register any ACP-speaking CLI by command.
 * The registry rejects duplicate ids, so a custom agent cannot shadow a built-in.
 */
export function createManagedAgentRuntime(launches: ManagedLaunchRegistry = defaultManagedLaunchRegistry, customAgents: readonly ManagedAgentSpec[] = []): ManagedAgentRuntime {
  // The ACP seam sends one text part and has no image path; only the native adapters carry image blocks.
  const capabilities: AgentSessionCapabilities = {
    rewind: false, compact: false, threadGoal: false, contextUsage: false,
    imagePrompts: false, steering: 'queue', approvalEnforcement: 'provider',
  }
  const imageCapabilities: AgentSessionCapabilities = { ...capabilities, imagePrompts: true }
  const registrations: ManagedAgentRegistration[] = [
    { definition: { agent: 'codex', title: 'Codex', icon: 'codex', capabilities: imageCapabilities }, adapter: new ManagedCodexAdapter(undefined, launches) },
    { definition: { agent: 'claude', title: 'Claude Code', icon: 'claude', capabilities: imageCapabilities }, adapter: new ManagedClaudeAdapter(undefined, 'claude', launches) },
    ...BUILTIN_ACP_AGENTS.map(agent => ({ definition: { agent: agent.id, title: agent.title, icon: agent.icon, capabilities: { ...capabilities } }, adapter: new ManagedAcpAdapter(agent.createClient) })),
    ...customAgents.map(spec => ({ definition: { agent: spec.id, title: spec.title, icon: spec.icon ?? spec.id, capabilities: { ...capabilities } }, adapter: new ManagedAcpAdapter(input => customAcpClient(spec, input)) })),
  ]
  return new ManagedAgentRuntime(new ManagedAgentRegistry(registrations))
}
