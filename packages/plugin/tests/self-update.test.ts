import { describe, expect, it, vi } from 'vitest'
import { createHash } from 'node:crypto'
import { writeFileSync, existsSync } from 'node:fs'
import { mkdtemp, mkdir, readFile, writeFile, chmod } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import {
  packageManagerSpawn,
  parseSha256Sums,
  profileRoot,
  verifySha256,
  SelfUpdateController,
  createProductionSelfUpdateDeps,
  type SelfUpdatePhase,
  type SelfUpdateDeps,
} from '../src/self-update.js'
import type { SafeLogger } from '../src/logging.js'
import { PLUGIN_VERSION } from '../src/version.js'

const BUNDLE = '/Users/joseph/.dsh/profiles/desktop/node_modules/xagent/packages/plugin/dist/index.js'
const quiet = () => ({ debug() {}, info() {}, warn() {}, error() {} }) as unknown as SafeLogger
const sha = (payload: string | Buffer) => createHash('sha256').update(payload).digest('hex')
const NEW = PLUGIN_VERSION.replace(/(\d+)$/, m => String(Number(m) + 1))

describe('self-update core', () => {
  it('derives the profile root from the GitHub-link bundle location', () => {
    expect(profileRoot(BUNDLE)).toBe('/Users/joseph/.dsh/profiles/desktop')
  })

  it('refuses non-GitHub-link layouts so the manual path stays available', () => {
    expect(profileRoot('/opt/harness/plugins/xagent/dist/index.js')).toBeUndefined()
    expect(profileRoot(BUNDLE.replace('.js', '.map'))).toBeUndefined()
    expect(profileRoot('not-a-path')).toBeUndefined()
    expect(profileRoot('/Users/joseph/.dsh/profiles/desktop/node_modules/other/packages/plugin/dist/index.js')).toBeUndefined()
  })

  it('derives the same profile root from a Windows bundle location', () => {
    expect(profileRoot('C:\\Users\\j\\.dsh\\profiles\\desktop\\node_modules\\xagent\\packages\\plugin\\dist\\index.js'))
      .toBe('C:/Users/j/.dsh/profiles/desktop')
    expect(profileRoot('C:\\Users\\j\\.dsh\\profiles\\desktop\\node_modules\\other\\packages\\plugin\\dist\\index.js')).toBeUndefined()
  })

  it('starts a PATH pnpm through the command interpreter only on Windows, never a host-supplied one', () => {
    const args = ['add', '-w', 'file:C:\\Users\\j y\\xagent-1.tgz', '--ignore-scripts']
    const direct = { command: 'pnpm', args }
    expect(packageManagerSpawn('pnpm', args, { platform: 'darwin', hostSupplied: false })).toEqual(direct)
    expect(packageManagerSpawn('node', ['pnpm.cjs', ...args], { platform: 'win32', hostSupplied: true }))
      .toEqual({ command: 'node', args: ['pnpm.cjs', ...args] })
    const wrapped = packageManagerSpawn('pnpm', args, { platform: 'win32', hostSupplied: false })
    expect(wrapped.command).toBe('cmd.exe')
    expect(wrapped.args.slice(0, 3)).toEqual(['/d', '/s', '/c'])
    expect(wrapped.args[3]).toBe('"pnpm add -w "file:C:\\Users\\j y\\xagent-1.tgz" --ignore-scripts"')
  })

  it('parses the sha256sum line format (two-space separator) and ignores comments', () => {
    const text = `# generated\n${'a'.repeat(64)}  xagent-0.7.1-xagent.11.tgz\n${'b'.repeat(64)}  other.tgz\n`
    const sums = parseSha256Sums(text)
    expect(sums['xagent-0.7.1-xagent.11.tgz']).toBe('a'.repeat(64))
    expect(sums['other.tgz']).toBe('b'.repeat(64))
  })

  it('verifies the sha256 of the downloaded bytes and rejects a mismatch', () => {
    const bytes = Buffer.from('xagent tarball payload')
    expect(verifySha256(bytes, sha(bytes))).toBe(true)
    expect(verifySha256(bytes, '0'.repeat(64))).toBe(false)
    expect(verifySha256(bytes, undefined)).toBe(false)
  })

  describe('SelfUpdateController phase machine', () => {
    const download = (payload = 'payload') => async (url: string, dest: string) => {
      if (url.endsWith('SHA256SUMS.txt')) writeFileSync(dest, `${sha(payload)}  xagent-${NEW}.tgz\n`)
      else writeFileSync(dest, Buffer.from(payload))
    }
    function make(overrides: Partial<Omit<SelfUpdateDeps, 'bundleFile' | 'logger' | 'profileRootResolver'>> = {}): { c: SelfUpdateController; observer: SelfUpdatePhase[]; root: string } {
      const observer: SelfUpdatePhase[] = []
      // A temp tree with the GitHub-link layout; the resolver maps the bundle back to its profile
      // root, so the controller's work directory lands in the temp tree, not a real install.
      const root = join(tmpdir(), `xagent-update-${process.pid}-${Math.random().toString(36).slice(2)}`)
      const bundle = join(root, 'node_modules/xagent/packages/plugin/dist/index.js')
      const c = new SelfUpdateController({
        bundleFile: bundle,
        profileRootResolver: () => root,
        download: download(),
        install: async () => undefined,
        logger: quiet(),
        ...overrides,
      })
      c.subscribe(p => observer.push(p))
      return { c, observer, root }
    }
    const markerPath = (root: string) => join(root, '.xagent-update', 'just-updated.json')

    it('advances idle → downloading → verifying → installing → awaiting_restart and writes its confirmation marker', async () => {
      const { c, observer, root } = make()
      await c.install(NEW)
      expect(observer).toEqual(['downloading', 'verifying', 'installing', 'awaiting_restart'])
      expect(c.phase).toBe('awaiting_restart')
      // A finished update leaves a marker naming the installed version so the restarted process
      // can confirm itself as the new build.
      expect(JSON.parse(await readFile(markerPath(root), 'utf8'))).toEqual({ version: NEW })
    })

    it('confirms the new version after a restart (active) when the marker names the running build', async () => {
      const { root } = make()
      await mkdir(dirname(markerPath(root)), { recursive: true })
      // Write a marker naming the CURRENT running version, as a prior process finishing the
      // install of this same build would have.
      await writeFile(markerPath(root), JSON.stringify({ version: PLUGIN_VERSION }))
      const fresh = new SelfUpdateController({
        bundleFile: join(root, 'node_modules/xagent/packages/plugin/dist/index.js'),
        profileRootResolver: () => root,
        download: download(),
        install: async () => undefined,
        logger: quiet(),
      })
      const confirmed = await fresh.resumeAfterRestart()
      expect(confirmed).toBe(true)
      expect(fresh.phase).toBe('active')
      expect(existsSync(markerPath(root))).toBe(false) // consumed on confirmation
    })

    it('drops a marker that names a different version without confirming', async () => {
      const { root } = make()
      await mkdir(dirname(markerPath(root)), { recursive: true })
      await writeFile(markerPath(root), JSON.stringify({ version: NEW }))
      const fresh = new SelfUpdateController({
        bundleFile: join(root, 'node_modules/xagent/packages/plugin/dist/index.js'),
        profileRootResolver: () => root,
        download: download(),
        install: async () => undefined,
        logger: quiet(),
      })
      const confirmed = await fresh.resumeAfterRestart()
      expect(confirmed).toBe(false) // running PLUGIN_VERSION != NEW
      expect(fresh.phase).toBe('idle')
      expect(existsSync(markerPath(root))).toBe(false) // dropped, not re-surfaced
    })

    it('rolls back and lands in failed when install throws', async () => {
      const rollback = vi.fn(async () => undefined)
      const { c, observer } = make({
        install: async () => { throw new Error('pnpm failed') },
        rollback,
      })
      await c.install(NEW).catch(() => undefined)
      expect(c.phase).toBe('failed')
      expect(rollback).toHaveBeenCalledTimes(1)
      expect(observer.at(-1)).toBe('failed')
    })

    it('lands in failed even when the rollback itself throws, so the phase never stays installing', async () => {
      let attempts = 0
      const { c, observer } = make({
        install: async () => { attempts++; if (attempts === 1) throw new Error('spawn pnpm ENOENT') },
        rollback: async () => { if (attempts === 1) throw new Error('spawn pnpm ENOENT') },
      })
      await c.install(NEW).catch(() => undefined)
      expect(c.phase).toBe('failed')
      expect(c.failure).toBe('spawn pnpm ENOENT+ROLLBACK_FAILED')
      expect(observer.at(-1)).toBe('failed')
      // The failed state is retryable, and a retry that succeeds clears the reason.
      await c.install(NEW)
      expect(c.phase).toBe('awaiting_restart')
      expect(c.failure).toBeUndefined()
    })

    it('failed is retryable without a reset (the previous version is still intact)', async () => {
      let attempts = 0
      const install = vi.fn(async () => { attempts++; if (attempts === 1) throw new Error('pnpm failed') })
      const { c } = make({ install })
      await c.install(NEW).catch(() => undefined)
      expect(c.phase).toBe('failed')
      // A retry is allowed (not blocked by the failed phase); it now succeeds and reaches awaiting_restart.
      const retry = await c.install(NEW).then(() => 'ran', () => 'rejected')
      expect(retry).toBe('ran')
      expect(install).toHaveBeenCalledTimes(2)
      expect(c.phase).toBe('awaiting_restart')
    })

    it('fails verification when the downloaded bytes do not match the release sums', async () => {
      const install = vi.fn(async () => undefined)
      const { c, observer, root } = make({
        download: async (url, dest) => {
          if (url.endsWith('SHA256SUMS.txt')) writeFileSync(dest, `${sha('payload')}  xagent-${NEW}.tgz\n`)
          else writeFileSync(dest, Buffer.from('corrupted'))
        },
        install,
      })
      await c.install(NEW).catch(() => undefined)
      expect(c.phase).toBe('failed')
      expect(install).not.toHaveBeenCalled()
      expect(observer).toEqual(['downloading', 'verifying', 'failed'])
      // No marker: a checksum failure never reaches install, so the prior version is untouched.
      expect(existsSync(markerPath(root))).toBe(false)
    })

    it('rejects a second install while one is in flight', async () => {
      let release: () => void = () => undefined
      const { c, observer } = make({
        download: async (url, dest) => {
          if (url.endsWith('.tgz')) { await new Promise<void>(r => { release = r }); writeFileSync(dest, Buffer.from('payload')) }
          else writeFileSync(dest, `${sha('payload')}  xagent-${NEW}.tgz\n`)
        },
      })
      const first = c.install(NEW)
      while (observer.at(-1) !== 'downloading') await new Promise<void>(r => setTimeout(r, 5))
      const second = await c.install(NEW).then(() => 'ran', () => 'rejected')
      expect(second).toBe('rejected')
      release()
      await first
      expect(observer.at(-1)).toBe('awaiting_restart')
    })

    it('refuses to install again after awaiting_restart without a reset', async () => {
      const { c } = make()
      await c.install(NEW)
      expect(c.phase).toBe('awaiting_restart')
      const again = await c.install('0.7.1-xagent.13').then(() => 'ran', () => 'rejected')
      expect(again).toBe('rejected')
      c.reset()
      expect(c.phase).toBe('idle')
    })
  })

  describe('production rollback through the real deps factory', () => {
    // The only non-injectable part of the production deps is the pnpm subprocess itself. A tiny
    // fake pnpm CLI (an executable shell script) lets the real factory run its snapshot + install
    // + restore wiring end to end: `add` rewrites package.json to the local tgz (as pnpm does
    // before linking) then fails mid-link; `install` records which manifest it rebuilt from so the
    // test can assert the rollback restored the original github spec.
    async function fakePnpm(root: string): Promise<string> {
      const script = join(root, 'fake-pnpm.sh')
      await writeFile(script, [
        '#!/bin/sh',
        'cmd="$1"',
        'if [ "$cmd" = "add" ]; then',
        `  printf '{"name":"dsh-profile-desktop","dependencies":{"xagent":"file:./.xagent-update/xagent-${NEW}.tgz"}}' > package.json`,
        "  printf 'lockfileVersion: 9.0\\n  xagent: file:…\\n' > pnpm-lock.yaml",
        '  exit 1',
        'fi',
        'if [ "$cmd" = "install" ]; then',
        '  cp package.json restored-from.json',
        '  exit 0',
        'fi',
        'exit 0',
      ].join('\n'))
      await chmod(script, 0o755)
      return script
    }

    it('restores package.json and pnpm-lock.yaml from the pre-install snapshot when pnpm add fails', async () => {
      const root = join(tmpdir(), `xagent-rb-${process.pid}-${Math.random().toString(36).slice(2)}`)
      await mkdir(root, { recursive: true })
      const originalManifest = { name: 'dsh-profile-desktop', dependencies: { xagent: 'github:XAgent-Xcoder/Xagent' } }
      await writeFile(join(root, 'package.json'), JSON.stringify(originalManifest))
      await writeFile(join(root, 'pnpm-lock.yaml'), 'lockfileVersion: 9.0\n  xagent@https://codeload.github.com/XAgent-Xcoder/Xagent/tar.gz/92ff2ca:\n')
      const fake = await fakePnpm(root)
      // A fake fetch serves the tgz bytes and a matching SHA256SUMS.txt so the download+verify
      // phases succeed and the failure lands exactly where the test wants it: mid-`pnpm add`.
      const fakeFetch = (async (url: unknown) => {
        const u = String(url)
        if (u.endsWith('SHA256SUMS.txt')) return new Response(`${sha('payload')}  xagent-${NEW}.tgz\n`)
        return new Response('payload')
      }) as unknown as typeof fetch
      const deps = createProductionSelfUpdateDeps({
        bundleFile: join(root, 'node_modules/xagent/packages/plugin/dist/index.js'),
        pnpmCommand: fake,
        fetchImplementation: fakeFetch,
      })
      const c = new SelfUpdateController({ ...deps, profileRootResolver: () => root, logger: quiet() })
      await c.install(NEW).catch(() => undefined)
      expect(c.phase).toBe('failed')
      // pnpm add rewrote package.json to the local tgz before failing; rollback must have restored
      // the original github spec, and the subsequent `pnpm install` rebuilt from that spec.
      const restored = JSON.parse(await readFile(join(root, 'restored-from.json'), 'utf8'))
      expect(restored.dependencies.xagent).toBe('github:XAgent-Xcoder/Xagent')
      const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
      expect(manifest.dependencies.xagent).toBe('github:XAgent-Xcoder/Xagent')
      const lockfile = await readFile(join(root, 'pnpm-lock.yaml'), 'utf8')
      expect(lockfile).toContain('tar.gz/92ff2ca')
    })

    it('leaves the profile intact when verification fails before install runs', async () => {
      const root = join(tmpdir(), `xagent-rb-${process.pid}-${Math.random().toString(36).slice(2)}`)
      await mkdir(root, { recursive: true })
      await writeFile(join(root, 'package.json'), JSON.stringify({ dependencies: { xagent: 'github:XAgent-Xcoder/Xagent' } }))
      const fake = await fakePnpm(root)
      const deps = createProductionSelfUpdateDeps({
        bundleFile: join(root, 'node_modules/xagent/packages/plugin/dist/index.js'),
        pnpmCommand: fake,
      })
      // Corrupt the tgz so the checksum fails before install snapshots anything.
      const c = new SelfUpdateController({
        ...deps,
        profileRootResolver: () => root,
        download: async (url, dest) => {
          if (url.endsWith('SHA256SUMS.txt')) writeFileSync(dest, `${sha('payload')}  xagent-${NEW}.tgz\n`)
          else writeFileSync(dest, Buffer.from('corrupted'))
        },
        logger: quiet(),
      })
      await c.install(NEW).catch(() => undefined)
      expect(c.phase).toBe('failed')
      expect(existsSync(join(root, 'restored-from.json'))).toBe(false) // no pnpm install ran
      const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
      expect(manifest.dependencies.xagent).toBe('github:XAgent-Xcoder/Xagent')
    })

    const fakeFetch = (async (url: unknown) => {
      const u = String(url)
      if (u.endsWith('SHA256SUMS.txt')) return new Response(`${sha('payload')}  xagent-${NEW}.tgz\n`)
      return new Response('payload')
    }) as unknown as typeof fetch
    const profileTree = async (): Promise<string> => {
      const root = join(tmpdir(), `xagent-rb-${process.pid}-${Math.random().toString(36).slice(2)}`)
      await mkdir(root, { recursive: true })
      await writeFile(join(root, 'package.json'), JSON.stringify({ name: 'dsh-profile-desktop', dependencies: { xagent: 'github:XAgent-Xcoder/Xagent' } }))
      return root
    }

    it('reports a package manager that cannot be started, without running it again for the rollback', async () => {
      const root = await profileTree()
      const deps = createProductionSelfUpdateDeps({
        bundleFile: join(root, 'node_modules/xagent/packages/plugin/dist/index.js'),
        pnpmCommand: join(root, 'no-such-pnpm'),
        fetchImplementation: fakeFetch,
        pnpmTimeoutMs: 5000,
      })
      const c = new SelfUpdateController({ ...deps, profileRootResolver: () => root, logger: quiet() })
      await c.install(NEW).catch(() => undefined)
      expect(c.phase).toBe('failed')
      expect(c.failure).toBe('PNPM_SPAWN_ENOENT')
      const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
      expect(manifest.dependencies.xagent).toBe('github:XAgent-Xcoder/Xagent')
      // The failed command and its reason are on disk, where a failed phase can be read back.
      const log = await readFile(join(root, '.xagent-update', 'self-update.log'), 'utf8')
      expect(log).toContain('no-such-pnpm add -w')
      expect(log).toContain('failed (PNPM_SPAWN_ENOENT)')
    })

    it('runs the package manager the host supplies, with its leading arguments and environment', async () => {
      const root = await profileTree()
      const script = join(root, 'fake-pnpm.sh')
      await writeFile(script, [
        '#!/bin/sh',
        'printf \'%s\\n\' "$@" > pnpm-args.txt',
        'printf \'%s\\n\' "$XAGENT_HOST_PM" "$DSH_SELFUPDATE_PROBE" "$HOME" > pnpm-env.txt',
        'exit 0',
      ].join('\n'))
      await chmod(script, 0o755)
      process.env.DSH_SELFUPDATE_PROBE = 'launch-only'
      try {
        const deps = createProductionSelfUpdateDeps({
          bundleFile: join(root, 'node_modules/xagent/packages/plugin/dist/index.js'),
          packageManager: { command: script, args: ['--from-host'], env: { XAGENT_HOST_PM: 'bundled' } },
          fetchImplementation: fakeFetch,
        })
        const c = new SelfUpdateController({ ...deps, profileRootResolver: () => root, logger: quiet() })
        await c.install(NEW)
        expect(c.phase).toBe('awaiting_restart')
      } finally { delete process.env.DSH_SELFUPDATE_PROBE }
      const args = (await readFile(join(root, 'pnpm-args.txt'), 'utf8')).split('\n')
      expect(args.slice(0, 3)).toEqual(['--from-host', 'add', '-w'])
      expect(args.slice(3)).toEqual([`file:${join(root, '.xagent-update', `xagent-${NEW}.tgz`)}`, '--ignore-scripts', ''])
      const env = (await readFile(join(root, 'pnpm-env.txt'), 'utf8')).split('\n')
      expect(env[0]).toBe('bundled')
      expect(env[1]).toBe('') // launch-only DSH variables stay out
      expect(env[2]).toBe(process.env.HOME)
      expect(await readFile(join(root, '.xagent-update', 'self-update.log'), 'utf8')).toContain('done')
    })
  })
})
