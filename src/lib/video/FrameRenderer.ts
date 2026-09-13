/**
 * Frame-based animation loop shared by WebM / MP4 / future GIF exporters.
 * Scene → SVG once → reveal timeline → canvas frames (no per-frame HarfBuzz).
 */

import type { RenderContext, QualityTier } from '@/lib/rendering/RenderContext'
import type { DocumentScene } from '@/types/SceneGraph'
import { SvgRenderer } from '@/lib/rendering/SvgRenderer'
import type { WritingAnimationExportOptions } from '@/lib/animation/types'
import {
  animationRenderer,
  totalFramesForDuration,
  type PreparedAnimation,
} from '@/lib/animation/AnimationRenderer'
import { stripPaperTexture } from '@/lib/export/svgRaster'
import {
  strokeRevealLayer,
  type PreparedStrokeLayer,
} from '@/lib/animation/StrokeRevealLayer'

export type AnimationFrameHandler = (args: {
  canvas: HTMLCanvasElement
  frame: number
  totalFrames: number
  timeMs: number
  prepared: PreparedAnimation
}) => void | Promise<void>

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    throw new DOMException('Export cancelled', 'AbortError')
  }
}

function yieldToUi(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

export type PreparedExport = {
  prepared: PreparedAnimation
  totalFrames: number
  fps: number
  /** Stroke-path layer data; present when quality is 'high' or 'production'. */
  strokeLayer?: PreparedStrokeLayer
}

type ReleasableCanvas = HTMLCanvasElement | OffscreenCanvas

export function releaseCanvas(canvas: ReleasableCanvas | null | undefined): void {
  if (!canvas) return
  canvas.width = 0
  canvas.height = 0
}

/** Prepare offscreen SVG + reveal schedule from a finished DocumentScene. */
export async function prepareAnimationExport(
  ctx: RenderContext,
  scene: DocumentScene,
  options: WritingAnimationExportOptions,
  quality?: QualityTier,
): Promise<PreparedExport> {
  throwIfAborted(options.signal)
  if (typeof document === 'undefined') {
    throw new Error('Animation export requires a browser DOM')
  }

  const paperTextureUrl = options.paperTextureUrl ?? scene.paper.textureUrl ?? null
  const paperBaseColor = options.paperBaseColor ?? scene.paper.baseColor ?? '#ffffff'
  // Draw custom paper on canvas; SVG-as-image cannot resolve blob textures at full res.
  const { markup } = SvgRenderer.render(ctx, stripPaperTexture(scene))
  if (!markup) {
    throw new Error('SvgRenderer produced empty markup')
  }

  const prepared = await animationRenderer.prepare(markup, {
    ...options,
    paperTextureUrl,
    paperBaseColor,
    writeDir: options.writeDir ?? (ctx.document.textDirection === 'ltr' ? 'ltr' : 'rtl'),
  })
  const fps = prepared.fps
  const totalFrames = totalFramesForDuration(prepared.durationMs, fps)

  // D1: prepare stroke-path layer for high/production quality
  const effectiveQuality = quality ?? ctx.settings.quality
  const strokeLayer: PreparedStrokeLayer | undefined =
    effectiveQuality === 'high' || effectiveQuality === 'production'
      ? strokeRevealLayer.prepare(markup, prepared.width, prepared.height)
      : undefined

  return { prepared, totalFrames, fps, strokeLayer }
}

/**
 * Iterate every animation frame offline (as fast as the device allows).
 * Callers encode frames; this does not wall-clock delay to match FPS.
 */
export async function forEachAnimationFrame(
  preparedExport: PreparedExport,
  options: Pick<WritingAnimationExportOptions, 'signal' | 'onProgress'>,
  onFrame: AnimationFrameHandler,
  progressScale: { start: number; end: number } = { start: 0, end: 1 },
): Promise<void> {
  const { prepared, totalFrames, fps } = preparedExport
  const span = Math.max(0, progressScale.end - progressScale.start)

  for (let frame = 0; frame < totalFrames; frame++) {
    throwIfAborted(options.signal)
    const timeMs = (frame / fps) * 1000
    const t = Math.min(timeMs, prepared.schedule.durationMs || timeMs)
    let canvas = await animationRenderer.renderFrame(prepared, t, options.signal)
    // D1: composite stroke-path layer on top of clip-reveal canvas
    if (preparedExport.strokeLayer) {
      canvas = strokeRevealLayer.compositeFrame(
        canvas,
        preparedExport.strokeLayer,
        t,
        prepared.durationMs,
      )
    }
    await onFrame({ canvas, frame, totalFrames, timeMs: t, prepared })

    const local = (frame + 1) / totalFrames
    options.onProgress?.({
      ratio: progressScale.start + local * span,
      frame: frame + 1,
      totalFrames,
      phase: 'frames',
    })

    // Keep UI responsive / cancelable without real-time pacing
    if (frame % 2 === 1) await yieldToUi()
  }
}

export function disposeAnimationExport(preparedExport: PreparedExport): void {
  animationRenderer.dispose(preparedExport.prepared)
  releaseCanvas(preparedExport.prepared.canvas)
  if (preparedExport.strokeLayer) {
    strokeRevealLayer.dispose(preparedExport.strokeLayer)
  }
}

/** Canvas → PNG bytes (Uint8Array) for FFmpeg virtual FS. */
export function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode PNG frame'))
          return
        }
        const buf = await blob.arrayBuffer()
        resolve(new Uint8Array(buf))
      },
      'image/png',
    )
  })
}

/** Canvas → JPEG bytes — smaller MEMFS footprint for MP4 encode. */
export function canvasToJpegBytes(
  canvas: HTMLCanvasElement,
  quality = 0.88,
): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode JPEG frame'))
          return
        }
        const buf = await blob.arrayBuffer()
        resolve(new Uint8Array(buf))
      },
      'image/jpeg',
      quality,
    )
  })
}
