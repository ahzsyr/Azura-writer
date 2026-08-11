import { describe, expect, it } from 'vitest'
import { snapPoint } from '@/lib/guides/snapPoint'
import type { GuideLine, SelectionAabb } from '@/lib/guides'

const guide = (axis: 'x' | 'y', position: number): GuideLine => ({ axis, position, kind: 'center' })

const aabb: SelectionAabb = { left: 100, top: 50, right: 200, bottom: 150, cx: 150, cy: 100 }

describe('snapPoint', () => {
  it('snaps x when selection left edge is within threshold of guide', () => {
    const lines = [guide('x', 98)] // 2 pt away from left:100
    const result = snapPoint(0, 0, aabb, lines, 4)
    // Should snap left to 98, so dx = 98 - 100 = -2
    expect(result.xPt).toBeCloseTo(-2)
    expect(result.activeLines).toHaveLength(1)
  })

  it('snaps y when selection center is within threshold', () => {
    const lines = [guide('y', 102)] // 2 pt away from cy:100
    const result = snapPoint(0, 0, aabb, lines, 4)
    // Should snap center to 102, so dy = 102 - 100 = 2
    expect(result.yPt).toBeCloseTo(2)
    expect(result.activeLines).toHaveLength(1)
  })

  it('does not snap when beyond threshold', () => {
    const lines = [guide('x', 90)] // 10 pt away from left:100, threshold=4
    const result = snapPoint(0, 0, aabb, lines, 4)
    expect(result.xPt).toBe(0)
    expect(result.activeLines).toHaveLength(0)
  })

  it('snaps to nearest guide when multiple candidates', () => {
    const lines = [guide('x', 97), guide('x', 96)] // 3 and 4 away from left:100
    const result = snapPoint(0, 0, aabb, lines, 5)
    expect(result.xPt).toBeCloseTo(-3) // snaps to 97 (closest)
  })

  it('returns proposed coords when no guides', () => {
    const result = snapPoint(10, 20, aabb, [], 4)
    expect(result.xPt).toBe(10)
    expect(result.yPt).toBe(20)
    expect(result.activeLines).toHaveLength(0)
  })

  it('excludes self block from snapping (selection AABB already incorporates delta)', () => {
    // Snap to a block edge coinciding with own edge — but since we pass guide lines externally
    // (block targets exclude selected ids upstream), this just tests basic identity
    const lines = [guide('x', 100 + 5)] // guide 5 pt away from left
    const result = snapPoint(0, 0, aabb, lines, 4)
    // 5 > threshold(4), no snap
    expect(result.xPt).toBe(0)
  })
})
