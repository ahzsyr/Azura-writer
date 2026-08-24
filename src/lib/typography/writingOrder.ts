/**
 * Writing-order model formalization — Phase C3.
 *
 * Defines the five-stage pipeline from logical text to animation sequence
 * and provides `computeWritingIndices` which assigns each glyph the order
 * in which a pen would physically trace it.
 *
 * ## The five stages
 *
 * 1. **Logical**      — code points in the order the author typed them
 *                        (Unicode string index order).
 * 2. **Bidi-shaped**  — after HarfBuzz shaping: contextual Arabic forms,
 *                        ligatures, mark positioning. Still one glyph array
 *                        per script run.
 * 3. **Visual**       — runs placed on lines in reading order (RTL line:
 *                        rightmost run first; LTR line: leftmost run first).
 *                        Glyphs within a RTL run are stored left→right after
 *                        `toVisualLtrOrder` so the placer can iterate forward.
 * 4. **Writing**      — the order a pen would trace each glyph.
 *                        Within a RTL run: right-to-left (= reverse visual).
 *                        Within a LTR run: left-to-right (= visual order).
 *                        Cross-run: follows the paragraph base direction.
 * 5. **Animation**    — timing sequence fed to `AnimationRenderer` (frozen).
 *                        Currently driven by glyph array index + `writeDir`
 *                        on `SceneInkGroup`; will use writing indices in Phase D.
 *
 * ## Usage
 *
 * `computeWritingIndices` returns a `Map<glyphId, writingIndex>` suitable for:
 * - Re-ordering `GlyphGeometry[]` before passing to `applyWritingMotion` so
 *   the motion "progression" variable (`i / n`) follows writing order.
 * - Future `AnimationRenderer` integration (Phase D).
 */

import type { PositionedGlyph } from '@/lib/typography/LayoutEngine'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/**
 * Named stages in the text rendering pipeline.
 * Documenting which stage a data structure represents prevents mixing
 * logical-order and visual-order glyph arrays.
 */
export type WritingStage = 'logical' | 'bidi-shaped' | 'visual' | 'writing' | 'animation'

// ---------------------------------------------------------------------------
// computeWritingIndices
// ---------------------------------------------------------------------------

/**
 * Assign a writing-order index to each glyph given their positioned layout.
 *
 * The writing index is the position in the sequence a pen would trace each
 * glyph when handwriting the text:
 *
 * - For glyphs from an **RTL run** (`runDirection === 'rtl'`): glyphs are
 *   stored in visual LTR order (leftmost first), but writing proceeds from
 *   right to left. The writing index therefore reverses the visual order
 *   within each RTL run on a given line.
 *
 * - For glyphs from an **LTR run** (`runDirection === 'ltr'`): visual order
 *   equals writing order — no reversal needed.
 *
 * - **Cross-line ordering**: glyphs on earlier lines get lower indices than
 *   glyphs on later lines, regardless of direction.
 *
 * - **Cross-run ordering within a line**: runs are processed in the order
 *   they appear in the positioned glyph array (which already reflects
 *   visual placement order from C2 layout integration).
 *
 * @param glyphs  Positioned glyphs (visual order), with `runDirection` set
 *                by the C2 LayoutEngine integration. Glyphs with no
 *                `runDirection` default to the paragraph's primary direction.
 * @returns       Map from glyph id (string) to 0-based writing index.
 *                Ties are broken by glyph array position.
 */
export function computeWritingIndices(
  glyphs: PositionedGlyph[],
): Map<string, number> {
  if (glyphs.length === 0) return new Map()

  // Group glyphs by (lineIndex, paragraphIndex) to process line-by-line.
  type GlyphWithOriginalIdx = PositionedGlyph & { originalIdx: number }
  const byLine = new Map<string, GlyphWithOriginalIdx[]>()

  for (let i = 0; i < glyphs.length; i++) {
    const g = glyphs[i]
    const key = `${g.paragraphIndex}:${g.lineIndex}`
    if (!byLine.has(key)) byLine.set(key, [])
    byLine.get(key)!.push({ ...g, originalIdx: i })
  }

  // Sort lines by (paragraphIndex ASC, lineIndex ASC) — top-to-bottom reading order.
  const sortedLineKeys = [...byLine.keys()].sort((a, b) => {
    const [ap, al] = a.split(':').map(Number)
    const [bp, bl] = b.split(':').map(Number)
    return ap !== bp ? ap - bp : al - bl
  })

  const result = new Map<string, number>()
  let writingIdx = 0

  for (const lineKey of sortedLineKeys) {
    const lineGlyphs = byLine.get(lineKey)!

    // Split the line into contiguous runs by runDirection.
    // We process them in array order (visual placement order from C2).
    type RunSegment = { dir: 'rtl' | 'ltr'; glyphs: GlyphWithOriginalIdx[] }
    const segments: RunSegment[] = []
    for (const g of lineGlyphs) {
      const dir = g.runDirection ?? 'rtl'
      const last = segments[segments.length - 1]
      if (last && last.dir === dir) {
        last.glyphs.push(g)
      } else {
        segments.push({ dir, glyphs: [g] })
      }
    }

    for (const seg of segments) {
      if (seg.dir === 'rtl') {
        // RTL run: glyphs stored visual LTR (leftmost first), but a pen writes
        // right-to-left → assign indices in reverse order.
        for (let k = seg.glyphs.length - 1; k >= 0; k--) {
          const g = seg.glyphs[k]!
          result.set(String(g.originalIdx), writingIdx++)
        }
      } else {
        // LTR run: visual order = writing order.
        for (const g of seg.glyphs) {
          result.set(String(g.originalIdx), writingIdx++)
        }
      }
    }
  }

  return result
}

/**
 * Re-order a GlyphGeometry-like array by the writing indices produced by
 * `computeWritingIndices`. Returns a new array sorted by ascending writing
 * index. Useful for ensuring `applyWritingMotion`'s progression variable
 * (`i / n`) corresponds to writing order rather than visual order.
 */
export function sortByWritingOrder<T extends { id?: string }>(
  glyphs: T[],
  writingIndices: Map<string, number>,
): T[] {
  return [...glyphs].sort((a, b) => {
    const ia = writingIndices.get(a.id ?? '') ?? 0
    const ib = writingIndices.get(b.id ?? '') ?? 0
    return ia - ib
  })
}
