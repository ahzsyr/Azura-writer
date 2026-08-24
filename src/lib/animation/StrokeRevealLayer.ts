/**
 * StrokeRevealLayer — Phase D1.2
 *
 * Compositing strategy: runs after AnimationRenderer.renderFrame() to overlay
 * stroke-path drawing on the base clip-reveal canvas. This leaves the frozen
 * AnimationRenderer untouched.
 *
 * Usage:
 *   1. Once per animation: call `prepare(svgMarkup, width, height)`.
 *   2. Each frame: call `compositeFrame(baseCanvas, prepared, timeMs, totalDurationMs)`.
 *   3. When done: call `dispose(prepared)` to release any retained resources.
 */

import { decomposePathToStrokes, type StrokeSegment } from '@/lib/animation/pathDecomposer'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type PreparedStrokeLayer = {
  /** Per-glyph decomposed stroke segments, keyed by glyph DOM data-glyph-index. */
  glyphStrokes: Map<number, StrokeSegment[]>
  /** Total stroke length across all glyphs (for timing). */
  totalLength: number
  /** Canvas dimensions, matching AnimationRenderer output. */
  width: number
  height: number
}

export type StrokeRevealLayer = {
  /**
   * Prepare stroke data from SVG markup output of SvgRenderer.
   * Parses [data-ink-glyph="1"] elements to extract path data and decompose
   * into StrokeSegments.
   */
  prepare(svgMarkup: string, width: number, height: number): PreparedStrokeLayer

  /**
   * Composite stroke-path animation onto a base canvas frame.
   * The base canvas comes from AnimationRenderer.renderFrame().
   * Returns a new canvas with stroke paths drawn on top.
   */
  compositeFrame(
    baseCanvas: HTMLCanvasElement,
    prepared: PreparedStrokeLayer,
    timeMs: number,
    totalDurationMs: number,
  ): HTMLCanvasElement

  dispose(prepared: PreparedStrokeLayer): void
}

// ---------------------------------------------------------------------------
// Implementation
// ---------------------------------------------------------------------------

const DECOMPOSE_STEPS_HIGH = 32
const DECOMPOSE_STEPS_DRAFT = 8

function parseSvgGlyphs(
  svgMarkup: string,
  steps: number,
): { glyphStrokes: Map<number, StrokeSegment[]>; totalLength: number } {
  const glyphStrokes = new Map<number, StrokeSegment[]>()
  let totalLength = 0

  if (typeof document === 'undefined') {
    return { glyphStrokes, totalLength }
  }

  const container = document.createElement('div')
  container.innerHTML = svgMarkup

  // SvgRenderer stamps data-ink-glyph="1" and data-glyph-index on each glyph element.
  const glyphEls = container.querySelectorAll('[data-ink-glyph="1"]')

  glyphEls.forEach((el) => {
    // Skip raster/SVG photo signatures — stroking their fill contours draws
    // "lines around the signature" during video export.
    if (el.getAttribute('data-stroke-reveal') === '0') return
    if (el.hasAttribute('data-ink-image')) return
    if (el.closest('[data-block-type="signature"]')) return

    const indexAttr = el.getAttribute('data-glyph-index')
    if (indexAttr === null) return
    const glyphIndex = parseInt(indexAttr, 10)
    if (isNaN(glyphIndex)) return

    // Find path element within the glyph group (could be <path> or a child)
    const pathEl = el.tagName.toLowerCase() === 'path'
      ? (el as SVGPathElement)
      : el.querySelector('path')

    if (!pathEl) return
    const d = pathEl.getAttribute('d') ?? ''
    if (!d) return

    const segments = decomposePathToStrokes(d, steps)
    glyphStrokes.set(glyphIndex, segments)

    // Accumulate total length (first segment covers full glyph path)
    if (segments.length > 0 && segments[0].points.length >= 2) {
      const pts = segments[0].points
      let glyphLen = 0
      for (let i = 1; i < pts.length; i++) {
        const dx = pts[i].x - pts[i - 1].x
        const dy = pts[i].y - pts[i - 1].y
        glyphLen += Math.sqrt(dx * dx + dy * dy)
      }
      totalLength += glyphLen
    }
  })

  container.innerHTML = ''
  return { glyphStrokes, totalLength }
}

export const strokeRevealLayer: StrokeRevealLayer = {
  prepare(svgMarkup: string, width: number, height: number): PreparedStrokeLayer {
    const { glyphStrokes, totalLength } = parseSvgGlyphs(
      svgMarkup,
      DECOMPOSE_STEPS_HIGH,
    )
    return { glyphStrokes, totalLength, width, height }
  },

  compositeFrame(
    baseCanvas: HTMLCanvasElement,
    prepared: PreparedStrokeLayer,
    timeMs: number,
    totalDurationMs: number,
  ): HTMLCanvasElement {
    const { glyphStrokes, totalLength, width, height } = prepared

    // Reuse one offscreen canvas across frames — Safari kills tabs that allocate
    // a new full-size canvas per animation frame.
    const canvas = acquireCompositeCanvas(width, height)
    const ctx = canvas.getContext('2d')
    if (!ctx) return baseCanvas

    ctx.clearRect(0, 0, width, height)
    // Copy the base clip-reveal frame
    ctx.drawImage(baseCanvas, 0, 0)

    if (glyphStrokes.size === 0 || totalDurationMs <= 0) return canvas

    const progress = Math.max(0, Math.min(1, timeMs / totalDurationMs))
    const revealedLength = progress * totalLength

    let consumed = 0
    const sortedIndices = [...glyphStrokes.keys()].sort((a, b) => a - b)

    for (const glyphIndex of sortedIndices) {
      const segments = glyphStrokes.get(glyphIndex)!

      // Compute this glyph's approximate path length
      let glyphLen = 0
      for (const seg of segments) {
        const pts = seg.points
        for (let i = 1; i < pts.length; i++) {
          const dx = pts[i].x - pts[i - 1].x
          const dy = pts[i].y - pts[i - 1].y
          glyphLen += Math.sqrt(dx * dx + dy * dy)
        }
      }

      if (consumed >= revealedLength) break
      const glyphReveal = Math.min(1, (revealedLength - consumed) / Math.max(glyphLen, 0.001))
      consumed += glyphLen

      drawGlyphStroke(ctx, segments, glyphReveal)
    }

    return canvas
  },

  dispose(prepared: PreparedStrokeLayer): void {
    prepared.glyphStrokes.clear()
    releaseCompositeCanvas()
  },
}

// ---------------------------------------------------------------------------
// Shared composite canvas (one allocation for the export session)
// ---------------------------------------------------------------------------

let compositeCanvas: HTMLCanvasElement | null = null

function acquireCompositeCanvas(width: number, height: number): HTMLCanvasElement {
  if (
    typeof document !== 'undefined' &&
    (!compositeCanvas || compositeCanvas.width !== width || compositeCanvas.height !== height)
  ) {
    compositeCanvas = document.createElement('canvas')
    compositeCanvas.width = width
    compositeCanvas.height = height
  }
  // Fallback for non-DOM (tests): always create.
  if (!compositeCanvas) {
    const c = { width, height } as HTMLCanvasElement
    return c
  }
  return compositeCanvas
}

function releaseCompositeCanvas(): void {
  if (compositeCanvas) {
    compositeCanvas.width = 0
    compositeCanvas.height = 0
    compositeCanvas = null
  }
}

// ---------------------------------------------------------------------------
// Internal drawing helpers
// ---------------------------------------------------------------------------

function drawGlyphStroke(
  ctx: CanvasRenderingContext2D,
  segments: StrokeSegment[],
  revealFraction: number,
): void {
  if (revealFraction <= 0) return

  for (const seg of segments) {
    const pts = seg.points
    if (pts.length < 2) continue

    const endIdx = Math.max(1, Math.floor(revealFraction * (pts.length - 1)))

    ctx.beginPath()
    ctx.moveTo(pts[0].x, pts[0].y)

    for (let i = 1; i <= endIdx; i++) {
      const pt = pts[i]
      // Vary line width slightly with pressure to simulate ink load
      ctx.lineWidth = Math.max(0.5, 1.5 * pt.pressure)
      ctx.lineTo(pt.x, pt.y)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(pt.x, pt.y)
    }
  }
}
