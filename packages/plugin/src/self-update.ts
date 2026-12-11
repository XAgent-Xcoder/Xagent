import { dirname, join } from 'node:path'
import { createHash } from 'node:crypto'
import { appendFile, mkdir, readFile, writeFile, unlink } from 'node:fs/promises'
import { existsSync } from 'node:fs'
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
 * active (the restarted bundle confirmed itself after the user restarted), failed. Only a
 * half-finished `awaiting_restart` blocks a new install; `failed` is retryable and `active` is the
 * confirmed new process, so both allow the next update to start.
 *
 * **Checksum trust boundary.** The tgz and `SHA256SUMS.txt` come from the same unidentity-pinned
 * GitHub release over one TLS channel. The digest guards transit corruption and a partial download —
 * it does NOT authenticate the release itself: a release compromised at the origin ships both
 * artifacts tampered consistently and verification passes. There is no GPG/cosign signature check.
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
 * The profile root that owns this install, the directory holding `package.json`,
 * `pnpm-lock.yaml`, and `node_modules`. Derivable only from the GitHub-link layout, where the
 * running bundle sits at `<profile>/node_modules/xagent/packages/plugin/dist/index.js`.
 * Any other layout (npm pack, manual copy, dsh-TUI, or a wrong package name) returns `undefined`
 * so the caller falls back to the manual GitHub-Release path instead of guessing a root.
 * The layout is the same on every platform; only the separator differs, so `\` is read as `/`.
 */
export function profileRoot(bundleFile: string): string | undefined {
  const file = bundleFile.replaceAll('\\', '/')
  if (!file.endsWith('/packages/plugin/dist/index.js')) return undefined
  const segments = file.split('/')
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
  profileRootResolver?: (bundleFile: string) => Promise<string | undefined> | string | undefined
  /** GitHub Releases download base; overridden by tests, never logged. */
  baseUrl?: string
  logger?: SafeLogger
}

/** The marker file a finished update writes so the restarted process can confirm the new version. */
const MARKER_NAME = 'just-updated.json'

/** Drive one update from a confirmed newer version to a verified, installed artifact. */
export class SelfUpdateController {
  phase: SelfUpdatePhase = 'idle'
  version: string | undefined
  /** Why the last attempt failed (`selfUpdateFailureCode`); cleared when another attempt starts. */
  failure: string | undefined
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

  private workDir(root: string): string { return join(root, '.xagent-update') }

  /**
   * Confirm this process is the just-updated version after a restart. The finished update wrote
   * `just-updated.json` recording the version it installed; on the next boot the fresh controller
   * reads it, and only when it names the version now running does it surface `active` (the UI's
   * 已生效 state). A marker naming a different version — a reverted or superseded update — is
   * dropped, and no confirmation is shown.
   *
   * @returns true when the process transitioned to `active`.
   */
  async resumeAfterRestart(): Promise<boolean> {
    const root = await (this.deps.profileRootResolver ?? profileRoot)(this.deps.bundleFile)
    if (root === undefined) return false
    const marker = join(this.workDir(root), MARKER_NAME)
    if (!existsSync(marker)) return false
    let version: unknown
    try { version = (JSON.parse(await readFile(marker, 'utf8')) as { version?: unknown }).version } catch { version = undefined }
    await unlink(marker).catch(() => undefined)
    if (version === PLUGIN_VERSION) { this.version = version; this.transition('active') }
    return version === PLUGIN_VERSION
  }

  /**
   * Apply a verified update. Refused only while an install is in flight or the profile is stuck in
   * `awaiting_restart` (a half-finished state that must not be re-driven). `failed` is retryable —
   * a checksum or install failure left the previous version intact, so the user may try again — and
   * `active` is the confirmed new process, which may apply a further update.
   */
  async install(version: string): Promise<void> {
    if (this.flight !== undefined) throw new Error('UPDATE_IN_FLIGHT')
    if (this.phase === 'awaiting_restart') throw new Error('UPDATE_REQUIRES_RESET')
    if (version === PLUGIN_VERSION) throw new Error('VERSION_ALREADY_CURRENT')
    this.version = version
    this.flight = this.run(version).finally(() => { this.flight = undefined })
    return this.flight
  }

  /** Drop a finished or failed state so a newer version can be applied. */
  reset(): void {
    this.previousVersion = undefined
    this.failure = undefined
    this.transition('idle')
  }

  private async run(version: string): Promise<void> {
    const root = await (this.deps.profileRootResolver ?? profileRoot)(this.deps.bundleFile)
    if (root === undefined) { this.failure = 'INSTALL_ROOT_UNRESOLVED'; this.transition('failed'); throw new Error('INSTALL_ROOT_UNRESOLVED') }
    const base = this.deps.baseUrl ?? 'https://github.com/XAgent-Xcoder/Xagent/releases/download'
    const tgzName = `xagent-${version}.tgz`
    this.failure = undefined
    // `.xagent-update` is a PERMANENT install artifact, not scratch: `pnpm add file:<tgz>` records
    // this directory in the committed `package.json`/`pnpm-lock.yaml`, so a later plain
    // `pnpm install` resolves the manifest through it. Nothing may prune it. The marker that lets
    // the restarted process confirm the new version also lives here.
    const workDir = this.workDir(root)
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
      // The install is applied but not yet loaded; record it so the restarted process confirms.
      await writeFile(join(workDir, MARKER_NAME), JSON.stringify({ version }))
      this.transition('awaiting_restart')
    } catch (error) {
      const code = selfUpdateFailureCode(error)
      this.failure = code
      this.deps.logger?.warn('self-update install failed', { code })
      // The rollback runs the same package manager that just failed, so it can throw too. The
      // phase must still leave `installing`: a retry is refused for as long as it stays there.
      try {
        await this.deps.rollback?.(root, this.previousVersion)
      } catch (rollbackError) {
        this.failure = `${code}+ROLLBACK_FAILED`
        this.deps.logger?.warn('self-update rollback failed', { code: selfUpdateFailureCode(rollbackError) })
      }
      this.transition('failed')
      throw error
    }
  }
}

/** A stable reason for a failed attempt; a package-manager error names how it failed. */
export function selfUpdateFailureCode(error: unknown): string {
  const failure = (error ?? {}) as { code?: unknown; killed?: unknown; message?: unknown }
  if (failure.killed === true || failure.code === 'ETIMEDOUT') return 'PNPM_TIMEOUT'
  if (typeof failure.code === 'string') return `PNPM_SPAWN_${failure.code}`
  if (typeof failure.code === 'number') return `PNPM_EXIT_${failure.code}`
  return typeof failure.message === 'string' && failure.message !== '' ? failure.message.slice(0, 120) : 'UNKNOWN'
}

/**
 * The package manager a packaged Desktop host supplies for its own profile, read from the host's
 * `profileContext`. Desktop installs plugins through this bundled runtime rather than a `pnpm` on
 * `PATH`, which a GUI process may not have; it is absent when the host was started from a terminal.
 */
export interface HostPnpmInvocation {
  readonly command: string
  readonly args?: readonly string[]
  readonly env?: Readonly<Record<string, string>>
}

/** The pnpm command the host's plugin-manager resolves through PATH; override in tests. */
export const PNPY_COMMAND = 'pnpm'

/**
 * How the package manager is started. On Windows a `pnpm` found through PATH is a `.cmd` shim,
 * which a direct spawn cannot start, so it is handed to the command interpreter; each argument is
 * quoted for it and the caller passes the result verbatim (`windowsVerbatimArguments`), so cmd.exe
 * receives the same line Node itself builds for `shell: true`. The invocation a packaged host
 * supplies is an executable with script arguments and is started directly on every platform.
 */
export function packageManagerSpawn(
  command: string,
  args: readonly string[],
  options: { platform: NodeJS.Platform; hostSupplied: boolean },
): { command: string; args: string[] } {
  if (options.platform !== 'win32' || options.hostSupplied) return { command, args: [...args] }
  const quote = (argument: string): string => /[\s&()%^!|<>"']/.test(argument) ? `"${argument.replaceAll('"', '\\"')}"` : argument
  return {
    command: process.env.ComSpec ?? 'cmd.exe',
    args: ['/d', '/s', '/c', `"${[command, ...args].map(quote).join(' ')}"`],
  }
}

const execFileAsync = promisify(execFile)
const SENSITIVE_ENV_PATTERN = /KEY|PASSWORD|SECRET|TOKEN/i
const LOG_TAIL_BYTES = 4000

/**
 * Production deps: fetch the release tgz and `SHA256SUMS.txt`, then sync the profile's dependency
 * record, lockfile, and `node_modules` in one `pnpm add -w file:<tgz> --ignore-scripts` pass — the
 * same mechanism the host's own plugin-manager uses, so the stale commit pin in `pnpm-lock.yaml`
 * is replaced with the exact tgz digest.
 *
 * **Rollback.** `pnpm add` rewrites `package.json` (to point at the local tgz) and `pnpm-lock.yaml`
 * BEFORE materializing `node_modules`. A failure after that rewrite — a disk-full, an integrity
 * mismatch, an interrupted link — leaves both records already pointing at the new tgz, so a bare
 * `pnpm install` would rebuild that same broken artifact, not the previous version. `install`
 * therefore snapshots both records first; `rollback` restores them and only then re-runs
 * `pnpm install`, so the profile returns to the last working spec. The SHA256-mismatch path never
 * reaches `install`, so the snapshot is untouched there. A package manager that could not be
 * started changed nothing in `node_modules`, so the rollback stops after restoring the records.
 *
 * Each package-manager run is appended to `<profile>/.xagent-update/self-update.log` with the last
 * part of its output: a failure is otherwise visible only as a phase.
 */
export function createProductionSelfUpdateDeps(
  options: {
    bundleFile: string
    fetchImplementation?: typeof fetch
    pnpmCommand?: string
    pnpmTimeoutMs?: number
    /** The host's bundled package manager; used instead of the `PATH` `pnpm` when present. */
    packageManager?: HostPnpmInvocation
  } = { bundleFile: '' },
): SelfUpdateDeps {
  const fetchImpl = options.fetchImplementation ?? fetch
  const pnpm = options.pnpmCommand ?? PNPY_COMMAND
  const timeout = options.pnpmTimeoutMs ?? 180_000
  let notStarted = false
  let logWrites: Promise<void> = Promise.resolve()
  const log = (root: string, line: string): void => {
    const path = join(root, '.xagent-update', 'self-update.log')
    logWrites = logWrites.then(async () => {
      try {
        await mkdir(dirname(path), { recursive: true, mode: 0o700 })
        await appendFile(path, line, { mode: 0o600 })
      } catch { /* a log that cannot be written must not fail the update */ }
    })
  }
  const runPnpm = async (args: string[], cwd: string): Promise<void> => {
    const host = options.packageManager
    const command = host?.command ?? pnpm
    const argv = [...host?.args ?? [], ...args]
    const started = new Date().toISOString()
    log(cwd, `\n[${started}] $ ${[command, ...argv].join(' ')}\n`)
    try {
      const spawn = packageManagerSpawn(command, argv, { platform: process.platform, hostSupplied: host !== undefined })
      await execFileAsync(spawn.command, spawn.args, {
        cwd, timeout, encoding: 'utf8',
        // The interpreter line is quoted by `packageManagerSpawn`; the arguments must reach
        // cmd.exe exactly as written, or the quotes it depends on are escaped away.
        windowsVerbatimArguments: process.platform === 'win32' && host === undefined,
        ...(host === undefined
          // The Desktop process is an Electron binary; run it as plain Node so pnpm resolves and its
          // git/tar child processes behave like a terminal install.
          ? { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } }
          // The same scrubbing the host applies to its own package operations: launch-only and
          // secret variables stay out, the bundled runtime's environment comes last.
          : { env: { ...hostEnv(), ...host.env } }),
      })
      log(cwd, `[${new Date().toISOString()}] done\n`)
    } catch (error) {
      const failure = (error ?? {}) as { code?: unknown; stdout?: unknown; stderr?: unknown }
      // A package manager that never started carries a string errno; one that exited carries a status.
      notStarted = typeof failure.code === 'string' && failure.code !== 'ETIMEDOUT'
      const output = `${String(failure.stdout ?? '')}\n${String(failure.stderr ?? '')}`.trim()
      log(cwd, `[${new Date().toISOString()}] failed (${selfUpdateFailureCode(error)})\n${output.slice(-LOG_TAIL_BYTES)}\n`)
      throw error
    } finally { await logWrites }
  }
  // Snapshot captured by `install`, restored by `rollback`; undefined until the first install runs.
  let snapshot: { packageJson: Buffer; lockfile: Buffer | undefined } | undefined

  return {
    bundleFile: options.bundleFile,
    profileRootResolver: profileRoot,
    download: async (url, dest) => {
      const response = await fetchImpl(url)
      if (!response.ok) throw new Error('RELEASE_DOWNLOAD_FAILED')
      if (response.body === undefined) { await writeFile(dest, Buffer.from(await response.arrayBuffer())); return }
      const { createWriteStream } = await import('node:fs')
      const { pipeline } = await import('node:stream/promises')
      await pipeline(response.body as unknown as NodeJS.ReadableStream, createWriteStream(dest))
    },
    install: async (tgz, _version, root) => {
      const packageJson = join(root, 'package.json')
      const lockfile = join(root, 'pnpm-lock.yaml')
      snapshot = {
        packageJson: await readFile(packageJson),
        lockfile: existsSync(lockfile) ? await readFile(lockfile) : undefined,
      }
      await runPnpm(['add', '-w', `file:${tgz}`, '--ignore-scripts'], root)
    },
    rollback: async (root) => {
      if (snapshot === undefined) return
      const { packageJson, lockfile } = snapshot
      await writeFile(join(root, 'package.json'), packageJson)
      if (lockfile !== undefined) await writeFile(join(root, 'pnpm-lock.yaml'), lockfile)
      // Records restored; re-materialize node_modules from the previous spec. A package manager
      // that could not be started never touched node_modules, and running it again can only fail
      // the same way.
      if (notStarted) { notStarted = false; return }
      await runPnpm(['install', '--ignore-scripts'], root)
    },
  }
}

/** The host's environment for package operations: launch-only and secret variables left out. */
function hostEnv(): Record<string, string> {
  const env: Record<string, string> = {}
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && !SENSITIVE_ENV_PATTERN.test(key) && !key.toUpperCase().startsWith('DSH_')) env[key] = value
  }
  return env
}
