/**
 * Arabic cluster/ligature grouping and motion alignment — Phase C3.
 *
 * Solves the "floating connected forms" problem: when WritingMotionEngine
 * (frozen) applies per-glyph transforms independently, glyphs from the same
 * Arabic word can drift apart — breaking the visual connection between
 * contextual letter forms like initial-ك and medial-ت in "كتب".
 *
 * Strategy: post-process the output of `applyWritingMotion` by detecting
 * Arabic word groups (contiguous non-space glyphs within the same word),
 * then snapping each group's baseline variation to be uniform (anchored to
 * the group's first glyph). Word-level motion variety is preserved; only
 * within-word glyph drift is corrected.
 *
 * `GlyphGeometry` and `WritingMotionEngine` are not modified (frozen).
 */

import type { GlyphGeometry } from '@/types/SceneGraph'
import { bidiClassify } from '@/lib/typography/bidi'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/**
 * A group of glyph indices that belong to the same Arabic word.
 * Groups are defined by contiguous glyph cluster indices that map to
 * non-whitespace characters in the source paragraph.
 */
export type ArabicWordGroup = {
  /** Indices into the GlyphGeometry[] array passed to alignLigatureMotion. */
  glyphIndices: number[]
  /** True if the group's source text contains Arabic code points. */
  isArabicWord: boolean
}

// ---------------------------------------------------------------------------
// Arabic range check (self-contained, does not import from frozen HarfBuzz.ts)
// ---------------------------------------------------------------------------

function isArabicCodePoint(cp: number): boolean {
  return bidiClassify(cp) === 'rtl'
}

function isWhitespaceCp(cp: number): boolean {
  return cp === 0x0020 || cp === 0x0009 || cp === 0x000a || cp === 0x000d || cp === 0x00a0 || cp === 0x200b
}

// ---------------------------------------------------------------------------
// Word group detection
// ---------------------------------------------------------------------------

/**
 * Detect Arabic word groups from shaped GlyphGeometry[].
 *
 * Each `GlyphGeometry.cluster` is the byte offset of the glyph's source
 * character in `paragraph`. Glyphs with consecutive cluster indices that
 * all map to non-whitespace characters are grouped into the same word.
 *
 * Space/whitespace characters at a cluster offset terminate the current group
 * and start a new one for the next non-space glyph.
 *
 * @param glyphs     Glyph array (visual order, post-applyWritingMotion or source).
 * @param paragraph  Full block text — used to classify cluster code points.
 */
export function detectWordGroups(
  glyphs: GlyphGeometry[],
  paragraph: string,
): ArabicWordGroup[] {
  const groups: ArabicWordGroup[] = []
  let current: number[] = []
  let currentHasArabic = false

  const flush = () => {
    if (current.length > 0) {
      groups.push({ glyphIndices: [...current], isArabicWord: currentHasArabic })
      current = []
      currentHasArabic = false
    }
  }

  for (let i = 0; i < glyphs.length; i++) {
    const g = glyphs[i]
    const cp = paragraph.codePointAt(g.cluster) ?? 0

    if (isWhitespaceCp(cp)) {
      flush()
    } else {
      current.push(i)
      if (isArabicCodePoint(cp)) currentHasArabic = true
    }
  }
  flush()

  return groups
}

// ---------------------------------------------------------------------------
// Ligature-aware motion alignment
// ---------------------------------------------------------------------------

/**
 * Post-process the output of `applyWritingMotion` so that glyphs within the
 * same Arabic word share a uniform y-baseline variation and rotation offset.
 *
 * The anchor is the **first glyph** of each group (the rightmost letter in
 * visual LTR order for an RTL word). All other group members have their
 * transform adjusted to match the anchor's y-translation delta.
 *
 * Non-Arabic word groups are passed through unchanged — this keeps Latin
 * text motion exactly as the frozen WritingMotionEngine produces it.
 *
 * Returns a new GlyphGeometry[] — input is not mutated.
 */
export function alignLigatureMotion(
  motionGlyphs: GlyphGeometry[],
  sourceGlyphs: GlyphGeometry[],
  groups: ArabicWordGroup[],
): GlyphGeometry[] {
  const result = motionGlyphs.map((g) => ({ ...g, transform: { ...g.transform } }))

  for (const group of groups) {
    if (!group.isArabicWord || group.glyphIndices.length < 2) continue

    const anchorIdx = group.glyphIndices[0]
    if (anchorIdx === undefined) continue
    const anchorSrc = sourceGlyphs[anchorIdx]
    const anchorMot = motionGlyphs[anchorIdx]
    if (!anchorSrc || !anchorMot) continue

    // Baseline delta = how much the anchor moved in Y relative to its source
    const anchorDeltaF = anchorMot.transform.f - anchorSrc.transform.f

    for (let k = 1; k < group.glyphIndices.length; k++) {
      const idx = group.glyphIndices[k]
      if (idx === undefined) continue
      const src = sourceGlyphs[idx]
      const mot = result[idx]
      if (!src || !mot) continue

      // Current delta for this glyph
      const myDeltaF = mot.transform.f - src.transform.f

      // Snap to anchor's y delta — eliminates within-word baseline drift
      result[idx] = {
        ...mot,
        transform: {
          ...mot.transform,
          f: mot.transform.f + (anchorDeltaF - myDeltaF),
        },
      }
    }
  }

  return result
}
