/**
 * Pressure model tests — Phase D2.1
 *
 * Verifies:
 * - First glyph of an Arabic word receives pressure < 1.0 (pen-lift drop)
 * - Subsequent glyphs within the same Arabic word recover toward 1.0
 * - Latin word groups are unaffected (all 1.0)
 * - Empty groups → empty map
 * - wordStartDrop=0 → all multipliers = 1.0 (no lift simulation)
 */

import { describe, it, expect } from 'vitest'
import {
  wordBoundaryPressureScale,
  DEFAULT_PEN_LIFT,
  type PenLiftConfig,
} from '@/lib/motion/pressureModel'
import type { ArabicWordGroup } from '@/lib/typography/arabicClusters'

// Fixture: one Arabic word with 4 glyphs (indices 0–3), one Latin word (4–6)
const FIXTURE_GROUPS: ArabicWordGroup[] = [
  { glyphIndices: [0, 1, 2, 3], isArabicWord: true },
  { glyphIndices: [4, 5, 6],    isArabicWord: false },
]

describe('wordBoundaryPressureScale', () => {
  it('returns an empty map for empty groups', () => {
    const map = wordBoundaryPressureScale([], DEFAULT_PEN_LIFT)
    expect(map.size).toBe(0)
  })

  it('first glyph of an Arabic word has pressure < 1.0', () => {
    const map = wordBoundaryPressureScale(FIXTURE_GROUPS, DEFAULT_PEN_LIFT)
    const firstGlyphScale = map.get(0)
    expect(firstGlyphScale).toBeDefined()
    expect(firstGlyphScale!).toBeLessThan(1.0)
  })

  it('first glyph pressure = 1 - wordStartDrop', () => {
    const config: PenLiftConfig = { wordStartDrop: 0.35, recoveryGlyphs: 2 }
    const map = wordBoundaryPressureScale(FIXTURE_GROUPS, config)
    expect(map.get(0)).toBeCloseTo(1 - 0.35, 5)
  })

  it('glyphs after recovery window are at 1.0', () => {
    const config: PenLiftConfig = { wordStartDrop: 0.5, recoveryGlyphs: 2 }
    const map = wordBoundaryPressureScale(FIXTURE_GROUPS, config)
    // glyph index 3 is beyond recoveryGlyphs=2, should be 1.0
    expect(map.get(3)).toBeCloseTo(1.0, 5)
  })

  it('intermediate glyph is between min and 1.0 (recovery in progress)', () => {
    const config: PenLiftConfig = { wordStartDrop: 0.5, recoveryGlyphs: 2 }
    const map = wordBoundaryPressureScale(FIXTURE_GROUPS, config)
    const g1 = map.get(1)!
    expect(g1).toBeGreaterThan(1 - 0.5)
    expect(g1).toBeLessThanOrEqual(1.0)
  })

  it('Latin words are not in the map (unmodified, defaults to 1.0)', () => {
    const map = wordBoundaryPressureScale(FIXTURE_GROUPS, DEFAULT_PEN_LIFT)
    // Latin indices 4,5,6 should not have entries in the map
    expect(map.has(4)).toBe(false)
    expect(map.has(5)).toBe(false)
    expect(map.has(6)).toBe(false)
  })

  it('wordStartDrop=0 yields all 1.0 (no pen-lift effect)', () => {
    const config: PenLiftConfig = { wordStartDrop: 0, recoveryGlyphs: 0 }
    const map = wordBoundaryPressureScale(FIXTURE_GROUPS, config)
    for (const [, v] of map) {
      expect(v).toBeCloseTo(1.0, 5)
    }
  })

  it('multiple Arabic word groups each get a drop on their first glyph', () => {
    const groups: ArabicWordGroup[] = [
      { glyphIndices: [0, 1], isArabicWord: true },
      { glyphIndices: [2, 3], isArabicWord: true },
    ]
    const config: PenLiftConfig = { wordStartDrop: 0.4, recoveryGlyphs: 1 }
    const map = wordBoundaryPressureScale(groups, config)
    expect(map.get(0)!).toBeCloseTo(0.6, 5)
    expect(map.get(2)!).toBeCloseTo(0.6, 5)
  })
})
