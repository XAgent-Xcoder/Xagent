import { describe, expect, it, vi } from 'vitest'
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  parseSha256Sums,
  profileRoot,
  verifySha256,
  SelfUpdateController,
  type SelfUpdatePhase,
  type SelfUpdateDeps,
} from '../src/self-update.js'
import type { SafeLogger } from '../src/logging.js'

const BUNDLE = '/Users/joseph/.dsh/profiles/desktop/node_modules/xagent/packages/plugin/dist/index.js'
const quiet = () => ({ debug() {}, info() {}, warn() {}, error() {} }) as unknown as SafeLogger
const sha = (payload: string | Buffer) => createHash('sha256').update(payload).digest('hex')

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
    // A download mock that writes the tgz payload for *.tgz and a matching SHA256SUMS.txt
    // (the controller parses the sums file and verifies the tgz against it).
    const download = (payload = 'payload') => async (url: string, dest: string) => {
      if (url.endsWith('SHA256SUMS.txt')) writeFileSync(dest, `${sha(payload)}  xagent-0.7.1-xagent.11.tgz\n`)
      else writeFileSync(dest, Buffer.from(payload))
    }
    function make(overrides: Partial<Omit<SelfUpdateDeps, 'bundleFile' | 'logger' | 'profileRootResolver'>> = {}): { c: SelfUpdateController; observer: SelfUpdatePhase[] } {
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
      return { c, observer }
    }

    it('advances idle → downloading → verifying → installing → awaiting_restart on success', async () => {
      const { c, observer } = make()
      await c.install('0.7.1-xagent.11')
      expect(observer).toEqual(['downloading', 'verifying', 'installing', 'awaiting_restart'])
      expect(c.phase).toBe('awaiting_restart')
    })

    it('rolls back the installed dir and lands in failed when install throws', async () => {
      const rollback = vi.fn(async () => undefined)
      const { c, observer } = make({
        install: async () => { throw new Error('pnpm failed') },
        rollback,
      })
      await c.install('0.7.1-xagent.11').catch(() => undefined)
      expect(c.phase).toBe('failed')
      expect(rollback).toHaveBeenCalledTimes(1)
      expect(observer.at(-1)).toBe('failed')
    })

    it('fails verification when the downloaded bytes do not match the release sums', async () => {
      const install = vi.fn(async () => undefined)
      const { c, observer } = make({
        // The tgz arrives corrupted, but the release sums still declare the original payload's
        // digest — verification must fail before install runs.
        download: async (url, dest) => {
          if (url.endsWith('SHA256SUMS.txt')) writeFileSync(dest, `${sha('payload')}  xagent-0.7.1-xagent.11.tgz\n`)
          else writeFileSync(dest, Buffer.from('corrupted'))
        },
        install,
      })
      await c.install('0.7.1-xagent.11').catch(() => undefined)
      expect(c.phase).toBe('failed')
      expect(install).not.toHaveBeenCalled()
      expect(observer).toEqual(['downloading', 'verifying', 'failed'])
    })

    it('rejects a second install while one is in flight', async () => {
      let release: () => void = () => undefined
      const { c, observer } = make({
        // Only the tgz download hangs, so release() lets the whole sequence (sums write, verify,
        // install) proceed and `first` resolves.
        download: async (url, dest) => {
          if (url.endsWith('.tgz')) { await new Promise<void>(r => { release = r }); writeFileSync(dest, Buffer.from('payload')) }
          else writeFileSync(dest, `${sha('payload')}  xagent-0.7.1-xagent.11.tgz\n`)
        },
      })
      const first = c.install('0.7.1-xagent.11')
      // Wait until the download is actually hung (phase reached 'downloading'), so `release`
      // is the real resolver and not the initial no-op.
      while (observer.at(-1) !== 'downloading') await new Promise<void>(r => setTimeout(r, 5))
      const second = await c.install('0.7.1-xagent.11').then(() => 'ran', () => 'rejected')
      expect(second).toBe('rejected')
      release()
      await first
      expect(observer.at(-1)).toBe('awaiting_restart')
    })

    it('refuses to install again after awaiting_restart without a reset', async () => {
      const { c } = make()
      await c.install('0.7.1-xagent.11')
      expect(c.phase).toBe('awaiting_restart')
      const again = await c.install('0.7.1-xagent.12').then(() => 'ran', () => 'rejected')
      expect(again).toBe('rejected')
      c.reset()
      expect(c.phase).toBe('idle')
    })
  })
})
