/**
 * Phase 4B — writing animation video export.
 * Scene once → SVG → reveal timeline → canvas frames → encoder.
 * WebM: MediaRecorder (fast preview). MP4: FFmpeg.wasm H.264 (broad compatibility).
 */

import type { RenderContext } from '@/lib/rendering/RenderContext'
import type { DocumentScene } from '@/types/SceneGraph'
import type {
  VideoExportFormat,
  WritingAnimationExportOptions,
} from '@/lib/animation/types'
import {
  disposeAnimationExport,
  forEachAnimationFrame,
  prepareAnimationExport,
} from '@/lib/video/FrameRenderer'

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    throw new DOMException('Export cancelled', 'AbortError')
  }
}

function pickWebmMime(): string {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('MediaRecorder is not available in this browser')
  }
  if (MediaRecorder.isTypeSupported('video/webm;codecs=vp9')) {
    return 'video/webm;codecs=vp9'
  }
  if (MediaRecorder.isTypeSupported('video/webm;codecs=vp8')) {
    return 'video/webm;codecs=vp8'
  }
  if (MediaRecorder.isTypeSupported('video/webm')) {
    return 'video/webm'
  }
  throw new Error('WebM MediaRecorder is not supported in this browser')
}

function yieldToUi(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

export async function exportWritingAnimationWebM(
  ctx: RenderContext,
  scene: DocumentScene,
  options: WritingAnimationExportOptions,
): Promise<Blob> {
  throwIfAborted(options.signal)

  const preparedExport = await prepareAnimationExport(ctx, scene, options)
  const { prepared, totalFrames, fps } = preparedExport
  const mimeType = pickWebmMime()

  let recorder: MediaRecorder | null = null
  const chunks: BlobPart[] = []

  try {
    throwIfAborted(options.signal)

    prepared.ctx2d.fillStyle =
      options.background === 'paper' ? '#ffffff' : 'rgba(0,0,0,0)'
    if (options.background === 'paper') {
      prepared.ctx2d.fillRect(0, 0, prepared.width, prepared.height)
    } else {
      prepared.ctx2d.clearRect(0, 0, prepared.width, prepared.height)
    }

    const stream = prepared.canvas.captureStream(fps)
    recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 6_000_000 })
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data)
    }

    const stopped = new Promise<Blob>((resolve, reject) => {
      recorder!.onstop = () => {
        resolve(new Blob(chunks, { type: 'video/webm' }))
      }
      recorder!.onerror = () => {
        reject(new Error('MediaRecorder failed during WebM export'))
      }
    })

    recorder.start(100)

    await forEachAnimationFrame(preparedExport, options, async () => {
      // Pace near real-time so captureStream samples each painted frame
      await yieldToUi()
      await new Promise<void>((r) => setTimeout(r, Math.max(1, Math.floor(1000 / fps) - 1)))
    })

    // Ensure progress reaches 1 after last frame (forEach already reports per frame)
    options.onProgress?.({
      ratio: 1,
      frame: totalFrames,
      totalFrames,
      phase: 'encode',
    })

    throwIfAborted(options.signal)
    recorder.stop()
    const blob = await stopped
    if (!blob.size) {
      throw new Error('WebM export produced an empty file')
    }
    return blob
  } catch (err) {
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop()
      } catch {
        /* ignore */
      }
    }
    throw err
  } finally {
    disposeAnimationExport(preparedExport)
  }
}

export async function exportWritingAnimationVideo(
  ctx: RenderContext,
  scene: DocumentScene,
  options: WritingAnimationExportOptions & { format: VideoExportFormat },
): Promise<Blob> {
  if (options.format === 'mp4') {
    const { exportWritingAnimationMp4 } = await import('@/lib/video/Mp4Exporter')
    return exportWritingAnimationMp4(ctx, scene, options)
  }
  if (options.format === 'gif') {
    const { exportWritingAnimationGif } = await import('@/lib/video/GifExporter')
    return exportWritingAnimationGif(ctx, scene, options)
  }
  return exportWritingAnimationWebM(ctx, scene, options)
}

export type { WritingAnimationExportOptions, VideoExportFormat }
