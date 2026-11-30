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
