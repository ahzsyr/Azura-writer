/**
 * GIF export — Phase E2.
 *
 * Reuses the same frame pipeline as WebM/MP4 (prepareAnimationExport →
 * forEachAnimationFrame). Encodes frames with `gifenc` (indexed palette,
 * lightweight, browser-compatible).
 */

import type { RenderContext } from '@/lib/rendering/RenderContext'
import type { DocumentScene } from '@/types/SceneGraph'
import type { WritingAnimationExportOptions } from '@/lib/animation/types'
import {
  prepareAnimationExport,
  forEachAnimationFrame,
  disposeAnimationExport,
} from '@/lib/video/FrameRenderer'

type GifPalette = number[][]

type GifEncModule = {
  GIFEncoder: (opts?: { auto?: boolean }) => {
    writeFrame: (
      index: Uint8Array | Uint8ClampedArray,
      width: number,
      height: number,
      opts?: { palette?: GifPalette; delay?: number; repeat?: number },
    ) => void
    finish: () => void
    bytes: () => Uint8Array
  }
  quantize: (
    rgba: Uint8Array | Uint8ClampedArray,
    maxColors: number,
    opts?: { format?: string },
  ) => GifPalette
  applyPalette: (
    rgba: Uint8Array | Uint8ClampedArray,
    palette: GifPalette,
    format?: string,
  ) => Uint8Array
}

export async function exportWritingAnimationGif(
  ctx: RenderContext,
  scene: DocumentScene,
  options: WritingAnimationExportOptions,
): Promise<Blob> {
  if (typeof document === 'undefined') {
    throw new Error('GIF export requires a browser DOM')
  }

  const { GIFEncoder, quantize, applyPalette } = (await import('gifenc')) as unknown as GifEncModule

  const preparedExport = await prepareAnimationExport(ctx, scene, options, 'production')
  const { prepared, fps } = preparedExport
  const delayCs = Math.max(1, Math.round(100 / fps)) // GIF delay is in centiseconds

  const gif = GIFEncoder()
  let first = true

  try {
    await forEachAnimationFrame(
      preparedExport,
      { signal: options.signal, onProgress: options.onProgress },
      async ({ canvas }) => {
        const offCtx = canvas.getContext('2d')
        if (!offCtx) return
        const imageData = offCtx.getImageData(0, 0, canvas.width, canvas.height)
        const palette = quantize(imageData.data, 256, { format: 'rgb565' })
        const indexed = applyPalette(imageData.data, palette)
        gif.writeFrame(indexed, canvas.width, canvas.height, {
          palette,
          delay: delayCs,
          ...(first ? { repeat: 0 } : {}),
        })
        first = false
      },
    )
  } finally {
    disposeAnimationExport(preparedExport)
  }

  gif.finish()
  const bytes = gif.bytes()
  // Copy into a fresh ArrayBuffer-backed Uint8Array for BlobPart compatibility.
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return new Blob([copy], { type: 'image/gif' })
}
