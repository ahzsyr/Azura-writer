/**
 * Path decomposer tests — Phase D1.1
 *
 * Tests structural invariants of decomposePathToStrokes using jsdom
 * (already in project Vitest config via jsdom environment).
 *
 * Verifies:
 * - Simple path produces the expected segment structure
 * - startT=0, endT=1 on full-path decomposition
 * - Point count equals the requested steps
 * - Pressure values are in [0, 1]
 * - Empty / degenerate paths return [] safely
 */

import { describe, it, expect } from 'vitest'
import { decomposePathToStrokes } from '@/lib/animation/pathDecomposer'

// Simple straight-line path (SVG)
const STRAIGHT_LINE = 'M 0 0 L 100 0'

// A simple rectangular path
const RECT_PATH = 'M 0 0 L 100 0 L 100 100 L 0 100 Z'

describe('decomposePathToStrokes', () => {
  it('returns [] for empty path string', () => {
    expect(decomposePathToStrokes('')).toEqual([])
    expect(decomposePathToStrokes('  ')).toEqual([])
  })

  it('returns a single segment for a simple path', () => {
    const segments = decomposePathToStrokes(STRAIGHT_LINE)
    expect(segments).toHaveLength(1)
  })

  it('segment startT is 0', () => {
    const [seg] = decomposePathToStrokes(STRAIGHT_LINE)
    expect(seg.startT).toBe(0)
  })

  it('segment endT is 1', () => {
    const [seg] = decomposePathToStrokes(STRAIGHT_LINE)
    expect(seg.endT).toBe(1)
  })

  it('point count equals requested steps', () => {
    const steps = 16
    const [seg] = decomposePathToStrokes(STRAIGHT_LINE, steps)
    expect(seg.points).toHaveLength(steps)
  })

  it('default steps produces 32 points', () => {
    const [seg] = decomposePathToStrokes(STRAIGHT_LINE)
    expect(seg.points).toHaveLength(32)
  })

  it('all pressure values are in [0, 1]', () => {
    const [seg] = decomposePathToStrokes(RECT_PATH, 20)
    for (const pt of seg.points) {
      expect(pt.pressure).toBeGreaterThanOrEqual(0)
      expect(pt.pressure).toBeLessThanOrEqual(1)
    }
  })

  it('all points have numeric x and y', () => {
    const [seg] = decomposePathToStrokes(RECT_PATH, 8)
    for (const pt of seg.points) {
      expect(typeof pt.x).toBe('number')
      expect(typeof pt.y).toBe('number')
    }
  })

  it('steps < 2 are clamped to 2', () => {
    const result = decomposePathToStrokes(STRAIGHT_LINE, 1)
    expect(result[0].points).toHaveLength(2)
  })
})
