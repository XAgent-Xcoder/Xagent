/**
 * Image attachments for the managed-session composer.
 *
 * Pure, React-free helpers: extract image files from a clipboard or picker,
 * read them into the inline `{ type: 'image', mediaType, data }` block that
 * `session/prompt` accepts, enforce the Host attachment limits before an image
 * joins the pending list, and keep that pending list as plain data for the
 * component to own. Nothing here touches `window`; the only file API used is
 * `File.arrayBuffer()`, and even that arrives through an injectable reader.
 *
 * Limits mirror the Host `imageLimits` shape, so a projection the backend
 * publishes can be passed straight in. Image bytes are never logged.
 */

/** Raster formats the Host attachment store and both provider SDKs accept. */
export const COMPOSER_IMAGE_MEDIA_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const
export type ComposerImageMediaType = typeof COMPOSER_IMAGE_MEDIA_TYPES[number]

export interface ImageLimits {
  maxImageBytes: number
  maxImagesPerMessage: number
  maxMessageImageBytes: number
  mediaTypes: readonly string[]
}

/** Defaults until the Host publishes its own. Callers pass the Host values once known. */
export const DEFAULT_IMAGE_LIMITS: ImageLimits = {
  maxImageBytes: 8 * 1024 * 1024,
  maxImagesPerMessage: 4,
  maxMessageImageBytes: 32 * 1024 * 1024,
  mediaTypes: COMPOSER_IMAGE_MEDIA_TYPES,
}

/** Stable identifiers; the component picks the user-facing copy. */
export type ImageErrorId = 'unsupported-type' | 'too-large' | 'too-many-images' | 'images-too-large' | 'invalid' | 'invalid-index'

/** Why an image was not admitted. Never carries the bytes, a path, or a raw host error. */
export class ComposerImageError extends Error {
  readonly code: ImageErrorId
  constructor(code: ImageErrorId) {
    super(code)
    this.name = 'ComposerImageError'
    this.code = code
  }
}

/** The inline image block of `session/prompt`; mirrors `ManagedPromptBlock`'s image arm. */
export type ManagedImageBlock = { type: 'image'; mediaType: ComposerImageMediaType; data: string }

/** Reads a file's bytes. The default uses `File.arrayBuffer()`; tests inject a stand-in. */
export interface ImageReader { read(file: File): Promise<Uint8Array | string> }

const arrayBufferReader: ImageReader = {
  async read(file) { return new Uint8Array(await file.arrayBuffer()) },
}

/** Exact, case-sensitive MIME match against the active limit list. */
export function isSupportedImageType(type: string, limits: ImageLimits = DEFAULT_IMAGE_LIMITS): boolean {
  return limits.mediaTypes.includes(type)
}

/** Pull the image files out of a `FileList`, in order, ignoring every other type. */
export function imagesFromFileList(files: FileList | null | undefined, limits: ImageLimits = DEFAULT_IMAGE_LIMITS): File[] {
  const result: File[] = []
  if (!files || typeof files.length !== 'number') return result
  for (let i = 0; i < files.length; i++) {
    const file = files.item(i)
    if (file && isSupportedImageType(file.type, limits)) result.push(file)
  }
  return result
}

type ClipboardLike = { clipboardData?: DataTransfer | null } | DataTransfer | null | undefined

function isDataTransfer(value: unknown): value is DataTransfer {
  return typeof value === 'object' && value !== null && ('items' in value || 'files' in value)
}

/**
 * Pull the image files out of a paste event or a `DataTransfer`. Walks `items`
 * so a text-only paste never materialises a file, and falls back to `files`
 * for hosts that expose no item list. Returns `[]` when nothing usable.
 */
export function imagesFromClipboard(source: ClipboardLike, limits: ImageLimits = DEFAULT_IMAGE_LIMITS): File[] {
  const transfer = isDataTransfer(source) ? source : source?.clipboardData
  if (!transfer) return []
  const items = (transfer as { items?: DataTransferItemList }).items
  if (items && typeof items.length === 'number') {
    const result: File[] = []
    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      // Only file-kind entries carry an image; string entries belong to the text path.
      if (!item || item.kind !== 'file' || !isSupportedImageType(item.type, limits)) continue
      const file = item.getAsFile()
      if (file) result.push(file)
    }
    return result
  }
  return imagesFromFileList((transfer as { files?: FileList }).files, limits)
}

/** Canonical base64 only: standard alphabet, at most two trailing `=`, length a multiple of four. */
const CANONICAL_BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/

/** Strict check used on any base64 that did not come from our own encoder. */
export function isCanonicalBase64(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length % 4 === 0 && CANONICAL_BASE64.test(value)
}

/** Base64 with the standard alphabet, padded. Implemented locally so no browser global is required. */
const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
export function bytesToBase64(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!, b = bytes[i + 1], c = bytes[i + 2]
    out += BASE64_ALPHABET[a >> 2]!
      + BASE64_ALPHABET[((a & 3) << 4) | ((b ?? 0) >> 4)]!
      + (b === undefined ? '=' : BASE64_ALPHABET[((b & 15) << 2) | ((c ?? 0) >> 6)]!)
      + (c === undefined ? '=' : BASE64_ALPHABET[c & 63]!)
  }
  return out
}

/** Decoded byte length of a valid base64 string, without allocating the bytes. */
export function base64Bytes(data: string): number {
  const padding = data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0
  return data.length / 4 * 3 - padding
}

/**
 * Read one image file into the inline block `session/prompt` accepts:
 * `{ type: 'image', mediaType, data }` with canonical base64 and no `data:` prefix.
 * Rejects with a `ComposerImageError` carrying a stable code; the rejection
 * never carries image bytes or the reader's raw error.
 */
export async function readImageBlock(file: File, reader: ImageReader = arrayBufferReader, limits: ImageLimits = DEFAULT_IMAGE_LIMITS): Promise<ManagedImageBlock> {
  if (!isSupportedImageType(file.type, limits)) throw new ComposerImageError('unsupported-type')
  const mediaType = file.type as ComposerImageMediaType
  let raw: Uint8Array | string
  try { raw = await reader.read(file) }
  catch { throw new ComposerImageError('invalid') }
  // A string from an injected reader (for example a `data:` URL minus its prefix) is
  // checked strictly; our own encoder always emits canonical base64 for non-empty bytes.
  if (typeof raw === 'string') {
    if (!isCanonicalBase64(raw)) throw new ComposerImageError('invalid')
    return { type: 'image', mediaType, data: raw }
  }
  if (raw.byteLength === 0) throw new ComposerImageError('invalid')
  return { type: 'image', mediaType, data: bytesToBase64(raw) }
}

/** One admitted image. `block` is what goes on the wire; `bytes` is the decoded size. */
export interface PendingImage {
  id: number
  mediaType: ComposerImageMediaType
  bytes: number
  block: ManagedImageBlock
  /** Set when the entry left the list, so a stale copy held by the caller cannot be sent. */
  removed: boolean
}

export type ImageAddResult = { ok: true; index: number; image: PendingImage } | { ok: false; error: ImageErrorId }

/** A pure pending list. The component owns it in state; this object holds only data. */
export interface PendingImages {
  add(file: File, reader?: ImageReader, limits?: ImageLimits): Promise<ImageAddResult>
  remove(index: number): { ok: true; image: PendingImage } | { ok: false; error: 'invalid-index' }
  clear(): void
  count(): number
  totalBytes(): number
  list(): PendingImage[]
  /** Ordered image blocks ready to join `content`. */
  blocks(): ManagedImageBlock[]
}

/**
 * Create the pending-image list. `add` checks, in order and before reading
 * anything: the media type, the image count, the per-image byte limit and the
 * aggregate byte limit, each against `file.size`. It then reads the file and
 * re-checks both byte limits against the decoded size, so a `size` that
 * disagrees with the content cannot slip past. An image exactly at a limit is
 * admitted; one byte over is rejected and, when `file.size` already shows it,
 * its bytes never enter memory. `remove` drops the reference and marks the
 * entry so a stale copy cannot be sent.
 */
export function createPendingImages(): PendingImages {
  const items: PendingImage[] = []
  let nextId = 1
  let total = 0
  return {
    async add(file, reader = arrayBufferReader, limits = DEFAULT_IMAGE_LIMITS) {
      if (!isSupportedImageType(file.type, limits)) return { ok: false, error: 'unsupported-type' }
      if (items.length >= limits.maxImagesPerMessage) return { ok: false, error: 'too-many-images' }
      if (file.size > limits.maxImageBytes) return { ok: false, error: 'too-large' }
      if (total + file.size > limits.maxMessageImageBytes) return { ok: false, error: 'images-too-large' }
      const block = await readImageBlock(file, reader, limits)
      const bytes = base64Bytes(block.data)
      if (bytes > limits.maxImageBytes) return { ok: false, error: 'too-large' }
      if (total + bytes > limits.maxMessageImageBytes) return { ok: false, error: 'images-too-large' }
      const image: PendingImage = { id: nextId++, mediaType: block.mediaType, bytes, block, removed: false }
      items.push(image)
      total += bytes
      return { ok: true, index: items.length - 1, image }
    },
    remove(index) {
      if (!Number.isInteger(index) || index < 0 || index >= items.length) return { ok: false, error: 'invalid-index' }
      const [image] = items.splice(index, 1)
      image!.removed = true
      total -= image!.bytes
      return { ok: true, image: image! }
    },
    clear() {
      for (const image of items) image.removed = true
      items.length = 0
      total = 0
    },
    count() { return items.length },
    totalBytes() { return total },
    list() { return items.slice() },
    blocks() { return items.map(item => item.block) },
  }
}

export type ImageMessageTable = Record<ImageErrorId, (limits: ImageLimits) => string>

/**
 * Chinese and English copy, one entry per identifier. Every entry takes the
 * active limits so the text names the same numbers the check enforced. The
 * component picks the locale; alternatively it renders its own copy from the
 * identifier alone.
 */
export const COMPOSER_IMAGE_MESSAGES: { zh: ImageMessageTable; en: ImageMessageTable } = {
  zh: {
    'unsupported-type': () => '只支持 PNG、JPEG、WebP、GIF 图片',
    'too-large': limits => `单张图片不能超过 ${formatBytes(limits.maxImageBytes)}`,
    'too-many-images': limits => `一条消息最多发送 ${limits.maxImagesPerMessage} 张图片`,
    'images-too-large': limits => `本条消息的图片合计不能超过 ${formatBytes(limits.maxMessageImageBytes)}`,
    'invalid': () => '图片无法读取，请换一张试试',
    'invalid-index': () => '图片已被移除',
  },
  en: {
    'unsupported-type': () => 'Only PNG, JPEG, WebP and GIF images are supported',
    'too-large': limits => `An image cannot exceed ${formatBytes(limits.maxImageBytes)}`,
    'too-many-images': limits => `A message can carry at most ${limits.maxImagesPerMessage} images`,
    'images-too-large': limits => `Images in one message cannot exceed ${formatBytes(limits.maxMessageImageBytes)} in total`,
    'invalid': () => 'The image could not be read. Try another one.',
    'invalid-index': () => 'The image was already removed',
  },
}

/** Whole MiB when the limit is a clean multiple, otherwise one decimal. */
export function formatBytes(bytes: number): string {
  // Pick the largest unit that still shows a non-zero value, so a small limit never reads as "0.0 MiB".
  const KIB = 1024, MIB = 1024 * 1024
  const unit = bytes >= MIB ? [MIB, 'MiB'] as const : bytes >= KIB ? [KIB, 'KiB'] as const : [1, 'B'] as const
  const value = bytes / unit[0]
  return `${Number.isInteger(value) ? value : value.toFixed(1)} ${unit[1]}`
}

/** Render the copy for an identifier in the caller's locale, naming the active limits. */
export function describeImageError(error: ImageErrorId, chinese: boolean, limits: ImageLimits = DEFAULT_IMAGE_LIMITS): string {
  return (chinese ? COMPOSER_IMAGE_MESSAGES.zh : COMPOSER_IMAGE_MESSAGES.en)[error](limits)
}

/** Narrow an unknown value to a known identifier, or `invalid` when it is not one. */
export function imageErrorId(value: unknown): ImageErrorId {
  return value === 'unsupported-type' || value === 'too-large' || value === 'too-many-images'
    || value === 'images-too-large' || value === 'invalid' || value === 'invalid-index' ? value : 'invalid'
}