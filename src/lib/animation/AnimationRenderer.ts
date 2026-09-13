import type { WritingAnimationExportOptions } from '@/lib/animation/types'
import {
  applyReveal,
  applyIntroOutroPauses,
  buildRevealSchedule,
  collectGlyphs,
  glyphRevealMeta,
  revealedCountAtTime,
  scaleRevealSchedule,
  type RevealSchedule,
  type WriteDir,
} from '@/lib/animation/writingReveal'
import {
  PAPER_TEXTURE_OPACITY,
  drawImageCover,
  loadHtmlImage,
  loadSvgAsImage,
  setSvgPixelSize,
} from '@/lib/export/svgRaster'

export type PreparedAnimation = {
  host: HTMLDivElement
  svg: SVGSVGElement
  glyphs: SVGElement[]
  schedule: RevealSchedule
  durationMs: number
  fps: number
  width: number
  height: number
  background: 'paper' | 'transparent'
  paperTexture: HTMLImageElement | null
  paperBaseColor: string
  canvas: HTMLCanvasElement
  ctx2d: CanvasRenderingContext2D
  serializer: XMLSerializer
  /** Cache last rasterized SVG when reveal progress is unchanged (F-04). */
  lastRevealKey?: number
  lastSvgImage?: HTMLImageElement | null
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    const err = new DOMException('Export cancelled', 'AbortError')
    throw err
  }
}

export type AnimationRenderer = {
  prepare(
    svgMarkup: string,
    options: WritingAnimationExportOptions,
  ): Promise<PreparedAnimation>
  renderFrame(prepared: PreparedAnimation, timeMs: number, signal?: AbortSignal): Promise<HTMLCanvasElement>
  dispose(prepared: PreparedAnimation): void
}

export const animationRenderer: AnimationRenderer = {
  async prepare(svgMarkup, options) {
    const host = document.createElement('div')
    host.style.cssText =
      'position:fixed;left:-10000px;top:0;width:0;height:0;overflow:hidden;pointer-events:none;opacity:0'
    host.innerHTML = svgMarkup.replace(/^<\?xml[^>]*>/, '')
    document.body.appendChild(host)

    const svg = host.querySelector('svg')
    if (!svg) {
      host.remove()
      throw new Error('SVG markup has no <svg> root')
    }

    const writeDir = (options.writeDir ?? 'rtl') as WriteDir
    const diacriticMode = options.diacriticMode ?? 'afterLetters'
    const glyphs = collectGlyphs(host, writeDir, diacriticMode)
    let schedule = buildRevealSchedule({
      glyphCount: glyphs.length,
      speed: options.speed,
      pauseBetweenLines: options.pauseBetweenLines,
      naturalPauses: options.naturalPauses,
      seed: options.seed ?? 42,
      glyphs: glyphRevealMeta(glyphs, writeDir),
      diacriticDelay: options.diacriticDelay ?? 0.3,
      letterDelay: options.letterDelay ?? 0,
      wordPause: options.wordPause ?? 1,
      linePause: options.linePause ?? 1,
      acceleration: options.acceleration ?? 0,
      naturalVariation: options.naturalVariation ?? 0.15,
    })
    const pauseBeforeMs = Math.max(0, options.pauseBeforeMs ?? 0)
    const pauseAfterMs = Math.max(0, options.pauseAfterMs ?? 0)
    // Fixed duration: compress writing window only; intro/outro stay fixed.
    if (options.durationMs != null && options.durationMs > 0) {
      const writingTarget = Math.max(1, options.durationMs - pauseBeforeMs - pauseAfterMs)
      schedule = scaleRevealSchedule(schedule, writingTarget)
      schedule = applyIntroOutroPauses(schedule, pauseBeforeMs, pauseAfterMs)
      schedule = { ...schedule, durationMs: options.durationMs }
    } else {
      schedule = applyIntroOutroPauses(schedule, pauseBeforeMs, pauseAfterMs)
    }
    const durationMs = Math.max(
      schedule.durationMs,
      1000 / Math.max(1, options.fps),
    )

    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(options.width))
    canvas.height = Math.max(1, Math.round(options.height))
    const ctx2d = canvas.getContext('2d')
    if (!ctx2d) {
      host.remove()
      throw new Error('Could not create 2D canvas context')
    }

    // Match export canvas size so vectors + paper texture stay sharp.
    svg.setAttribute('width', String(canvas.width))
    svg.setAttribute('height', String(canvas.height))

    let paperTexture: HTMLImageElement | null = null
    if (options.paperTextureUrl && options.background === 'paper') {
      try {
        paperTexture = await loadHtmlImage(options.paperTextureUrl, options.signal)
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') throw err
        // Fall back to base paper fill if texture fails to decode
        paperTexture = null
      }
    }

    applyReveal(glyphs, 0, true)

    return {
      host,
      svg,
      glyphs,
      schedule,
      durationMs,
      fps: Math.max(1, options.fps),
      width: canvas.width,
      height: canvas.height,
      background: options.background,
      paperTexture,
      paperBaseColor: options.paperBaseColor || '#ffffff',
      canvas,
      ctx2d,
      serializer: new XMLSerializer(),
      lastRevealKey: undefined,
      lastSvgImage: null,
    }
  },

  async renderFrame(prepared, timeMs, signal) {
    throwIfAborted(signal)
    const count = revealedCountAtTime(prepared.schedule, timeMs)
    // Quantize soft-fade progress so identical frames skip SVG re-decode.
    const revealKey = Math.round(count * 20)
    applyReveal(prepared.glyphs, count, true)
    let img = prepared.lastSvgImage ?? null
    if (!img || prepared.lastRevealKey !== revealKey) {
      const markup = setSvgPixelSize(
        prepared.serializer.serializeToString(prepared.svg),
        prepared.width,
        prepared.height,
      )
      img = await loadSvgAsImage(markup, signal)
      prepared.lastRevealKey = revealKey
      prepared.lastSvgImage = img
    }
    throwIfAborted(signal)
    const { ctx2d, width, height, background, paperTexture, paperBaseColor } = prepared
    if (background === 'transparent') {
      ctx2d.clearRect(0, 0, width, height)
    } else {
      ctx2d.fillStyle = paperBaseColor
      ctx2d.fillRect(0, 0, width, height)
      if (paperTexture) {
        drawImageCover(ctx2d, paperTexture, width, height, PAPER_TEXTURE_OPACITY)
      }
    }
    ctx2d.drawImage(img, 0, 0, width, height)
    return prepared.canvas
  },

  dispose(prepared) {
    applyReveal(prepared.glyphs, Infinity, false)
    prepared.lastSvgImage = null
    prepared.host.remove()
  },
}

export function totalFramesForDuration(durationMs: number, fps: number): number {
  return Math.max(1, Math.ceil((durationMs / 1000) * Math.max(1, fps)))
}
