/**
 * C3 — Arabic cluster grouping and ligature-aware motion tests.
 */

import { describe, it, expect } from 'vitest'
import { detectWordGroups, alignLigatureMotion, type ArabicWordGroup } from '@/lib/typography/arabicClusters'
import type { GlyphGeometry } from '@/types/SceneGraph'
import { pt } from '@/lib/units'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeGlyph(id: string, cluster: number, y: number = 0): GlyphGeometry {
  return {
    id,
    kind: 'glyph',
    glyphId: cluster + 1,
    cluster,
    path: '',
    transform: { a: 1, b: 0, c: 0, d: 1, e: 0, f: y },
    bounds: { x: pt(0), y: pt(0), width: pt(10), height: pt(10) },
  }
}

// ---------------------------------------------------------------------------
// detectWordGroups
// ---------------------------------------------------------------------------

describe('detectWordGroups — group detection', () => {
  it('single Arabic word → one group marked isArabicWord:true', () => {
    const paragraph = 'كتب'
    const glyphs = [makeGlyph('g0', 0), makeGlyph('g1', 2), makeGlyph('g2', 4)]
    const groups = detectWordGroups(glyphs, paragraph)
    expect(groups).toHaveLength(1)
    expect(groups[0].isArabicWord).toBe(true)
    expect(groups[0].glyphIndices).toEqual([0, 1, 2])
  })

  it('two Arabic words separated by space → two groups', () => {
    const paragraph = 'أهلا وسهلا'
    // clusters: أ=0, ه=2, ل=4, ا=6, space=8, و=9, س=11, ه=13, ل=15, ا=17
    // (Arabic chars are 2 bytes each in JS)
    const glyphs = [
      makeGlyph('g0', 0), makeGlyph('g1', 2), makeGlyph('g2', 4), makeGlyph('g3', 6), // أهلا
      makeGlyph('gsp', 8), // space
      makeGlyph('g4', 9), makeGlyph('g5', 11), makeGlyph('g6', 13), makeGlyph('g7', 15), makeGlyph('g8', 17), // وسهلا
    ]
    const groups = detectWordGroups(glyphs, paragraph)
    expect(groups).toHaveLength(2)
    expect(groups[0].isArabicWord).toBe(true)
    expect(groups[1].isArabicWord).toBe(true)
    // Space glyph (index 4) must NOT appear in any group
    const allIndices = groups.flatMap((g) => g.glyphIndices)
    expect(allIndices).not.toContain(4)
  })

  it('Latin word → group marked isArabicWord:false', () => {
    const paragraph = 'Hello'
    const glyphs = [
      makeGlyph('a', 0), makeGlyph('b', 1), makeGlyph('c', 2), makeGlyph('d', 3), makeGlyph('e', 4),
    ]
    const groups = detectWordGroups(glyphs, paragraph)
    expect(groups).toHaveLength(1)
    expect(groups[0].isArabicWord).toBe(false)
  })

  it('empty glyph array → []', () => {
    expect(detectWordGroups([], 'test')).toEqual([])
  })

  it('all space glyphs → []', () => {
    const paragraph = '   '
    const glyphs = [makeGlyph('s1', 0), makeGlyph('s2', 1), makeGlyph('s3', 2)]
    expect(detectWordGroups(glyphs, paragraph)).toEqual([])
  })

  it('mixed Arabic + Latin: "Hello مرحبا" → two groups', () => {
    const paragraph = 'Hello مرحبا'
    // H=0,e=1,l=2,l=3,o=4, space=5, م=6,ر=8,ح=10,ب=12,ا=14
    const glyphs = [
      makeGlyph('H', 0), makeGlyph('e', 1), makeGlyph('l', 2), makeGlyph('l', 3), makeGlyph('o', 4), // Hello
      makeGlyph('sp', 5), // space
      makeGlyph('m', 6), makeGlyph('r', 8), makeGlyph('h', 10), makeGlyph('b', 12), makeGlyph('a2', 14), // مرحبا
    ]
    const groups = detectWordGroups(glyphs, paragraph)
    expect(groups).toHaveLength(2)
    expect(groups[0].isArabicWord).toBe(false) // Hello
    expect(groups[1].isArabicWord).toBe(true)  // مرحبا
  })
})

// ---------------------------------------------------------------------------
// alignLigatureMotion
// ---------------------------------------------------------------------------

describe('alignLigatureMotion — within-word drift correction', () => {
  it('non-mutating: returns new array, does not mutate input', () => {
    const paragraph = 'كتب'
    const src = [makeGlyph('g0', 0, 0), makeGlyph('g1', 2, 0), makeGlyph('g2', 4, 0)]
    const motion = [makeGlyph('g0', 0, 5), makeGlyph('g1', 2, 8), makeGlyph('g2', 4, 3)]
    const groups = detectWordGroups(src, paragraph)
    const result = alignLigatureMotion(motion, src, groups)
    // Original motion unchanged
    expect(motion[0].transform.f).toBe(5)
    expect(motion[1].transform.f).toBe(8)
    expect(result).not.toBe(motion)
  })

  it('Arabic word group: all glyphs snapped to anchor y-delta', () => {
    const paragraph = 'كتب' // 3-letter word, no spaces
    // Source glyphs all at y=0
    const src = [makeGlyph('g0', 0, 0), makeGlyph('g1', 2, 0), makeGlyph('g2', 4, 0)]
    // Motion: anchor moved +5 in y; others moved differently
    const motion = [makeGlyph('g0', 0, 5), makeGlyph('g1', 2, 8), makeGlyph('g2', 4, 3)]
    const groups = detectWordGroups(src, paragraph)
    const result = alignLigatureMotion(motion, src, groups)

    // All group members should match anchor delta (+5)
    expect(result[0].transform.f).toBe(5) // anchor: unchanged
    expect(result[1].transform.f).toBe(5) // snapped from 8 → 5
    expect(result[2].transform.f).toBe(5) // snapped from 3 → 5
  })

  it('Latin word group: passed through unchanged', () => {
    const paragraph = 'Hi'
    const src = [makeGlyph('H', 0, 0), makeGlyph('i', 1, 0)]
    const motion = [makeGlyph('H', 0, 4), makeGlyph('i', 1, 7)]
    const groups = detectWordGroups(src, paragraph)
    const result = alignLigatureMotion(motion, src, groups)
    // Latin group is isArabicWord:false — no alignment applied
    expect(result[0].transform.f).toBe(4)
    expect(result[1].transform.f).toBe(7)
  })

  it('single-glyph Arabic group: not modified (nothing to align)', () => {
    const paragraph = 'و' // single Arabic letter
    const src = [makeGlyph('g0', 0, 0)]
    const motion = [makeGlyph('g0', 0, 6)]
    const groups = detectWordGroups(src, paragraph)
    const result = alignLigatureMotion(motion, src, groups)
    expect(result[0].transform.f).toBe(6) // unchanged
  })

  it('two Arabic words: each word aligned independently', () => {
    const paragraph = 'أ ب' // two single-letter words separated by space
    // clusters: أ=0, space=2, ب=3
    const src = [makeGlyph('a', 0, 0), makeGlyph('sp', 2, 0), makeGlyph('b', 3, 0)]
    const motion = [makeGlyph('a', 0, 10), makeGlyph('sp', 2, 0), makeGlyph('b', 3, 7)]
    const groups = detectWordGroups(src, paragraph)
    const result = alignLigatureMotion(motion, src, groups)
    // Each single-letter word is its own group — no alignment needed
    expect(result[0].transform.f).toBe(10)
    expect(result[2].transform.f).toBe(7)
  })

  it('empty groups array: result equals motion (no-op)', () => {
    const src = [makeGlyph('g0', 0, 0)]
    const motion = [makeGlyph('g0', 0, 9)]
    const result = alignLigatureMotion(motion, src, [])
    expect(result[0].transform.f).toBe(9)
  })
})
