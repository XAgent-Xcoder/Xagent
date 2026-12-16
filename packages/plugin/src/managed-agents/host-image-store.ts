import type { ManagedImageReference, ManagedImageStore } from './types.js'

/** The subset of the Host `attachments` service a managed prompt uses. The Host brands these values at
 *  compile time only; at runtime they are plain objects, so availability is checked structurally. */
interface HostAttachmentsLike {
  imageLimits?: unknown
  saveImages?: unknown
  readImage?: unknown
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Adapt the Host attachment store, or return undefined when the Host composes none that can store
 *  images. An unusable store never yields a half-working object: image prompts are then not offered. */
export function hostImageStore(service: unknown): ManagedImageStore | undefined {
  if (!isRecord(service)) return undefined
  const host = service as HostAttachmentsLike
  const limits = host.imageLimits
  if (!isRecord(limits) || typeof limits.maxImagesPerMessage !== 'number' || typeof limits.maxImageBytes !== 'number'
    || typeof limits.maxMessageImageBytes !== 'number' || !Array.isArray(limits.mediaTypes)) return undefined
  if (typeof host.saveImages !== 'function' || typeof host.readImage !== 'function') return undefined
  return {
    // Every limit passes through: a client reads the pixel and dimension bounds from the same projection.
    imageLimits: {
      maxImagesPerMessage: limits.maxImagesPerMessage, maxImageBytes: limits.maxImageBytes, maxMessageImageBytes: limits.maxMessageImageBytes,
      ...(typeof limits.maxImagePixels === 'number' ? { maxImagePixels: limits.maxImagePixels } : {}),
      ...(typeof limits.maxImageDimension === 'number' ? { maxImageDimension: limits.maxImageDimension } : {}),
      mediaTypes: limits.mediaTypes.filter((type): type is string => typeof type === 'string'),
    },
    async saveImages(images) { return await (host.saveImages as (images: unknown) => Promise<readonly ManagedImageReference[]>)(images) },
    async readImage(ref, signal) {
      const stored = await (host.readImage as (ref: unknown, signal?: AbortSignal) => Promise<{ ref: ManagedImageReference; data: Uint8Array }>)(ref, signal)
      return { ref: stored.ref, data: stored.data }
    },
  }
}
