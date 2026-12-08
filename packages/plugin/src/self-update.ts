import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { SafeLogger } from './logging.js'
import { PLUGIN_VERSION } from './version.js'

/**
 * In-process self-update for GitHub-link installs. The official `pluginManager/updateBundle`
 * refuses an unpinned `github:` spec (`updateRefusal` → "installed neither from a registry … nor
 * from a Git commit") and `listVersions` reports `not-updatable` for git bundles, so the bundled
 * install cannot be refreshed through the host's one-click updater. The plugin instead downloads
 * the matching Release tgz, verifies it against the same release's `SHA256SUMS.txt`, and hands the
 * verified artifact to `install()` so the host's package manager can sync the profile's dependency
 * record, lockfile, and `node_modules` in one pass — leaving the stale commit pin behind.
 *
 * Phases mirror what the UI must show: idle, downloading, verifying, installing, awaiting_restart,
 * active (the restarted bundle confirmed itself), failed. After `awaiting_restart` the controller
 * refuses further installs until `reset()`, so a user never double-applies a half-finished update.
 */
export type SelfUpdatePhase =
  | 'idle'
  | 'downloading'
  | 'verifying'
  | 'installing'
  | 'awaiting_restart'
  | 'active'
  | 'failed'

/**
 * The profile root that owns this install, the directory holding `package.json`, `pnpm-lock.yaml`, and `node_modules`. Derivable only from the GitHub-link layout,
 * where the running bundle sits at `<profile>/node_modules/xagent/packages/plugin/dist/index.js`.
 * Any other layout (npm pack, manual copy, dsh-TUI) returns `undefined` so the caller falls back
 * to the manual GitHub-Release path instead of guessing a root.
 */
export function profileRoot(bundleFile: string): string | undefined {
  if (!bundleFile.endsWith('/packages/plugin/dist/index.js')) return undefined
  const segments = bundleFile.split('/')
  if (segments[segments.length - 5] !== 'xagent' || segments[segments.length - 6] !== 'node_modules') return undefined
  return segments.slice(0, segments.length - 6).join('/')
}

/** Parse a host-generated `SHA256SUMS.txt`: `<64-hex>  <filename>`, comments and blanks ignored. */
export function parseSha256Sums(text: string): Record<string, string> {
  const sums: Record<string, string> = {}
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (trimmed === '' || trimmed.startsWith('#')) continue
    const match = /^([0-9a-f]{64})[ \t]+(.+)$/.exec(trimmed)
    if (match !== null) sums[match[2]] = match[1].toLowerCase()
  }
  return sums
}

/** Compare the sha256 of `bytes` to a lowercase-hex `expected`; a missing/blank digest fails. */
export function verifySha256(bytes: Uint8Array | Buffer, expected: string | undefined): boolean {
  if (expected === undefined || expected === '') return false
  return createHash('sha256').update(bytes).digest('hex') === expected.toLowerCase()
}

/** Dependencies the controller needs to drive one update; each is a seam the tests replace. */
export interface SelfUpdateDeps {
  /** The running bundle path (`import.meta.url`), used to locate the owning profile root. */
  bundleFile: string
  /** Fetch the release tgz and `SHA256SUMS.txt` to `dest`; `dest` is inside the work directory. */
  download: (url: string, dest: string) => Promise<void>
  /** Sync the profile's records (dependency, lockfile, node_modules) so the new version loads on restart. Throwing rolls back. */
  install: (verifiedTgz: string, version: string, profileRoot: string) => Promise<void>
  /** Restore the previous install when `install` threw; the controller then lands in failed. */
  rollback?: (profileRoot: string, previousVersion: string | undefined) => Promise<void>
  /** Resolve the profile root from the running bundle; defaults to the GitHub-link layout. */
  profileRootResolver?: (bundleFile: string) => string | undefined
  /** GitHub Releases download base; overridden by tests, never logged. */
  baseUrl?: string
  logger?: SafeLogger
}

/** Drive one update from a confirmed newer version to a verified, installed artifact. */
export class SelfUpdateController {
  phase: SelfUpdatePhase = 'idle'
  version: string | undefined
  /** The version installed before this update, retained for a rollback while awaiting a restart. */
  previousVersion: string | undefined

  private readonly deps: SelfUpdateDeps
  private readonly observers = new Set<(phase: SelfUpdatePhase) => void>()
  private flight?: Promise<void>

  constructor(deps: SelfUpdateDeps) { this.deps = deps }

  subscribe(observer: (phase: SelfUpdatePhase) => void): () => void {
    this.observers.add(observer)
    return () => { this.observers.delete(observer) }
  }

  private transition(phase: SelfUpdatePhase): void {
    this.phase = phase
    for (const observer of [...this.observers]) observer(phase)
  }

  /**
   * Apply a verified update. Refused while an install is in flight, already awaiting a restart, or
   * when `version` is the one already running — a half-finished state must not be re-driven.
   */
  async install(version: string): Promise<void> {
    if (this.flight !== undefined) throw new Error('UPDATE_IN_FLIGHT')
    if (this.phase === 'awaiting_restart' || this.phase === 'active') throw new Error('UPDATE_REQUIRES_RESET')
    if (version === PLUGIN_VERSION) throw new Error('VERSION_ALREADY_CURRENT')
    this.version = version
    this.flight = this.run(version).finally(() => { this.flight = undefined })
    return this.flight
  }

  /** Drop a finished or failed state so a newer version can be applied. */
  reset(): void {
    this.previousVersion = undefined
    this.transition('idle')
  }

  private async run(version: string): Promise<void> {
    const root = (this.deps.profileRootResolver ?? profileRoot)(this.deps.bundleFile)
    if (root === undefined) { this.transition('failed'); throw new Error('INSTALL_ROOT_UNRESOLVED') }
    const base = this.deps.baseUrl ?? 'https://github.com/XAgent-Xcoder/Xagent/releases/download'
    const tgzName = `xagent-${version}.tgz`
    const workDir = join(root, '.xagent-update')
    await mkdir(workDir, { recursive: true })
    const tgz = join(workDir, tgzName)
    const sums = join(workDir, 'SHA256SUMS.txt')
    try {
      this.transition('downloading')
      await this.deps.download(`${base}/xagent-${version}/${tgzName}`, tgz)
      await this.deps.download(`${base}/xagent-${version}/SHA256SUMS.txt`, sums)
      this.transition('verifying')
      const expected = parseSha256Sums(await readFile(sums, 'utf8'))[tgzName]
      if (!verifySha256(await readFile(tgz), expected)) throw new Error('SHA256_MISMATCH')
      this.previousVersion = this.previousVersion ?? PLUGIN_VERSION
      this.transition('installing')
      await this.deps.install(tgz, version, root)
      this.transition('awaiting_restart')
    } catch (error) {
      this.deps.logger?.debug('self-update install failed', { code: error instanceof Error ? error.message : 'UNKNOWN' })
      await this.deps.rollback?.(root, this.previousVersion)
      this.transition('failed')
      throw error
    }
  }
}

/** The pnpm command the host's plugin-manager resolves through PATH; override in tests. */
export const PNPY_COMMAND = 'pnpm'

const execFileAsync = promisify(execFile)

/**
 * Production deps: fetch the release tgz and `SHA256SUMS.txt`, then sync the profile's dependency
 * record, lockfile, and `node_modules` in one `pnpm add -w file:<tgz> --ignore-scripts` pass — the
 * same mechanism the host's own plugin-manager uses, so the stale commit pin in `pnpm-lock.yaml` is
 * replaced with the exact tgz digest. A failed `install` leaves the profile's `package.json` and
 * `pnpm-lock.yaml` still pointing at the previous spec, so rollback is a plain `pnpm install` that
 * re-materializes `node_modules` from the old record — no prior tgz to re-add.
 */
export function createProductionSelfUpdateDeps(
  options: {
    bundleFile: string
    fetchImplementation?: typeof fetch
    pnpmCommand?: string
    pnpmTimeoutMs?: number
  } = { bundleFile: '' },
): SelfUpdateDeps {
  const fetchImpl = options.fetchImplementation ?? fetch
  const pnpm = options.pnpmCommand ?? PNPY_COMMAND
  const timeout = options.pnpmTimeoutMs ?? 180_000
  const runPnpm = (args: string[], cwd: string) => execFileAsync(pnpm, args, {
    cwd, timeout, encoding: 'utf8',
    // The Desktop process is an Electron binary; run it as plain Node so pnpm resolves and its
    // git/tar child processes behave like a terminal install.
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
  })

  return {
    bundleFile: options.bundleFile,
    profileRootResolver: profileRoot,
    download: async (url, dest) => {
      const response = await fetchImpl(url)
      if (!response.ok) throw new Error('RELEASE_DOWNLOAD_FAILED')
      if (response.body === undefined) { await writeFile(dest, Buffer.from(await response.arrayBuffer())); return }
      // Fetch's ReadableStream of Uint8Array is not a Node Readable; pump it into a file.
      const { createWriteStream } = await import('node:fs')
      const { pipeline } = await import('node:stream/promises')
      const stream = response.body as unknown as NodeJS.ReadableStream
      await pipeline(stream, createWriteStream(dest))
    },
    install: async (tgz, _version, root) => {
      await runPnpm(['add', '-w', `file:${tgz}`, '--ignore-scripts'], root)
    },
    rollback: async (root) => {
      // A thrown install leaves package.json + lockfile at the prior spec; restore node_modules.
      await runPnpm(['install', '--ignore-scripts'], root)
    },
  }
}
