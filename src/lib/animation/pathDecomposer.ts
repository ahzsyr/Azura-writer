/**
 * Path decomposer — Phase D1.1
 *
 * Decomposes an SVG path `d` string into stroke segments by sampling along
 * the path using SVGPathElement DOM APIs.
 *
 * Runs in a browser context (or jsdom in Vitest).
 * The segments are ordered in writing order and cover the full path length.
 */

export type StrokePoint = {
  x: number
  y: number
  /** Normalised pressure at this point (0..1). Derived from curvature — higher
   *  curvature implies slower strokes and higher ink pressure. */
  pressure: number
}

export type StrokeSegment = {
  points: StrokePoint[]
  /** 0..1 — fraction of the glyph's total path length where this segment starts. */
  startT: number
  /** 0..1 — fraction of the glyph's total path length where this segment ends. */
  endT: number
}

// ---------------------------------------------------------------------------
// decomposePathToStrokes
// ---------------------------------------------------------------------------

/**
 * Decompose an SVG path `d` string into stroke segments.
 *
 * Uses `SVGPathElement.getTotalLength()` + `getPointAtLength()` sampling.
 * Each returned segment covers an equal fraction of the total path length.
 *
 * @param d     SVG path data string (from glyph outline)
 * @param steps Number of sample points per segment (default 32; use 8 for draft quality)
 * @returns     Stroke segments covering the full path in order
 */
export function decomposePathToStrokes(
  d: string,
  steps: number = 32,
): StrokeSegment[] {
  if (!d || d.trim() === '') return []
  if (steps < 2) steps = 2

  const path = createSvgPath(d)
  if (!path) return []

  const totalLength = path.getTotalLength()
  if (totalLength === 0) return []

  const clampedSteps = Math.max(2, steps)
  const points: StrokePoint[] = []

  for (let i = 0; i < clampedSteps; i++) {
    const t = i / (clampedSteps - 1)
    const len = t * totalLength
    const pt = path.getPointAtLength(len)

    // Estimate curvature via finite difference for pressure.
    const pressure = estimatePressure(path, totalLength, t, clampedSteps)
    points.push({ x: pt.x, y: pt.y, pressure })
  }

  // Return as a single segment covering the full path.
  // Callers that need sub-glyph segments can split by T thresholds.
  return [
    {
      points,
      startT: 0,
      endT: 1,
    },
  ]
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function createSvgPath(d: string): SVGPathElement | null {
  try {
    if (typeof document === 'undefined') return null
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    el.setAttribute('d', d)
    return el
  } catch {
    return null
  }
}

/**
 * Estimate ink pressure at position `t` (0..1) by approximating curvature
 * via second-order finite differences. Higher curvature → slower stroke →
 * more pressure/ink deposit. Result is clamped to [0.3, 1.0].
 */
function estimatePressure(
  path: SVGPathElement,
  totalLength: number,
  t: number,
  steps: number,
): number {
  const dt = 1 / Math.max(steps - 1, 1)
  const tPrev = Math.max(0, t - dt)
  const tNext = Math.min(1, t + dt)

  const p0 = path.getPointAtLength(tPrev * totalLength)
  const p1 = path.getPointAtLength(t * totalLength)
  const p2 = path.getPointAtLength(tNext * totalLength)

  // Second derivative (curvature proxy)
  const ddx = p2.x - 2 * p1.x + p0.x
  const ddy = p2.y - 2 * p1.y + p0.y
  const curvature = Math.sqrt(ddx * ddx + ddy * ddy)

  // Map curvature → pressure; scale is empirical
  const raw = 0.5 + curvature * 0.08
  return Math.max(0.3, Math.min(1.0, raw))
}
