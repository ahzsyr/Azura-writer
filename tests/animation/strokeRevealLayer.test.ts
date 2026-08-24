/**
 * StrokeRevealLayer tests — Phase D1.2
 *
 * Tests using jsdom (already configured in vitest.config).
 *
 * Verifies:
 * - prepare() extracts correct glyph count from SVG fixture with data-ink-glyph
 * - compositeFrame() returns a canvas with correct dimensions
 * - dispose() is a no-op (does not throw)
 * - compositeFrame() at t=0 and t=totalDuration both succeed
 */

import { describe, it, expect } from 'vitest'
import { strokeRevealLayer } from '@/lib/animation/StrokeRevealLayer'

// Minimal SVG fixture with two ink glyphs (data-ink-glyph="1")
const SVG_WITH_GLYPHS = `
<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100">
  <g data-ink-glyph="1" data-glyph-index="0">
    <path d="M 10 10 L 50 10 L 50 50 L 10 50 Z" />
  </g>
  <g data-ink-glyph="1" data-glyph-index="1">
    <path d="M 60 10 L 100 10 L 100 50 L 60 50 Z" />
  </g>
</svg>
`

const SVG_WITHOUT_GLYPHS = `
<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100">
  <rect x="0" y="0" width="200" height="100" fill="#f0f0f0" />
</svg>
`

const SVG_SIGNATURE_PATHS = `
<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100">
  <g data-block-type="signature" data-block-id="sig-1">
    <path d="M 10 10 L 50 10 L 50 50 L 10 50 Z" data-ink-glyph="1" data-glyph-index="0" data-stroke-reveal="0" class="ink-glyph"/>
    <path d="M 60 10 L 100 10 L 100 50 L 60 50 Z" data-ink-glyph="1" data-glyph-index="1" data-stroke-reveal="0" class="ink-glyph"/>
  </g>
</svg>
`

const WIDTH = 200
const HEIGHT = 100

function makeCanvas(width = WIDTH, height = HEIGHT): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

describe('strokeRevealLayer.prepare', () => {
  it('returns a PreparedStrokeLayer with the correct dimensions', () => {
    const prepared = strokeRevealLayer.prepare(SVG_WITH_GLYPHS, WIDTH, HEIGHT)
    expect(prepared.width).toBe(WIDTH)
    expect(prepared.height).toBe(HEIGHT)
  })

  it('extracts the correct number of ink glyphs', () => {
    const prepared = strokeRevealLayer.prepare(SVG_WITH_GLYPHS, WIDTH, HEIGHT)
    expect(prepared.glyphStrokes.size).toBe(2)
    expect(prepared.glyphStrokes.has(0)).toBe(true)
    expect(prepared.glyphStrokes.has(1)).toBe(true)
  })

  it('returns 0 glyphs when SVG has no data-ink-glyph elements', () => {
    const prepared = strokeRevealLayer.prepare(SVG_WITHOUT_GLYPHS, WIDTH, HEIGHT)
    expect(prepared.glyphStrokes.size).toBe(0)
  })

  it('totalLength is a non-negative number', () => {
    const prepared = strokeRevealLayer.prepare(SVG_WITH_GLYPHS, WIDTH, HEIGHT)
    expect(prepared.totalLength).toBeGreaterThanOrEqual(0)
  })

  it('skips signature SVG paths (no stroke-outline on video export)', () => {
    const prepared = strokeRevealLayer.prepare(SVG_SIGNATURE_PATHS, WIDTH, HEIGHT)
    expect(prepared.glyphStrokes.size).toBe(0)
    expect(prepared.totalLength).toBe(0)
  })
})

describe('strokeRevealLayer.compositeFrame', () => {
  it('returns a canvas with the correct dimensions', () => {
    const prepared = strokeRevealLayer.prepare(SVG_WITH_GLYPHS, WIDTH, HEIGHT)
    const base = makeCanvas()
    const result = strokeRevealLayer.compositeFrame(base, prepared, 500, 1000)
    expect(result.width).toBe(WIDTH)
    expect(result.height).toBe(HEIGHT)
  })

  it('succeeds at t=0 (beginning of animation)', () => {
    const prepared = strokeRevealLayer.prepare(SVG_WITH_GLYPHS, WIDTH, HEIGHT)
    const base = makeCanvas()
    expect(() => strokeRevealLayer.compositeFrame(base, prepared, 0, 1000)).not.toThrow()
  })

  it('succeeds at t=totalDuration (end of animation)', () => {
    const prepared = strokeRevealLayer.prepare(SVG_WITH_GLYPHS, WIDTH, HEIGHT)
    const base = makeCanvas()
    expect(() => strokeRevealLayer.compositeFrame(base, prepared, 1000, 1000)).not.toThrow()
  })

  it('returns the base canvas when no glyphs are prepared', () => {
    const prepared = strokeRevealLayer.prepare(SVG_WITHOUT_GLYPHS, WIDTH, HEIGHT)
    const base = makeCanvas()
    const result = strokeRevealLayer.compositeFrame(base, prepared, 500, 1000)
    // With no glyphs, compositeFrame copies base → result dimensions match
    expect(result.width).toBe(WIDTH)
    expect(result.height).toBe(HEIGHT)
  })
})

describe('strokeRevealLayer.dispose', () => {
  it('does not throw', () => {
    const prepared = strokeRevealLayer.prepare(SVG_WITH_GLYPHS, WIDTH, HEIGHT)
    expect(() => strokeRevealLayer.dispose(prepared)).not.toThrow()
  })
})
