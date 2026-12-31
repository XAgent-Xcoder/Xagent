import { afterEach, expect, it, vi } from 'vitest'
import { api, RequestError } from '../web/src/api.js'

// iOS 15.x Safari has no `AbortSignal.timeout`. `api()` used to call it before
// the request left, so every page that loads on sign-in showed
// 「连接失败，请重试。」. `AbortController` + a timer is the portable form.
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

function stubBrowser({ timeout, fetch }: { timeout?: unknown; fetch: typeof globalThis.fetch }) {
  vi.stubGlobal('AbortSignal', timeout === undefined ? { ...AbortSignal, timeout: undefined } : { ...AbortSignal, timeout })
  vi.stubGlobal('fetch', fetch)
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json' },
})

it('sends the request when the browser has no AbortSignal.timeout', async () => {
  const fetch = vi.fn(async () => json(200, { items: [] }))
  stubBrowser({ fetch })
  await expect(api<{ items: unknown[]}>('/auth/methods')).resolves.toEqual({ items: [] })
  expect(fetch).toHaveBeenCalledTimes(1)
  const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
  expect(init.signal).toBeTypeOf('object')
  expect(init.signal?.aborted).toBe(false)
})

it('still applies the 25s timeout on every browser', async () => {
  vi.useFakeTimers()
  const fetch = vi.fn((_url: string, init: RequestInit) => new Promise<Response>((_, reject) => {
    init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
  }))
  stubBrowser({ fetch })
  const pending = api('/auth/methods')
  const assertion = expect(pending).rejects.toBeInstanceOf(RequestError)
  await vi.advanceTimersByTimeAsync(24_999)
  expect(fetch.mock.calls[0]?.[1]?.signal?.aborted).toBe(false)
  await vi.advanceTimersByTimeAsync(1)
  await assertion
  expect(fetch.mock.calls[0]?.[1]?.signal?.aborted).toBe(true)
})

it('reports a failed request as a status-0 RequestError', async () => {
  stubBrowser({ fetch: vi.fn(async () => { throw new TypeError('Failed to fetch') }) })
  await expect(api('/auth/me')).rejects.toMatchObject({ message: '连接失败，请重试。', status: 0 })
})
