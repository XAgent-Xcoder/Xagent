import { describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_IMAGE_LIMITS, COMPOSER_IMAGE_MESSAGES,
  imagesFromClipboard, imagesFromFileList, readImageBlock, imageErrorId,
  createPendingImages, describeImageError, isSupportedImageType,
  bytesToBase64, base64Bytes, isCanonicalBase64, ComposerImageError,
} from '../src/client/managed-composer/composer-images.js'
import type { ImageLimits, ImageReader } from '../src/client/managed-composer/composer-images.js'

const MIB = 1024 * 1024
/** One canonical base64 PNG: a 1x1 pixel. Never logged. */
const PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII='

/** Structural stand-in for a DOM `File`: only what the module reads (name, type, size, arrayBuffer). */
function file(name: string, type: string, size: number, bytes?: Uint8Array): File {
  const body = bytes ?? new Uint8Array(size).fill(7)
  return {
    name, type, size,
    arrayBuffer: async () => body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) as ArrayBuffer,
  } as unknown as File
}
function pngBytes(size: number): Uint8Array { return new Uint8Array(size).fill(7) }
function fileOf(name: string, type = 'image/png', size = 8, bytes?: Uint8Array): File { return file(name, type, size, bytes ?? pngBytes(size)) }
function fileList(...files: File[]): FileList {
  return { length: files.length, item: (i: number) => files[i] ?? null, [Symbol.iterator]: files[Symbol.iterator] } as unknown as FileList
}
type TransferItem = { kind: string; type: string; getAsFile?: () => File | null }
function transfer(...items: TransferItem[]): DataTransfer {
  const materialized = items.map(item => item.getAsFile?.() ?? null)
  return {
    items: items.map((item, i) => ({ kind: item.kind, type: item.type, getAsFile: () => materialized[i] ?? null })),
    files: fileList(...materialized.filter((f): f is File => f !== null)),
    types: items.map(item => item.type),
  } as unknown as DataTransfer
}
function clipboardEvent(data: DataTransfer | null): ClipboardEvent {
  return { clipboardData: data, preventDefault: vi.fn() } as unknown as ClipboardEvent
}
/** Reader stand-in: answers from an explicit map so tests never touch FileReader or File.arrayBuffer. */
function readerFor(map: Map<File, Uint8Array | Error>): ImageReader & { calls: File[] } {
  const calls: File[] = []
  return {
    calls,
    async read(f: File) {
      calls.push(f)
      const hit = map.get(f)
      if (hit instanceof Error) throw hit
      if (!hit) throw new Error('no stub for file')
      return hit
    },
  }
}

describe('composer image extraction from the clipboard', () => {
  it('keeps only the four raster types and ignores text, SVG and PDF entries', () => {
    const png = fileOf('a.png'), jpg = fileOf('b.jpg', 'image/jpeg'), webp = fileOf('c.webp', 'image/webp'), gif = fileOf('d.gif', 'image/gif')
    const event = clipboardEvent(transfer(
      { kind: 'string', type: 'text/plain' },
      { kind: 'file', type: 'image/png', getAsFile: () => png },
      { kind: 'file', type: 'image/jpeg', getAsFile: () => jpg },
      { kind: 'file', type: 'image/webp', getAsFile: () => webp },
      { kind: 'file', type: 'image/gif', getAsFile: () => gif },
      { kind: 'file', type: 'text/plain', getAsFile: () => fileOf('n.txt', 'text/plain') },
      { kind: 'file', type: 'image/svg+xml', getAsFile: () => fileOf('x.svg', 'image/svg+xml') },
      { kind: 'file', type: 'application/pdf', getAsFile: () => fileOf('p.pdf', 'application/pdf') },
    ))
    expect(imagesFromClipboard(event)).toEqual([png, jpg, webp, gif])
  })

  it('ignores entries whose getAsFile yields null, and a missing clipboard', () => {
    const spy = vi.fn(() => null)
    expect(imagesFromClipboard(clipboardEvent(transfer({ kind: 'file', type: 'image/png', getAsFile: spy })))).toEqual([])
    expect(spy).toHaveBeenCalledTimes(1)
    expect(imagesFromClipboard(clipboardEvent(null))).toEqual([])
  })

  it('accepts a bare DataTransfer as well as a clipboard event', () => {
    const png = fileOf('a.png')
    const dt = transfer({ kind: 'file', type: 'image/png', getAsFile: () => png })
    expect(imagesFromClipboard(dt)).toEqual([png])
    expect(imagesFromClipboard(clipboardEvent(dt))).toEqual([png])
    expect(imagesFromClipboard(clipboardEvent(transfer()))).toEqual([])
  })

  it('falls back to DataTransfer.files for hosts that expose no item list', () => {
    const png = fileOf('a.png'), svg = fileOf('x.svg', 'image/svg+xml')
    const dt = { files: fileList(png, svg), types: ['Files'] } as unknown as DataTransfer
    expect(imagesFromClipboard(dt)).toEqual([png])
  })
})

describe('composer image extraction from a file picker', () => {
  it('keeps only the four raster types in picker order', () => {
    const png = fileOf('a.png'), bmp = fileOf('b.bmp', 'image/bmp'), gif = fileOf('c.gif', 'image/gif')
    expect(imagesFromFileList(fileList(png, bmp, gif))).toEqual([png, gif])
    expect(imagesFromFileList(fileList())).toEqual([])
    expect(imagesFromFileList(null)).toEqual([])
    expect(imagesFromFileList(undefined)).toEqual([])
  })

  it('does not depend on Symbol.iterator, so a host FileList works', () => {
    const png = fileOf('a.png'), gif = fileOf('c.gif', 'image/gif')
    const list = { length: 2, item: (i: number) => [png, gif][i] ?? null } as unknown as FileList
    expect(imagesFromFileList(list)).toEqual([png, gif])
  })

  it('matches the four types case-sensitively and by exact MIME only', () => {
    expect(isSupportedImageType('image/png')).toBe(true)
    expect(isSupportedImageType('image/PNG')).toBe(false)
    expect(isSupportedImageType('image/pjpeg')).toBe(false)
    expect(isSupportedImageType('')).toBe(false)
  })
})

describe('composer image limits', () => {
  it('defaults to 8 MiB per image, 4 images, 32 MiB total and the four raster types', () => {
    expect(DEFAULT_IMAGE_LIMITS).toEqual({
      maxImageBytes: 8 * MIB, maxImagesPerMessage: 4, maxMessageImageBytes: 32 * MIB,
      mediaTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
    })
  })

  it('admits an image exactly at 8 MiB and rejects one byte over', async () => {
    const pending = createPendingImages()
    const exact = fileOf('exact.png', 'image/png', 8 * MIB)
    expect(await pending.add(exact, readerFor(new Map([[exact, pngBytes(8 * MIB)]])), DEFAULT_IMAGE_LIMITS)).toMatchObject({ ok: true, index: 0 })
    expect(pending.totalBytes()).toBe(8 * MIB)
    const over = fileOf('over.png', 'image/png', 8 * MIB + 1)
    const overReader = readerFor(new Map([[over, pngBytes(8 * MIB + 1)]]))
    expect(await pending.add(over, overReader, DEFAULT_IMAGE_LIMITS)).toEqual({ ok: false, error: 'too-large' })
    // The over-limit image is never read, so its bytes never enter memory.
    expect(overReader.calls).toEqual([])
    expect(pending.count()).toBe(1)
    expect(pending.totalBytes()).toBe(8 * MIB)
  })

  it('rejects a type outside the limit list before reading any bytes', async () => {
    const pending = createPendingImages()
    const reader = readerFor(new Map())
    const bmp = fileOf('x.bmp', 'image/bmp', 10)
    expect(await pending.add(bmp, reader, DEFAULT_IMAGE_LIMITS)).toEqual({ ok: false, error: 'unsupported-type' })
    expect(reader.calls).toEqual([])
    expect(pending.count()).toBe(0)
  })

  it('rejects the fifth image as too-many-images and keeps the first four', async () => {
    const pending = createPendingImages()
    for (let i = 0; i < 4; i++) {
      const f = fileOf(`${i}.png`, 'image/png', 10)
      expect(await pending.add(f, readerFor(new Map([[f, pngBytes(10)]])), DEFAULT_IMAGE_LIMITS)).toMatchObject({ ok: true, index: i })
    }
    const fifth = fileOf('4.png', 'image/png', 10)
    const fifthReader = readerFor(new Map([[fifth, pngBytes(10)]]))
    expect(await pending.add(fifth, fifthReader, DEFAULT_IMAGE_LIMITS)).toEqual({ ok: false, error: 'too-many-images' })
    expect(fifthReader.calls).toEqual([])
    expect(pending.count()).toBe(4)
  })

  it('rejects a fifth 8 MiB image as images-too-large because the total would pass 32 MiB', async () => {
    const limits: ImageLimits = { ...DEFAULT_IMAGE_LIMITS, maxImagesPerMessage: 8 }
    const pending = createPendingImages()
    for (let i = 0; i < 4; i++) {
      const f = fileOf(`${i}.png`, 'image/png', 8 * MIB)
      expect(await pending.add(f, readerFor(new Map([[f, pngBytes(8 * MIB)]])), limits)).toMatchObject({ ok: true, index: i })
    }
    expect(pending.totalBytes()).toBe(32 * MIB)
    const fifth = fileOf('4.png', 'image/png', 8 * MIB)
    const fifthReader = readerFor(new Map([[fifth, pngBytes(8 * MIB)]]))
    expect(await pending.add(fifth, fifthReader, limits)).toEqual({ ok: false, error: 'images-too-large' })
    expect(fifthReader.calls).toEqual([])
    expect(pending.totalBytes()).toBe(32 * MIB)
    // Removing one frees room for the same image again.
    pending.remove(0)
    const retry = fileOf('4.png', 'image/png', 8 * MIB)
    expect(await pending.add(retry, readerFor(new Map([[retry, pngBytes(8 * MIB)]])), limits)).toMatchObject({ ok: true, index: 3 })
    expect(pending.totalBytes()).toBe(32 * MIB)
  })

  it('admits exactly 32 MiB in total and rejects anything more', async () => {
    const limits: ImageLimits = { ...DEFAULT_IMAGE_LIMITS, maxImagesPerMessage: 8 }
    const pending = createPendingImages()
    for (let i = 0; i < 4; i++) {
      const f = fileOf(`${i}.png`, 'image/png', 8 * MIB)
      expect((await pending.add(f, readerFor(new Map([[f, pngBytes(8 * MIB)]])), limits)).ok).toBe(true)
    }
    expect(pending.totalBytes()).toBe(32 * MIB)
    // At the aggregate limit even a one-byte image is one byte over.
    const one = fileOf('one.png', 'image/png', 1)
    const oneReader = readerFor(new Map([[one, pngBytes(1)]]))
    expect(await pending.add(one, oneReader, limits)).toEqual({ ok: false, error: 'images-too-large' })
    expect(oneReader.calls).toEqual([])
    expect(pending.count()).toBe(4)
  })

  it('trusts file.size for the pre-check, then re-checks the decoded size', async () => {
    // A file that reports a small size but reads back larger bytes is rejected after reading.
    const lying = fileOf('lying.png', 'image/png', 4)
    const reader = { read: async () => new Uint8Array(8 * MIB + 1) } as unknown as ImageReader
    const pending = createPendingImages()
    expect(await pending.add(lying, reader, DEFAULT_IMAGE_LIMITS)).toEqual({ ok: false, error: 'too-large' })
    expect(pending.count()).toBe(0)
    // And one that reports a large size is rejected without reading at all.
    const big = fileOf('big.png', 'image/png', 8 * MIB + 1)
    const spy = readerFor(new Map())
    expect(await pending.add(big, spy, DEFAULT_IMAGE_LIMITS)).toEqual({ ok: false, error: 'too-large' })
    expect(spy.calls).toEqual([])
    // The aggregate is re-checked too: a small reported size that reads back big is
    // rejected by the total rule once the real bytes are known.
    const first = fileOf('first.png', 'image/png', 8 * MIB)
    await pending.add(first, readerFor(new Map([[first, pngBytes(8 * MIB)]])), DEFAULT_IMAGE_LIMITS)
    const sneaky = fileOf('sneaky.png', 'image/png', 4)
    expect(await pending.add(sneaky, { read: async () => new Uint8Array(8 * MIB + 1) } as unknown as ImageReader, DEFAULT_IMAGE_LIMITS)).toEqual({ ok: false, error: 'too-large' })
    const sneaky2 = fileOf('sneaky2.png', 'image/png', 4)
    expect(await pending.add(sneaky2, { read: async () => new Uint8Array(25 * MIB) } as unknown as ImageReader, { ...DEFAULT_IMAGE_LIMITS, maxImageBytes: 30 * MIB })).toEqual({ ok: false, error: 'images-too-large' })
    expect(pending.totalBytes()).toBe(8 * MIB)
  })

  it('honours overridden limits for every rule, and checks the count before the size', async () => {
    const limits: ImageLimits = { maxImageBytes: 10, maxImagesPerMessage: 1, maxMessageImageBytes: 15, mediaTypes: ['image/png'] }
    const pending = createPendingImages()
    const exact = fileOf('a.png', 'image/png', 10)
    expect(await pending.add(exact, readerFor(new Map([[exact, pngBytes(10)]])), limits)).toMatchObject({ ok: true, index: 0 })
    // The count is full, so the count rule answers first, before the size rule could.
    const big = fileOf('b.png', 'image/png', 11)
    const bigReader = readerFor(new Map([[big, pngBytes(11)]]))
    expect(await pending.add(big, bigReader, limits)).toEqual({ ok: false, error: 'too-many-images' })
    expect(bigReader.calls).toEqual([])
    pending.clear()
    expect(await pending.add(big, readerFor(new Map([[big, pngBytes(11)]])), limits)).toEqual({ ok: false, error: 'too-large' })
    // A GIF is outside this deployment's media types even though it is one of the four built-ins.
    const gif = fileOf('c.gif', 'image/gif', 5)
    expect(await pending.add(gif, readerFor(new Map()), limits)).toEqual({ ok: false, error: 'unsupported-type' })
    expect(pending.totalBytes()).toBe(0)
  })

  it('a relaxed image count admits a fifth image; the sixth is still rejected', async () => {
    const limits: ImageLimits = { ...DEFAULT_IMAGE_LIMITS, maxImagesPerMessage: 5 }
    const pending = createPendingImages()
    for (let i = 0; i < 5; i++) {
      const f = fileOf(`${i}.png`, 'image/png', 10)
      expect((await pending.add(f, readerFor(new Map([[f, pngBytes(10)]])), limits)).ok).toBe(true)
    }
    expect(pending.count()).toBe(5)
    const sixth = fileOf('5.png')
    expect(await pending.add(sixth, readerFor(new Map([[sixth, pngBytes(1)]])), limits)).toEqual({ ok: false, error: 'too-many-images' })
  })
})

describe('composer image reading', () => {
  it('reads a file into a canonical base64 image block with no data: prefix', async () => {
    const bytes = Uint8Array.from(atob(PNG_B64), c => c.charCodeAt(0))
    const png = fileOf('a.png', 'image/png', bytes.byteLength, bytes)
    const block = await readImageBlock(png, readerFor(new Map([[png, bytes]])))
    expect(block).toEqual({ type: 'image', mediaType: 'image/png', data: PNG_B64 })
    expect(block.data.startsWith('data:')).toBe(false)
  })

  it('defaults to File.arrayBuffer and produces the same block', async () => {
    const bytes = Uint8Array.from(atob(PNG_B64), c => c.charCodeAt(0))
    const png = fileOf('a.png', 'image/png', bytes.byteLength, bytes)
    expect(await readImageBlock(png)).toEqual({ type: 'image', mediaType: 'image/png', data: PNG_B64 })
  })

  it('rejects an unsupported media type without reading', async () => {
    const svg = fileOf('x.svg', 'image/svg+xml', 5)
    const reader = readerFor(new Map())
    await expect(readImageBlock(svg, reader)).rejects.toMatchObject({ code: 'unsupported-type' })
    expect(reader.calls).toEqual([])
  })

  it('rejects empty content and non-canonical base64', async () => {
    const empty = fileOf('empty.png', 'image/png', 0, new Uint8Array(0))
    await expect(readImageBlock(empty, readerFor(new Map([[empty, new Uint8Array(0)]])))).rejects.toMatchObject({ code: 'invalid' })
    // Any byte string encodes to canonical base64, so only the injected reader can hand back a bad string.
    const png = fileOf('a.png', 'image/png', 4)
    const reader = { read: async () => 'not base64!!' } as unknown as ImageReader
    await expect(readImageBlock(png, reader)).rejects.toMatchObject({ code: 'invalid' })
    const padded = { read: async () => 'AAAA=' } as unknown as ImageReader
    await expect(readImageBlock(png, padded)).rejects.toMatchObject({ code: 'invalid' })
    const notMultipleOfFour = { read: async () => 'AAAAA' } as unknown as ImageReader
    await expect(readImageBlock(png, notMultipleOfFour)).rejects.toMatchObject({ code: 'invalid' })
    // Padding is only allowed at the very end, and at most twice.
    for (const bad of ['AA=A', 'A===', 'AAAA=', 'AA==AA==', 'AA A=', 'AA-A_', '']) {
      await expect(readImageBlock(png, { read: async () => bad } as unknown as ImageReader)).rejects.toMatchObject({ code: 'invalid' })
    }
    for (const good of ['AAAA', 'AA==', 'AAA=', PNG_B64]) {
      expect(await readImageBlock(png, { read: async () => good } as unknown as ImageReader)).toEqual({ type: 'image', mediaType: 'image/png', data: good })
    }
  })

  it('encodes bytes to canonical base64 that the strict check accepts', () => {
    for (const length of [0, 1, 2, 3, 4, 5, 7, 64, 1024, 4097]) {
      const data = bytesToBase64(pngBytes(length))
      expect(isCanonicalBase64(data), `length ${length}`).toBe(length > 0)
      expect(base64Bytes(data)).toBe(length)
    }
    expect(bytesToBase64(Uint8Array.from([0, 0, 0]))).toBe('AAAA')
    expect(bytesToBase64(Uint8Array.from([0]))).toBe('AA==')
    expect(bytesToBase64(Uint8Array.from([0, 0]))).toBe('AAA=')
  })

  it('turns a reader failure into an invalid error without echoing the file content', async () => {
    const png = fileOf('a.png', 'image/png', 4)
    const failure = new Error('disk said no')
    const rejection = readImageBlock(png, readerFor(new Map([[png, failure]])))
    await expect(rejection).rejects.toMatchObject({ code: 'invalid' })
    const error = await rejection.catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ComposerImageError)
    // The message is the identifier only, never the reader's text or any bytes.
    expect((error as ComposerImageError).message).toBe('invalid')
  })
})

describe('pending image list', () => {
  it('appends, counts and totals; remove takes an index and clears everything', async () => {
    const pending = createPendingImages()
    const a = fileOf('a.png', 'image/png', 10), b = fileOf('b.png', 'image/png', 20), c = fileOf('c.png', 'image/png', 30)
    for (const [i, f] of [a, b, c].entries()) {
      expect((await pending.add(f, readerFor(new Map([[f, pngBytes(f.size)]])), DEFAULT_IMAGE_LIMITS)).ok).toBe(true)
      expect(pending.count()).toBe(i + 1)
    }
    expect(pending.totalBytes()).toBe(60)
    const removed = pending.remove(1)
    expect(removed?.ok).toBe(true)
    expect(removed?.ok && removed.image.bytes).toBe(20)
    expect(pending.count()).toBe(2)
    expect(pending.totalBytes()).toBe(40)
    // Indices shift after a removal.
    expect(pending.list().map(item => item.block.data.length > 0)).toEqual([true, true])
    expect(pending.remove(9)).toEqual({ ok: false, error: 'invalid-index' })
    pending.clear()
    expect(pending.count()).toBe(0)
    expect(pending.totalBytes()).toBe(0)
    expect(pending.list()).toEqual([])
  })

  it('returns independent snapshots so a caller cannot mutate the store through them', async () => {
    const pending = createPendingImages()
    const f = fileOf('a.png', 'image/png', 10)
    await pending.add(f, readerFor(new Map([[f, pngBytes(10)]])), DEFAULT_IMAGE_LIMITS)
    const list = pending.list()
    list.length = 0
    expect(pending.count()).toBe(1)
    expect(pending.list()[0]!.mediaType).toBe('image/png')
  })

  it('builds ordered prompt blocks for the request, dropping nothing', async () => {
    const pending = createPendingImages()
    const bytes = Uint8Array.from(atob(PNG_B64), c => c.charCodeAt(0))
    const a = fileOf('a.png', 'image/png', bytes.byteLength, bytes)
    const b = fileOf('b.jpg', 'image/jpeg', bytes.byteLength, bytes)
    await pending.add(a, readerFor(new Map([[a, bytes]])), DEFAULT_IMAGE_LIMITS)
    await pending.add(b, readerFor(new Map([[b, bytes]])), DEFAULT_IMAGE_LIMITS)
    expect(pending.blocks()).toEqual([
      { type: 'image', mediaType: 'image/png', data: PNG_B64 },
      { type: 'image', mediaType: 'image/jpeg', data: PNG_B64 },
    ])
  })

  it('invalidates an entry after removal so a stale copy cannot be sent', async () => {
    const pending = createPendingImages()
    const a = fileOf('a.png', 'image/png', 10)
    const added = await pending.add(a, readerFor(new Map([[a, pngBytes(10)]])), DEFAULT_IMAGE_LIMITS)
    const snapshot = pending.list()[0]!
    pending.remove(0)
    expect(added.ok && added.image.block.data).toBe(snapshot.block.data)
    expect(pending.list()).toEqual([])
    expect(snapshot.removed).toBe(true)
  })
})

describe('composer image error identifiers and copy', () => {
  it('maps each limit failure to a distinct identifier', () => {
    expect(imageErrorId('unsupported-type')).toBe('unsupported-type')
    expect(imageErrorId('too-large')).toBe('too-large')
    expect(imageErrorId('too-many-images')).toBe('too-many-images')
    expect(imageErrorId('images-too-large')).toBe('images-too-large')
  })

  it('ships Chinese and English copy that differs per error and names the limit', () => {
    for (const error of ['unsupported-type', 'too-large', 'too-many-images', 'images-too-large', 'invalid'] as const) {
      expect(COMPOSER_IMAGE_MESSAGES.zh[error](DEFAULT_IMAGE_LIMITS)).toBeTypeOf('string')
      expect(COMPOSER_IMAGE_MESSAGES.en[error](DEFAULT_IMAGE_LIMITS)).toBeTypeOf('string')
      expect(typeof describeImageError(error, true, DEFAULT_IMAGE_LIMITS)).toBe('string')
      expect(typeof describeImageError(error, false, DEFAULT_IMAGE_LIMITS)).toBe('string')
    }
    const ids = new Set((['unsupported-type', 'too-large', 'too-many-images', 'images-too-large', 'invalid'] as const).map(error => describeImageError(error, true, DEFAULT_IMAGE_LIMITS)))
    expect(ids.size).toBe(5)
    expect(describeImageError('too-large', false, DEFAULT_IMAGE_LIMITS)).toContain('8 MiB')
    expect(describeImageError('too-many-images', true, DEFAULT_IMAGE_LIMITS)).toContain('4')
    expect(describeImageError('images-too-large', false, { ...DEFAULT_IMAGE_LIMITS, maxMessageImageBytes: 5 * MIB })).toContain('5 MiB')
  })

  it('never rounds a small limit down to zero in the copy', () => {
    // A deployment may set a small limit. "0.0 MiB" tells the user nothing; a smaller unit must be used.
    const small = { ...DEFAULT_IMAGE_LIMITS, maxImageBytes: 8, maxMessageImageBytes: 4096 }
    expect(describeImageError('too-large', true, small)).toBe('单张图片不能超过 8 B')
    expect(describeImageError('images-too-large', true, small)).toBe('本条消息的图片合计不能超过 4 KiB')
    expect(describeImageError('too-large', false, small)).toBe('An image cannot exceed 8 B')
    // A limit below a whole unit keeps one decimal instead of rounding to zero.
    expect(describeImageError('too-large', true, { ...small, maxImageBytes: 1536 })).toBe('单张图片不能超过 1.5 KiB')
  })
})
