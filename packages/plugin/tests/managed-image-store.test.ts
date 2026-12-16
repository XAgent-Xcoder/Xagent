import { describe, expect, it, vi } from 'vitest'
import { hostImageStore } from '../src/managed-agents/host-image-store.js'
import type { ManagedImageReference } from '../src/managed-agents/types.js'

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
const bytes = new Uint8Array(Buffer.from(PNG, 'base64'))
const reference: ManagedImageReference = { attachmentId: 'sha256:abc', mediaType: 'image/png', bytes: bytes.byteLength, width: 1, height: 1 }

describe('host attachment store seam', () => {
  it('adapts the Host store: limits pass through, a saved image returns its reference unchanged', async () => {
    const limits = { maxImageBytes: 20, maxImagesPerMessage: 4, maxMessageImageBytes: 100, maxImagePixels: 400, maxImageDimension: 8000, mediaTypes: ['image/png'] as const }
    const saveImages = vi.fn(async () => [reference])
    const store = hostImageStore({ imageLimits: limits, saveImages, readImage: async () => { throw new Error('unused') } })!
    expect(store.imageLimits).toEqual(limits)
    expect(await store.saveImages([{ data: bytes, mediaType: 'image/png' }])).toEqual([reference])
    expect(saveImages).toHaveBeenCalledWith([{ data: bytes, mediaType: 'image/png' }])
  })

  it('reads back the stored bytes with the reference the Host verified', async () => {
    const readImage = vi.fn(async () => ({ ref: reference, data: bytes }))
    const store = hostImageStore({ imageLimits: { maxImageBytes: 20, maxImagesPerMessage: 4, maxMessageImageBytes: 100, maxImagePixels: 400, maxImageDimension: 8000, mediaTypes: ['image/png'] }, saveImages: async () => [], readImage })!
    const signal = new AbortController().signal
    expect(await store.readImage(reference, signal)).toEqual({ ref: reference, data: bytes })
    expect(readImage).toHaveBeenCalledWith(reference, signal)
  })

  it('yields nothing when the Host composes no usable attachment service, so images are simply not offered', () => {
    for (const value of [undefined, null, {}, { imageLimits: {} }, { imageLimits: { maxImagesPerMessage: 1 }, saveImages: async () => [] }]) {
      expect(hostImageStore(value)).toBeUndefined()
    }
  })
})
