import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { createRemoteServer } from '../src/server.js'

const cleanups: Array<() => Promise<void>> = []
afterEach(async () => { for (const cleanup of cleanups.splice(0)) await cleanup() })

async function startServer(extra: Partial<Parameters<typeof createRemoteServer>[0]> = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'android-download-'))
  const app = createRemoteServer({
    account: 'owner@example.com',
    password: 'test-password-1234',
    dataFile: join(dir, 'state.json'),
    publicUrl: 'http://127.0.0.1',
    logLevel: 'silent',
    ...extra,
  })
  await new Promise<void>(resolve => app.server.listen(0, '127.0.0.1', resolve))
  const port = (app.server.address() as AddressInfo).port
  const baseUrl = `http://127.0.0.1:${port}`
  cleanups.push(async () => {
    await app.close()
    rmSync(dir, { recursive: true, force: true })
  })
  return { dir, baseUrl }
}

describe('android release download endpoints', () => {
  it('returns 404 when no APK or download URL is configured', async () => {
    const { baseUrl } = await startServer()
    const meta = await fetch(`${baseUrl}/android/latest.json`)
    expect(meta.status).toBe(404)
    const apk = await fetch(`${baseUrl}/android/latest.apk`, { redirect: 'manual' })
    expect(apk.status).toBe(404)
  })

  it('exposes metadata and 302 redirects when androidDownloadUrl is configured', async () => {
    const ossUrl = 'https://cdn.example.com/releases/xagent-1.2.0.apk'
    const { baseUrl } = await startServer({ androidDownloadUrl: ossUrl })
    const meta = await fetch(`${baseUrl}/android/latest.json`)
    expect(meta.status).toBe(200)
    expect(await meta.json()).toEqual({ downloadUrl: ossUrl })

    const apk = await fetch(`${baseUrl}/android/latest.apk`, {
      redirect: 'manual',
      headers: { 'sec-fetch-site': 'cross-site' },
    })
    expect(apk.status).toBe(302)
    expect(apk.headers.get('location')).toBe(ossUrl)
  })

  it('reads androidLatestFile metadata and handles invalid JSON with 500', async () => {
    const { dir, baseUrl } = await startServer()
    const latestFile = join(dir, 'android-latest.json')
    writeFileSync(latestFile, JSON.stringify({
      version: '1.2.0',
      build: 120,
      notes: 'Bug fixes',
      downloadUrl: 'https://oss.example.com/xagent-1.2.0.apk',
    }))

    const meta = await fetch(`${baseUrl}/android/latest.json`)
    expect(meta.status).toBe(200)
    expect(await meta.json()).toEqual({
      version: '1.2.0',
      build: 120,
      notes: 'Bug fixes',
      downloadUrl: 'https://oss.example.com/xagent-1.2.0.apk',
    })

    const apk = await fetch(`${baseUrl}/android/latest.apk`, { redirect: 'manual' })
    expect(apk.status).toBe(302)
    expect(apk.headers.get('location')).toBe('https://oss.example.com/xagent-1.2.0.apk')

    writeFileSync(latestFile, '{invalid json')
    const invalidMeta = await fetch(`${baseUrl}/android/latest.json`)
    expect(invalidMeta.status).toBe(500)
  })

  it('streams local APK file when xagent-android.apk exists', async () => {
    const { dir, baseUrl } = await startServer()
    const apkBytes = Buffer.from('PK\x03\x04fake-apk-payload')
    writeFileSync(join(dir, 'xagent-android.apk'), apkBytes)

    const meta = await fetch(`${baseUrl}/android/latest.json`)
    expect(meta.status).toBe(200)
    expect(await meta.json()).toEqual({ downloadUrl: '/android/latest.apk' })

    const apk = await fetch(`${baseUrl}/android/latest.apk`, {
      headers: { 'sec-fetch-site': 'cross-site' },
    })
    expect(apk.status).toBe(200)
    expect(apk.headers.get('content-type')).toBe('application/vnd.android.package-archive')
    expect(apk.headers.get('content-disposition')).toBe('attachment; filename="xagent.apk"')
    expect(Buffer.from(await apk.arrayBuffer())).toEqual(apkBytes)
  })
})
