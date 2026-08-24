/**
 * C1 — Word-aware soft wrap tests
 *
 * Verifies that wordAwareSoftWrap never breaks within a word (Arabic or Latin),
 * wraps at space boundaries, preserves inter-word space advances, and handles
 * edge cases gracefully.
 */

import { describe, it, expect } from 'vitest'
import { wordAwareSoftWrap } from '@/lib/typography/wordWrap'
import type { ShapedGlyph } from '@/lib/typography/HarfBuzz'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeGlyph(cluster: number, advance: number = 100): ShapedGlyph {
  return {
    glyphId: cluster + 1,
    cluster,
    xAdvance: advance,
    yAdvance: 0,
    xOffset: 0,
    yOffset: 0,
  }
}

/** Build a ShapedGlyph[] + paragraph string from word strings joined by spaces.
 *  Each character gets a glyph with xAdvance = glyphAdv.
 *  Space glyphs use spaceAdv (default same as glyphAdv).
 */
function makeWords(
  wordStrings: string[],
  glyphAdv: number = 100,
  spaceAdv: number = glyphAdv,
): { glyphs: ShapedGlyph[]; paragraph: string } {
  const paragraph = wordStrings.join(' ')
  const glyphs: ShapedGlyph[] = []
  let idx = 0
  for (let wi = 0; wi < wordStrings.length; wi++) {
    const word = wordStrings[wi]!
    for (let ci = 0; ci < word.length; ci++) {
      glyphs.push(makeGlyph(idx, glyphAdv))
      idx++
    }
    if (wi < wordStrings.length - 1) {
      glyphs.push(makeGlyph(idx, spaceAdv))
      idx++
    }
  }
  return { glyphs, paragraph }
}

function totalGlyphs(lines: ShapedGlyph[][]): number {
  return lines.reduce((n, l) => n + l.length, 0)
}

// ---------------------------------------------------------------------------
// Basic wrapping
// ---------------------------------------------------------------------------

describe('wordAwareSoftWrap — basic', () => {
  it('single short word fits on one line', () => {
    const { glyphs, paragraph } = makeWords(['Hello'])
    const lines = wordAwareSoftWrap(glyphs, 1000, 0, paragraph)
    expect(lines).toHaveLength(1)
    expect(lines[0]).toHaveLength(5)
  })

  it('two words that fit together stay on one line (including space glyph)', () => {
    const { glyphs, paragraph } = makeWords(['Hello', 'World'])
    // Words 500+500 + space 100 = 1100
    const lines = wordAwareSoftWrap(glyphs, 1100, 0, paragraph)
    expect(lines).toHaveLength(1)
    expect(lines[0]).toHaveLength(11) // 5 + space + 5
  })

  it('two words that do not fit together wrap at the space', () => {
    const { glyphs, paragraph } = makeWords(['Hello', 'World'])
    // maxWidth 600 < 1100; wraps after first word, space not on either line start
    const lines = wordAwareSoftWrap(glyphs, 600, 0, paragraph)
    expect(lines).toHaveLength(2)
    expect(lines[0]).toHaveLength(5) // "Hello"
    expect(lines[1]).toHaveLength(5) // "World" (no leading space)
  })

  it('three words wrap correctly across multiple lines', () => {
    const { glyphs, paragraph } = makeWords(['AA', 'BB', 'CC'])
    // Each word = 200; maxWidth = 250 → each word on its own line
    const lines = wordAwareSoftWrap(glyphs, 250, 0, paragraph)
    expect(lines).toHaveLength(3)
    for (const line of lines) expect(line).toHaveLength(2)
  })

  it('empty glyph array returns [[]]', () => {
    const lines = wordAwareSoftWrap([], 500, 0, '')
    expect(lines).toEqual([[]])
  })
})

// ---------------------------------------------------------------------------
// Inter-word space advances (P0 fix)
// ---------------------------------------------------------------------------

describe('wordAwareSoftWrap — space advances', () => {
  it('includes space advance in wrap fit check', () => {
    // Two 1-glyph words of 400 + space 100 = 900. maxWidth 850 must wrap.
    const paragraph = 'A B'
    const glyphs = [
      makeGlyph(0, 400),
      makeGlyph(1, 100), // space
      makeGlyph(2, 400),
    ]
    const lines = wordAwareSoftWrap(glyphs, 850, 0, paragraph)
    expect(lines).toHaveLength(2)
    expect(lines[0]).toHaveLength(1)
    expect(lines[1]).toHaveLength(1)
  })

  it('keeps space glyph between words on the same line', () => {
    const paragraph = 'A B'
    const glyphs = [
      makeGlyph(0, 100),
      makeGlyph(1, 50), // space advance 50
      makeGlyph(2, 100),
    ]
    const lines = wordAwareSoftWrap(glyphs, 300, 0, paragraph)
    expect(lines).toHaveLength(1)
    expect(lines[0]).toHaveLength(3)
    // Middle glyph is the space (cluster 1)
    expect(lines[0]![1]!.cluster).toBe(1)
    expect(lines[0]![1]!.xAdvance).toBe(50)
  })

  it('does not put leading space on a wrapped line', () => {
    const { glyphs, paragraph } = makeWords(['Hello', 'World'], 100, 80)
    const lines = wordAwareSoftWrap(glyphs, 500, 0, paragraph)
    expect(lines).toHaveLength(2)
    // Second line starts with 'W' cluster, not the space
    expect(lines[1]![0]!.cluster).toBe(6) // H e l l o [sp] W...
  })

  it('preserves consecutive spaces between words on the same line', () => {
    const paragraph = 'A  B'
    const glyphs: ShapedGlyph[] = [
      makeGlyph(0, 100), // A
      makeGlyph(1, 40), // space1
      makeGlyph(2, 40), // space2
      makeGlyph(3, 100), // B
    ]
    const lines = wordAwareSoftWrap(glyphs, 500, 0, paragraph)
    expect(lines).toHaveLength(1)
    expect(lines[0]).toHaveLength(4)
    expect(totalGlyphs(lines)).toBe(4)
  })

  it('two words with large space still wrap when gap pushes over maxWidth', () => {
    // Word advances 200+200, space 150 → need 550. maxWidth 500 → wrap.
    const paragraph = 'AB CD'
    const glyphs = [
      makeGlyph(0, 100),
      makeGlyph(1, 100),
      makeGlyph(2, 150), // space
      makeGlyph(3, 100),
      makeGlyph(4, 100),
    ]
    const lines = wordAwareSoftWrap(glyphs, 500, 0, paragraph)
    expect(lines).toHaveLength(2)
    expect(lines[0]).toHaveLength(2)
    expect(lines[1]).toHaveLength(2)
  })
})

// ---------------------------------------------------------------------------
// Arabic word invariant: never break within a word
// ---------------------------------------------------------------------------

describe('wordAwareSoftWrap — Arabic word invariant', () => {
  it('Arabic word (4 connected glyphs) never breaks mid-word', () => {
    const paragraph = 'يكتب محمد'
    const glyphs: ShapedGlyph[] = [
      makeGlyph(0, 200),
      makeGlyph(1, 200),
      makeGlyph(2, 200),
      makeGlyph(3, 200),
      makeGlyph(4, 200), // space
      makeGlyph(5, 200),
      makeGlyph(6, 200),
      makeGlyph(7, 200),
      makeGlyph(8, 200),
    ]
    // One word = 800; with space 200 + second word = 1800. maxWidth 900 wraps.
    const lines = wordAwareSoftWrap(glyphs, 900, 0, paragraph)
    for (const line of lines) {
      expect(line.length === 4 || line.length === 0).toBe(true)
    }
    expect(lines.length).toBe(2)
  })

  it('single Arabic word wider than maxWidth goes on its own line', () => {
    const paragraph = 'الاستحالة'
    const glyphs = Array.from({ length: 9 }, (_, i) => makeGlyph(i, 100))
    const lines = wordAwareSoftWrap(glyphs, 500, 0, paragraph)
    expect(lines).toHaveLength(1)
    expect(lines[0]).toHaveLength(9)
  })

  it('letter spacing is included in word advance measurement', () => {
    const { glyphs, paragraph } = makeWords(['AB', 'CD'])
    // Each word: 2 × (100+50) = 300; space: 100+50 = 150; total 750.
    // maxWidth 350 → wrap (300+150+300 > 350)
    const lines = wordAwareSoftWrap(glyphs, 350, 50, paragraph)
    expect(lines).toHaveLength(2)
    expect(lines[0]).toHaveLength(2)
    expect(lines[1]).toHaveLength(2)
  })
})

// ---------------------------------------------------------------------------
// Edge cases
// ---------------------------------------------------------------------------

describe('wordAwareSoftWrap — edge cases', () => {
  it('paragraph with only spaces produces [[]]', () => {
    const paragraph = '   '
    const glyphs = [makeGlyph(0), makeGlyph(1), makeGlyph(2)]
    const lines = wordAwareSoftWrap(glyphs, 500, 0, paragraph)
    expect(lines).toEqual([[]])
  })

  it('no-break space (U+00A0) is treated as a word separator', () => {
    const paragraph = 'A\u00a0B'
    const glyphs: ShapedGlyph[] = [
      makeGlyph(0, 100),
      makeGlyph(1, 100),
      makeGlyph(2, 100),
    ]
    const lines = wordAwareSoftWrap(glyphs, 150, 0, paragraph)
    expect(lines.length).toBeGreaterThanOrEqual(1)
    // Wrapped: A alone, B alone (NBSP not on second line)
    expect(totalGlyphs(lines)).toBe(2)
  })
})
