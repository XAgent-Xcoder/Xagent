import { readFile, writeFile } from 'node:fs/promises'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { runScenarios } from '../../../scripts/test-scenarios.mjs'
import { IdentityStore, serverStorageDirectory } from '../src/identity-store.js'
import { ManagedSessionStore, type ManagedSessionScope } from '../src/managed-session-store/index.js'

const SERVER_URL = 'https://example.com'
const HOME = 'fixture-home'
// Two DSH entries on one serverUrl each derive their own session-store dir
// from serverUrl + entryId, but both read the same host identity directory.
const ENTRY_IDS = ['entry-a', 'entry-b'] as const
const WORKSPACE = 'workspace-a'
const OWNER_A = 'owner-a'
const OWNER_B = 'owner-b'

const directories: string[] = []
const stores: ManagedSessionStore[] = []
const openStores = new Map<string, ManagedSessionStore>()

function hostDir(root: string): string {
  return serverStorageDirectory(root, SERVER_URL, 'host')
}

function storeDir(root: string, entryId: string): string {
  // index.ts opens `join(`${defaultIdentityDirectory}-agent-sessions`, scopeKey)`.
  return join(`${root}-agent-sessions`, entryId)
}

function openStore(root: string, entryId: string): ManagedSessionStore {
  const directory = storeDir(root, entryId)
  if (!directories.includes(directory)) directories.push(directory)
  const existing = openStores.get(directory)
  if (existing !== undefined) return existing
  const store = ManagedSessionStore.open(directory)
  stores.push(store)
  openStores.set(directory, store)
  return store
}

function scope(ownerId: string, hostId: string): ManagedSessionScope {
  return { ownerId, hostId, workspaceId: WORKSPACE }
}

const CREATE_INPUT = { agentId: 'codex', providerId: 'codex', workspacePath: `/projects/${WORKSPACE}` }

function createSession(store: ManagedSessionStore, scope: ManagedSessionScope, operationId: string): string {
  return store.createSession(scope, { ...CREATE_INPUT, operationId }).id
}

/** Mimic the index.ts rotation recovery: verify the current identity, walk the whole
 *  predecessor chain, and rebind every ancestor under the current owner in one commit.
 *  Returns the ancestor ids the chain walk produced (most recent first). */
async function recover(root: string, entryId: string, ownerId: string): Promise<{ store: ManagedSessionStore; ancestors: string[] }> {
  const identities = new IdentityStore({ directory: hostDir(root), role: 'host' })
  await identities.loadOrCreate(HOME)
  const current = identities.current()
  const ancestors = await identities.collectAncestorHostIds()
  const store = openStore(root, entryId)
  store.rehostMany(ancestors, current.deviceId, ownerId)
  return { store, ancestors }
}

afterEach(() => {
  stores.splice(0).forEach(store => store.close())
  openStores.clear()
  directories.splice(0).forEach(directory => rmSync(directory, { recursive: true, force: true }))
})

describe('Host identity rotation preserves local managed sessions', () => {
  it('walks the full predecessor chain and rebinds owner sessions in one idempotent commit', async () => {
    // A session store opened only under C, with rows bound to A (before any recovery ran).
    // The chain A -> B -> C must be walked end to end and all three ids re-bound.
    const root = mkdtempSync(join(tmpdir(), 'dsh-rotation-'))
    const identities = new IdentityStore({ directory: hostDir(root), role: 'host' })
    const a = (await identities.loadOrCreate(HOME)).deviceId
    const storeA = openStore(root, ENTRY_IDS[0])
    const idA = createSession(storeA, scope(OWNER_A, a), 'create-a')
    const b = (await identities.reset(HOME)).deviceId
    // No recovery under B: the store stays closed through the second rotation.
    const c = (await new IdentityStore({ directory: hostDir(root), role: 'host' }).reset(HOME)).deviceId

    const { store, ancestors } = await recover(root, ENTRY_IDS[0], OWNER_A)
    expect(ancestors).toEqual([b, a])
    expect(store.getSession(scope(OWNER_A, c), idA).hostId).toBe(c)
    // Repeat recovery is a no-change commit, not a second bind.
    expect(store.rehostMany(ancestors, c, OWNER_A)).toBe(false)
    expect(store.listSessions(scope(OWNER_A, c)).map(session => session.id)).toEqual([idA])
  })

  it('isolates recovery by owner so a switched-away account cannot claim another account\'s rows', async () => {
    // Each scenario seeds a fresh world (two owner rows under identity A, then
    // one rotation A -> B) so a prior scenario's rebind cannot leak into the next
    // scenario's assertions. runScenarios reuses this setup and continues after a
    // failure, reporting the specific scenario name.
    const seed = async () => {
      const root = mkdtempSync(join(tmpdir(), 'dsh-rotation-'))
      const identities = new IdentityStore({ directory: hostDir(root), role: 'host' })
      const a = (await identities.loadOrCreate(HOME)).deviceId
      const store = openStore(root, ENTRY_IDS[0])
      const idA = createSession(store, scope(OWNER_A, a), 'create-a')
      const idB = createSession(store, scope(OWNER_B, a), 'create-b')
      const b = (await identities.reset(HOME)).deviceId
      return { root, a, b, idA, idB }
    }
    await runScenarios([
      {
        name: 'switch back to A rebinds the A row and leaves the B row untouched',
        run: async () => {
          const { root, a, b, idA, idB } = await seed()
          const { store, ancestors } = await recover(root, ENTRY_IDS[0], OWNER_A)
          expect(ancestors).toEqual([a])
          expect(store.getSession(scope(OWNER_A, b), idA).hostId).toBe(b)
          expect(store.getSession(scope(OWNER_B, a), idB).hostId).toBe(a)
          expect(store.listSessions(scope(OWNER_B, b))).toEqual([])
        },
      },
      {
        name: 'switching to B rebinds only the B row so the A row is isolated',
        run: async () => {
          const { root, a, b, idA, idB } = await seed()
          const { store } = await recover(root, ENTRY_IDS[0], OWNER_B)
          expect(store.getSession(scope(OWNER_B, b), idB).hostId).toBe(b)
          expect(store.getSession(scope(OWNER_A, a), idA).hostId).toBe(a)
          expect(store.listSessions(scope(OWNER_A, b))).toEqual([])
        },
      },
      {
        name: 'an orphaned forward edge to an id never installed cannot claim history',
        run: async () => {
          const { root, a, b } = await seed()
          // The on-disk chain is A -> B. A phantom B -> <phantom> edge that was
          // written but whose install failed must not enter the walk anchored on B.
          const phantom = '11111111-1111-7111-8111-111111111111'
          const edgePath = join(hostDir(root), 'host-rotations.json')
          const existing = JSON.parse(await readFile(edgePath, 'utf8'))
          existing.edges.push({ from: b, to: phantom })
          await writeFile(edgePath, JSON.stringify(existing, null, 2) + '\n', { mode: 0o600 })
          const { ancestors } = await recover(root, ENTRY_IDS[0], OWNER_A)
          expect(ancestors).toEqual([a])
          expect(ancestors).not.toContain(phantom)
        },
      },
    ], async () => undefined)
  })

  it('two entries on the same serverUrl each rebind their own store from the shared host chain', async () => {
    const root = mkdtempSync(join(tmpdir(), 'dsh-rotation-'))
    const identities = new IdentityStore({ directory: hostDir(root), role: 'host' })
    const a = (await identities.loadOrCreate(HOME)).deviceId
    for (const entryId of ENTRY_IDS) {
      const store = openStore(root, entryId)
      createSession(store, scope(OWNER_A, a), `create-${entryId}`)
    }
    const b = (await identities.reset(HOME)).deviceId
    for (const entryId of ENTRY_IDS) {
      const { store } = await recover(root, entryId, OWNER_A)
      expect(store.listSessions(scope(OWNER_A, b))).toHaveLength(1)
    }
  })

  it('CLI and Desktop resetting the same host dir serialize into one chain', async () => {
    const root = mkdtempSync(join(tmpdir(), 'dsh-rotation-'))
    const cli = new IdentityStore({ directory: hostDir(root), role: 'host' })
    const desktop = new IdentityStore({ directory: hostDir(root), role: 'host' })
    const a = (await cli.loadOrCreate(HOME)).deviceId
    expect((await desktop.loadOrCreate(HOME)).deviceId).toBe(a)
    const b = (await cli.reset(HOME)).deviceId
    const c = (await desktop.reset(HOME)).deviceId
    const storeA = openStore(root, ENTRY_IDS[0])
    const id = createSession(storeA, scope(OWNER_A, a), 'create-a')
    const { store, ancestors } = await recover(root, ENTRY_IDS[0], OWNER_A)
    expect(ancestors).toEqual([b, a])
    expect(store.getSession(scope(OWNER_A, c), id).hostId).toBe(c)
  })

  it('recovery is a no-change commit when nothing is bound to the ancestors', async () => {
    const root = mkdtempSync(join(tmpdir(), 'dsh-rotation-'))
    const identities = new IdentityStore({ directory: hostDir(root), role: 'host' })
    const a = (await identities.loadOrCreate(HOME)).deviceId
    const b = (await identities.reset(HOME)).deviceId
    const storeB = openStore(root, ENTRY_IDS[0])
    expect(storeB.listSessions(scope(OWNER_A, b))).toEqual([])
    const identities2 = new IdentityStore({ directory: hostDir(root), role: 'host' })
    await identities2.loadOrCreate(HOME)
    expect(await identities2.collectAncestorHostIds()).toEqual([a])
    expect(storeB.rehostMany([a], b, OWNER_A)).toBe(false)
  })
})
