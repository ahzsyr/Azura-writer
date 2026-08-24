import type { ShapedGlyph } from '@/lib/typography/HarfBuzz'

/**
 * A group of shaped glyphs that forms a single word (non-space run),
 * plus any separator glyphs that precede it.
 *
 * Leading spaces are attached to the *following* word so:
 * - Wrap fit includes inter-word gap width.
 * - Spaces stay on the same line as the following word when they fit.
 * - A wrapped line never starts with leading whitespace.
 */
export type WordGroup = {
  glyphs: ShapedGlyph[]
  /** Advance of word glyphs only (abs xAdvance + letterSpacing each). */
  advance: number
  /** Separator glyphs immediately before this word (spaces, etc.). */
  leadingSpaces: ShapedGlyph[]
  /** Advance of leadingSpaces (same measurement as layout placement). */
  leadingSpaceAdvance: number
}

/**
 * Classify a code point as a word separator.
 * Includes ASCII space, horizontal tab, various Unicode spaces, and zero-width space.
 */
function isWordSeparator(cp: number): boolean {
  return (
    cp === 0x0020 || // SPACE
    cp === 0x0009 || // TAB
    cp === 0x00a0 || // NO-BREAK SPACE (treat as separator for layout)
    cp === 0x200b || // ZERO WIDTH SPACE
    cp === 0x3000 || // IDEOGRAPHIC SPACE
    (cp >= 0x2000 && cp <= 0x200a) // EN QUAD … HAIR SPACE
  )
}

function glyphAdvance(g: ShapedGlyph, letterSpacing: number): number {
  return Math.abs(g.xAdvance) + letterSpacing
}

/**
 * Group a shaped glyph array into word units using the source paragraph text.
 *
 * Each `ShapedGlyph.cluster` is a UTF-16 string index into `paragraph`.
 * A glyph is a word separator if the code point at its cluster is whitespace.
 */
function groupIntoWords(
  glyphs: ShapedGlyph[],
  paragraph: string,
  letterSpacing: number,
): WordGroup[] {
  const groups: WordGroup[] = []
  let current: ShapedGlyph[] = []
  let currentAdvance = 0
  let pendingSpaces: ShapedGlyph[] = []
  let pendingSpaceAdvance = 0

  const flushWord = () => {
    if (current.length === 0) return
    groups.push({
      glyphs: current,
      advance: currentAdvance,
      leadingSpaces: pendingSpaces,
      leadingSpaceAdvance: pendingSpaceAdvance,
    })
    current = []
    currentAdvance = 0
    pendingSpaces = []
    pendingSpaceAdvance = 0
  }

  for (const g of glyphs) {
    const cp = paragraph.codePointAt(g.cluster) ?? 0
    if (isWordSeparator(cp)) {
      // Close the current word first; subsequent separators accumulate as
      // leading space for the *next* word.
      flushWord()
      pendingSpaces.push(g)
      pendingSpaceAdvance += glyphAdvance(g, letterSpacing)
    } else {
      current.push(g)
      currentAdvance += glyphAdvance(g, letterSpacing)
    }
  }
  flushWord()
  // Trailing spaces with no following word are discarded (no word to attach to).
  return groups
}

/**
 * Word-boundary-aware soft-wrap for shaped glyphs.
 *
 * Replaces the glyph-advance greedy `softWrap` in `LayoutEngine.ts`.
 * Guarantees that Arabic connected-form sequences — which HarfBuzz keeps
 * together within a single word — are never split across lines.
 *
 * Inter-word space advances are preserved:
 * - Included in the wrap fit check (`lineWidth + leadingSpace + word`).
 * - Emitted into the line before the following word when they stay together.
 * - Dropped when wrapping so a new line does not start with leading space.
 *
 * @param glyphs     Shaped glyphs for one paragraph (visual LTR order).
 * @param maxWidth   Maximum line width in font units (contentWidth / scale).
 * @param letterSpacing  Letter spacing in font units (already scaled).
 * @param paragraph  Source paragraph text — used to detect word separator clusters.
 * @returns          Array of soft-wrapped lines, each a ShapedGlyph[].
 */
export function wordAwareSoftWrap(
  glyphs: ShapedGlyph[],
  maxWidth: number,
  letterSpacing: number,
  paragraph: string,
): ShapedGlyph[][] {
  if (glyphs.length === 0) return [[]]

  const words = groupIntoWords(glyphs, paragraph, letterSpacing)
  if (words.length === 0) return [[]]

  const lines: ShapedGlyph[][] = []
  let lineGlyphs: ShapedGlyph[] = []
  let lineWidth = 0

  for (const word of words) {
    if (lineGlyphs.length === 0) {
      // First word on the line: never emit leading spaces (would indent).
      lineGlyphs.push(...word.glyphs)
      lineWidth = word.advance
      continue
    }

    const needed = word.leadingSpaceAdvance + word.advance
    if (lineWidth + needed <= maxWidth) {
      // Keep gap + word on this line so LayoutEngine places the space advance.
      lineGlyphs.push(...word.leadingSpaces, ...word.glyphs)
      lineWidth += needed
    } else {
      // Wrap before the word; drop leading spaces on the new line.
      lines.push(lineGlyphs)
      lineGlyphs = [...word.glyphs]
      lineWidth = word.advance
    }
  }

  if (lineGlyphs.length > 0) lines.push(lineGlyphs)
  return lines.length > 0 ? lines : [[]]
}
