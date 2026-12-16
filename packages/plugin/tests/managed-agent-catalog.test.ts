import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createManagedAgentRuntime, BUILTIN_ACP_AGENTS, customAcpClient,
  ManagedAcpAdapter, ManagedCodexAdapter, ManagedClaudeAdapter,
  ManagedAgentRegistry, ManagedAgentRuntime,
} from '../src/managed-agents/index.js'
import { ManagedLaunchRegistry } from '../src/managed-agents/launch.js'
import { ManagedAgentBackend } from '../src/managed-agent-backend.js'
import { ManagedSessionStore } from '../src/managed-session-store/index.js'
import { CursorAcpClient } from '../src/acp/adapters/cursor-process.js'
import { resolveConfig } from '../src/config.js'

const cleanups: Array<() => Promise<void> | void> = []
afterEach(async () => { for (const cleanup of cleanups.splice(0)) await cleanup() })

const builtinIds = ['antigravity', 'cursor', 'pi', 'opencode', 'hermes']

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

  it('declares image prompts for the native pair only; ACP agents stay text-only', () => {
    const runtime = createManagedAgentRuntime(undefined, [{ id: 'myagent', title: 'My Agent', command: 'myagent' }])
    const imagePrompts = (id: string) => runtime.registry.capabilities(id)?.imagePrompts
    expect(imagePrompts('claude')).toBe(true)
    expect(imagePrompts('codex')).toBe(true)
    // The ACP seam sends one text part; it has no image path.
    for (const id of [...builtinIds, 'myagent']) expect(imagePrompts(id)).toBe(false)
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
    expect(runtime.registry.definitions()).toHaveLength(7 + 2)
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

describe('managed launch registry for ACP and custom agents', () => {
  it('exposes only the host profile to non-codex/claude agents and resolves without throwing', () => {
    const launches = new ManagedLaunchRegistry({
      profiles: [
        { id: 'work-codex', label: 'Work Codex', codexHome: '/profiles/codex' },
        { id: 'work-claude', label: 'Work Claude', claudeConfigDir: '/profiles/claude' },
      ],
    })
    expect(launches.options('codex').map(p => p.id)).toEqual(['host', 'work-codex'])
    expect(launches.options('claude').map(p => p.id)).toEqual(['host', 'work-claude'])
    expect(launches.options('cursor').map(p => p.id)).toEqual(['host'])
    expect(launches.options('my-custom-agent').map(p => p.id)).toEqual(['host'])

    const plan = launches.resolve({ sessionId: 's1', agent: 'cursor', workspacePath: '/workspace/demo' })
    expect(plan.cwd).toBe('/workspace/demo')
    expect(plan.ownerFingerprint).toMatch(/^[a-f0-9]{64}$/)

    expect(() => launches.resolve({ sessionId: 's2', agent: 'cursor', workspacePath: '/workspace/demo', selection: { profileId: 'work-claude' } }))
      .toThrow('Launch profile is unavailable.')
    expect(() => launches.resolve({ sessionId: 's3', agent: '../evil', workspacePath: '/workspace/demo' }))
      .toThrow('Invalid launch context.')
  })

  it('opens and prompts a non-codex/claude agent through ManagedAgentBackend with a real ManagedLaunchRegistry', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'catalog-launch-'))
    const store = ManagedSessionStore.open(dir)
    const send = vi.fn(async () => ({ state: 'accepted' as const, providerTurnId: 't1' }))
    const open = vi.fn(async (_input, emit) => {
      setTimeout(() => emit({ type: 'turn-completed', turnId: 't1', status: 'completed' }), 5)
      return { providerSessionId: 'cursor-prov-1', send, cancel: vi.fn(async () => {}), close: vi.fn(async () => {}), approve: vi.fn(async () => {}) }
    })
    const registry = new ManagedAgentRegistry([{
      definition: {
        agent: 'cursor', title: 'Cursor', icon: 'cursor',
        capabilities: { rewind: false, compact: false, threadGoal: false, contextUsage: false, imagePrompts: false, steering: 'queue', approvalEnforcement: 'provider' },
      },
      adapter: { open },
    }])
    const launches = new ManagedLaunchRegistry({ profiles: [{ id: 'c', label: 'C', claudeConfigDir: '/profiles/c' }] })
    const backend = new ManagedAgentBackend(store, new ManagedAgentRuntime(registry), () => ({ ownerId: 'o', hostId: 'h' }), async () => [{ workspaceId: 'w1', path: dir }], { launches })
    cleanups.push(async () => { await backend.close(); rmSync(dir, { recursive: true, force: true }) })

    const created = await backend.dispatch('managedAgent/create', { args: { workspaceId: 'w1', agentId: 'cursor', operationId: 'op-1' } }, new AbortController().signal)
    expect(created.ok).toBe(true)
    const sessionId = (created as { ok: true; value: { sessionId: string } }).value.sessionId
    const prompted = await backend.dispatch('session/prompt', { args: { sessionId, requestId: 'req-1', content: [{ type: 'text', text: 'hello cursor' }] } }, new AbortController().signal)
    expect(prompted.ok).toBe(true)
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1))
    expect(open).toHaveBeenCalledTimes(1)
  })
})
