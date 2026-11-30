import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { HostPluginRuntime } from '../src/service.js'
import { HostServerConnection } from '../src/server-connection.js'
import { HostServerApi } from '../src/server-api.js'
import type { ResolvedConfig } from '../src/config.js'
import type { SafeLogger } from '../src/logging.js'
import type { IdentityStore, HostIdentity } from '../src/identity-store.js'
import type { LiveActivityStateReport } from '@dsh-remote/protocol'

function config(): ResolvedConfig {
  return {
    terminal: { enabled: false },
    httpServerAllowlist: [],
    sidebar: { entry: 'standard' },
    loopback: { ports: [] },
    enabled: true,
    role: 'host',
    serverUrl: 'https://dsh.example',
    deviceName: 'Host',
    forceRelay: true,
    rotatePinnedPeerKey: false,
    logLevel: 'error',
    reconnect: { enabled: false, initialDelayMs: 100, maxDelayMs: 1_000, jitter: 0 },
    codex: { enabled: false, binary: 'codex' },
    cursor: { enabled: false, binary: 'agent' },
  }
}
function logger(): SafeLogger {
  return { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } as unknown as SafeLogger
}

describe('Host in-flight revision race (protocol section 3.2)', () => {
  it('does not clobber a newer report that overwrites a still-in-flight one', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'live-catchup-race-'))
    const identity: HostIdentity = {
      schemaVersion: 1, deviceId: 'host-1', name: 'Host',
      publicKey: 'host-public-key', privateKey: 'host-private-key', fingerprint: 'HOST',
    }
    const identities = {
      loadOrCreate: vi.fn(async () => identity),
      isTrusted: vi.fn(() => true),
      listTrustedPeers: vi.fn(() => []),
      trustedPeer: vi.fn(() => undefined),
      directory: dir,
    } as unknown as IdentityStore
    const flush = () => new Promise(resolve => setImmediate(resolve))
    const waitFor = async (predicate: () => boolean, what: string, timeoutMs = 2000) => {
      const start = Date.now()
      while (!predicate()) {
        if (Date.now() - start > timeoutMs) throw new Error(`Timed out waiting for ${what}`)
        await flush()
      }
    }
    // reportLiveActivity is the production seam. rev 1 is held in flight (its promise never
    // resolves until we release it); rev 2 overwrites the map while rev 1 is still sending.
    const delivered: LiveActivityStateReport[] = []
    let releaseRev1: (() => void) | undefined
    const report = vi.spyOn(HostServerApi.prototype, 'reportLiveActivity').mockImplementation(async function (this: unknown, report: LiveActivityStateReport) {
      // Record the report the moment it is handed to the API (i.e. it is now in flight), then hold
      // rev 1 so its response never arrives until we release it.
      delivered.push(report)
      if (report.revision === 1) {
        await new Promise<void>(resolve => { releaseRev1 = resolve })
      }
      return { stored: true }
    })
    let connection: HostServerConnection | undefined
    const start = vi.spyOn(HostServerConnection.prototype, 'start').mockImplementation(function (this: HostServerConnection) { connection = this })
    const runtime = new HostPluginRuntime(config(), identities, logger())
    await runtime.start()
    // rev 1 (running) is sent and stays in flight.
    runtime.reportLiveActivity({ runRef: 'run-1', revision: 1, state: 'running', occurredAt: 1700000000123 })
    await waitFor(() => delivered.some(r => r.revision === 1), 'rev 1 to start sending')
    // rev 2 (waiting_approval) overwrites the pending map while rev 1 is still in flight. Its own
    // flush-trigger returns early (already in flight), so nothing else would deliver it.
    runtime.reportLiveActivity({ runRef: 'run-1', revision: 2, state: 'waiting_approval', occurredAt: 1700000000456 })
    // Release rev 1. The in-flight loop must NOT delete the map entry that rev 2 now owns, and the
    // finally re-flush must deliver rev 2 — the race that drops the newer report.
    releaseRev1?.()
    await waitFor(() => delivered.some(r => r.revision === 2), 'rev 2 to be delivered after rev 1 resolves')
    expect(delivered.some(r => r.revision === 1)).toBe(true)
    expect(delivered.at(-1)?.state).toBe('waiting_approval')
    expect(delivered.at(-1)?.revision).toBe(2)
    report.mockRestore()
    start.mockRestore()
    await runtime.close()
    rmSync(dir, { recursive: true, force: true })
  })
})

describe('Host offline Live Activity catch-up (protocol section 3.2)', () => {
  it('delivers the terminal state after an offline window, with no new turn or user action', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'live-catchup-'))
    const identity: HostIdentity = {
      schemaVersion: 1, deviceId: 'host-1', name: 'Host',
      publicKey: 'host-public-key', privateKey: 'host-private-key', fingerprint: 'HOST',
    }
    const identities = {
      loadOrCreate: vi.fn(async () => identity),
      isTrusted: vi.fn(() => true),
      listTrustedPeers: vi.fn(() => []),
      trustedPeer: vi.fn(() => undefined),
      directory: dir,
    } as unknown as IdentityStore
    const flush = () => new Promise(resolve => setImmediate(resolve))
    // Drive the online/offline transition at the one production seam the runtime calls: the
    // HostServerApi.reportLiveActivity call its flushPendingLiveActivity makes. A success clears
    // the pending item; a thrown error (Server offline) keeps it for a later retry.
    let online = true
    const delivered: LiveActivityStateReport[] = []
    const report = vi.spyOn(HostServerApi.prototype, 'reportLiveActivity').mockImplementation(function (this: unknown, report: LiveActivityStateReport) {
      return online
        ? Promise.resolve({ stored: true }).then(() => { delivered.push(report); return { stored: true } })
        : Promise.reject(new Error('server offline'))
    })
    // Capture the live connection instance when the runtime starts it — createServerConnection
    // wires the onOnline flush onto this object, and firing that callback is the production
    // reconnect path (no direct flush call, no new turn, no user action).
    let connection: HostServerConnection | undefined
    const start = vi.spyOn(HostServerConnection.prototype, 'start').mockImplementation(function (this: HostServerConnection) { connection = this })
    const runtime = new HostPluginRuntime(config(), identities, logger())
    await runtime.start()
    expect(connection).toBeDefined()
    // First report (running, revision 1) succeeds — the Server is reachable and the pending item
    // is cleared immediately.
    runtime.reportLiveActivity({ runRef: 'run-1', revision: 1, state: 'running', occurredAt: 1700000000123 })
    await flush(); await flush()
    expect(delivered.map(r => r.state)).toEqual(['running'])
    // The Server goes offline. The terminal report (done, revision 2) fails and must stay pending;
    // the backend's in-memory turn capture is gone by then (the turn ended during the outage), so
    // the only copy of the terminal state is the pending report the runtime holds by runRef.
    online = false
    runtime.reportLiveActivity({ runRef: 'run-1', revision: 2, state: 'done', occurredAt: 1700000000456 })
    await flush(); await flush()
    expect(delivered.map(r => r.state)).toEqual(['running']) // nothing was delivered yet
    // The Server comes back and the production onOnline callback fires. The runtime replays its
    // held-back pending item — the terminal done, not a new turn's state.
    online = true
    connection!.onOnline?.()
    await flush(); await flush()
    expect(delivered.at(-1)).toEqual({ runRef: 'run-1', revision: 2, state: 'done', occurredAt: 1700000000456 })
    report.mockRestore()
    start.mockRestore()
    await runtime.close()
    rmSync(dir, { recursive: true, force: true })
  })
})
