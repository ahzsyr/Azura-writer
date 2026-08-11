/**
 * MP4 (H.264) exporter via FFmpeg.wasm.
 * Frame sequence → JPEG → libx264 → MP4 (deterministic, cross-browser).
 */

import type { RenderContext } from '@/lib/rendering/RenderContext'
import type { DocumentScene } from '@/types/SceneGraph'
import type { WritingAnimationExportOptions } from '@/lib/animation/types'
import {
  canvasToJpegBytes,
  disposeAnimationExport,
  forEachAnimationFrame,
  prepareAnimationExport,
} from '@/lib/video/FrameRenderer'
import { getFFmpeg } from '@/lib/video/ffmpegLoader'

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    throw new DOMException('Export cancelled', 'AbortError')
  }
}

function frameName(index: number): string {
  return `frame${String(index + 1).padStart(4, '0')}.jpg`
}

function wrapEncodeError(err: unknown): Error {
  if (err instanceof DOMException && err.name === 'AbortError') return err
  if (err instanceof Error) {
    if (
      err.message.startsWith('FFmpeg') ||
      err.message.startsWith('MP4') ||
      err.message.startsWith('Failed to encode')
    ) {
      return err
    }
    return new Error(`MP4 export failed: ${err.message}`)
  }
  return new Error(`MP4 export failed: ${String(err ?? 'unknown error')}`)
}

/**
 * Export writing animation as MP4 (H.264 / yuv420p).
 * Transparent backgrounds are flattened to white — H.264 has no reliable alpha.
 */
export async function exportWritingAnimationMp4(
  ctx: RenderContext,
  scene: DocumentScene,
  options: WritingAnimationExportOptions,
): Promise<Blob> {
  throwIfAborted(options.signal)

  const exportOpts: WritingAnimationExportOptions = {
    ...options,
    // H.264 cannot carry alpha; keep paper white for a predictable file.
    background: options.background === 'transparent' ? 'paper' : options.background,
  }

  options.onProgress?.({
    ratio: 0.02,
    frame: 0,
    totalFrames: 1,
    phase: 'encode',
  })

  let ff
  try {
    ff = await getFFmpeg(options.signal)
  } catch (err) {
    throw wrapEncodeError(err)
  }
  throwIfAborted(options.signal)

  const preparedExport = await prepareAnimationExport(ctx, scene, exportOpts)
  const { totalFrames, fps } = preparedExport
  const written: string[] = []

  try {
    await forEachAnimationFrame(
      preparedExport,
      exportOpts,
      async ({ canvas, frame }) => {
        const name = frameName(frame)
        const bytes = await canvasToJpegBytes(canvas, 0.88)
        await ff.writeFile(name, bytes, { signal: options.signal })
        written.push(name)
      },
      { start: 0.05, end: 0.75 },
    )

    throwIfAborted(options.signal)
    options.onProgress?.({
      ratio: 0.78,
      frame: totalFrames,
      totalFrames,
      phase: 'encode',
    })

    // Even dimensions required by yuv420p
    const w = preparedExport.prepared.width - (preparedExport.prepared.width % 2)
    const h = preparedExport.prepared.height - (preparedExport.prepared.height % 2)

    const code = await ff.exec(
      [
        '-y',
        '-framerate',
        String(fps),
        '-i',
        'frame%04d.jpg',
        '-vf',
        `scale=${Math.max(2, w)}:${Math.max(2, h)}:flags=lanczos`,
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-preset',
        'veryfast',
        '-crf',
        '23',
        '-movflags',
        '+faststart',
        'out.mp4',
      ],
      undefined,
      { signal: options.signal },
    )

    if (code !== 0) {
      throw new Error(`FFmpeg encode failed (exit ${code})`)
    }

    throwIfAborted(options.signal)
    options.onProgress?.({
      ratio: 0.95,
      frame: totalFrames,
      totalFrames,
      phase: 'encode',
    })

    const data = await ff.readFile('out.mp4', undefined, { signal: options.signal })
    const bytes = data instanceof Uint8Array ? data : new TextEncoder().encode(String(data))
    if (!bytes.byteLength) {
      throw new Error('MP4 export produced an empty file')
    }

    options.onProgress?.({
      ratio: 1,
      frame: totalFrames,
      totalFrames,
      phase: 'encode',
    })

    // Copy into a fresh buffer — FFmpeg may reuse its heap
    const copy = Uint8Array.from(bytes)
    return new Blob([copy], { type: 'video/mp4' })
  } catch (err) {
    throw wrapEncodeError(err)
  } finally {
    disposeAnimationExport(preparedExport)
    for (const name of written) {
      try {
        await ff.deleteFile(name)
      } catch {
        /* ignore */
      }
    }
    try {
      await ff.deleteFile('out.mp4')
    } catch {
      /* ignore */
    }
  }
}
