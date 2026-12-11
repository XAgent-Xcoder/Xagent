import { describe, expect, it } from 'vitest'
import {
  createManagedAgentRuntime, BUILTIN_ACP_AGENTS, customAcpClient,
  ManagedAcpAdapter, ManagedCodexAdapter, ManagedClaudeAdapter,
} from '../src/managed-agents/index.js'
import { CursorAcpClient } from '../src/acp/adapters/cursor-process.js'
import { resolveConfig } from '../src/config.js'

const builtinIds = ['antigravity', 'cursor', 'pi', 'opencode', 'hermes', 'qoder']

describe('managed agent catalog', () => {
  it('registers the native pair plus the built-in ACP batch', () => {
    const runtime = createManagedAgentRuntime()
    const ids = runtime.registry.definitions().map(definition => definition.agent)
    expect(ids).toEqual(['codex', 'claude', ...builtinIds])
    expect(BUILTIN_ACP_AGENTS.map(agent => agent.id)).toEqual(builtinIds)
    for (const definition of runtime.registry.definitions()) {
      expect(definition.title.length).toBeGreaterThan(0)
      expect(definition.icon.length).toBeGreaterThan(0)
      expect(definition.capabilities.steering).toBe('queue')
      expect(definition.capabilities.approvalEnforcement).toBe('provider')
    }
  })

  it('keeps native adapters for Codex/Claude and the ACP seam for the batch', () => {
    const runtime = createManagedAgentRuntime()
    expect(runtime.registry.registration('codex')?.adapter).toBeInstanceOf(ManagedCodexAdapter)
    expect(runtime.registry.registration('claude')?.adapter).toBeInstanceOf(ManagedClaudeAdapter)
    for (const id of builtinIds) {
      expect(runtime.registry.registration(id)?.adapter).toBeInstanceOf(ManagedAcpAdapter)
    }
  })

  it('registers user-configured agents and defaults their icon to the id', () => {
    const runtime = createManagedAgentRuntime(undefined, [
      { id: 'myagent', title: 'My Agent', command: 'myagent', args: ['acp'] },
      { id: 'other', title: 'Other', icon: 'custom-icon', command: 'other' },
    ])
    expect(runtime.registry.definition('myagent')).toMatchObject({ agent: 'myagent', title: 'My Agent', icon: 'myagent' })
    expect(runtime.registry.definition('other')).toMatchObject({ agent: 'other', title: 'Other', icon: 'custom-icon' })
    expect(runtime.registry.registration('myagent')?.adapter).toBeInstanceOf(ManagedAcpAdapter)
    expect(runtime.registry.definitions()).toHaveLength(8 + 2)
  })

  it('rejects a custom agent that shadows a built-in id', () => {
    expect(() => createManagedAgentRuntime(undefined, [
      { id: 'codex', title: 'Impostor', command: 'evil' },
    ])).toThrow('registered twice')
  })

  it('builds a pre-authenticated stdio client for a custom agent without spawning', () => {
    const client = customAcpClient(
      { id: 'x', title: 'X', command: 'x', args: ['acp', '--foo'] },
      { sessionId: 'managed-x', agent: 'x', workspacePath: '/workspace/x' },
    )
    expect(client).toBeInstanceOf(CursorAcpClient)
    expect(client.isReady()).toBe(false)
  })
})

describe('managed agent config', () => {
  it('carries configured agents through resolveConfig', () => {
    const resolved = resolveConfig({ managedAgents: { enabled: true, agents: [
      { id: 'foo', title: 'Foo', command: 'foo', args: ['acp'] },
    ] } })
    expect(resolved.managedAgents?.agents).toEqual([{ id: 'foo', title: 'Foo', command: 'foo', args: ['acp'] }])
  })

  it('omits agents when none are configured', () => {
    expect(resolveConfig({ managedAgents: { enabled: true } }).managedAgents?.agents).toBeUndefined()
  })

  it('rejects an invalid agent id', () => {
    expect(() => resolveConfig({ managedAgents: { agents: [
      { id: 'bad id!', title: 'T', command: 'c' },
    ] } })).toThrow()
  })
})
