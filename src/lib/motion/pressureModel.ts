/**
 * Pressure model — Phase D2.1
 *
 * Simulates pen-lift pressure variation at word boundaries.
 * Arabic writing involves lifting the pen between disconnected letter groups —
 * this module models the pressure drop at each word start and its recovery.
 *
 * The frozen WritingMotionEngine provides per-glyph RNG-based variation;
 * this module adds a deterministic word-boundary layer on top of it.
 */

import type { ArabicWordGroup } from '@/lib/typography/arabicClusters'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Configuration for pen-lift pressure simulation. */
export type PenLiftConfig = {
  /**
   * Pressure drop at the start of each word (0 = no drop, 1 = full drop to zero).
   * Simulates pen re-contact after lifting between words.
   */
  wordStartDrop: number
  /**
   * Number of glyphs over which pressure recovers to full after a word start.
   * 0 = instant recovery (equivalent to no pen lift).
   */
  recoveryGlyphs: number
}

/** Default pen-lift config — subtle, realistic values. */
export const DEFAULT_PEN_LIFT: PenLiftConfig = {
  wordStartDrop: 0.35,
  recoveryGlyphs: 2,
}

// ---------------------------------------------------------------------------
// wordBoundaryPressureScale
// ---------------------------------------------------------------------------

/**
 * Compute a per-glyph pressure multiplier map that simulates pen lift between words.
 *
 * Returns `Map<glyphIndex, pressureMultiplier>` where 1.0 = unchanged.
 * Only Arabic word groups are affected — Latin/neutral groups pass through at 1.0
 * (the Latin pen rarely lifts between letters within the same word).
 *
 * The pressure curve at word boundaries:
 *   index 0 (first glyph of word): 1 - wordStartDrop
 *   index 1..recoveryGlyphs: linear recovery toward 1.0
 *   index > recoveryGlyphs: 1.0
 */
export function wordBoundaryPressureScale(
  groups: ArabicWordGroup[],
  config: PenLiftConfig = DEFAULT_PEN_LIFT,
): Map<number, number> {
  const { wordStartDrop, recoveryGlyphs } = config
  const result = new Map<number, number>()

  for (const group of groups) {
    if (!group.isArabicWord) {
      // Latin/neutral — no pen-lift simulation; all glyphs stay at 1.0
      continue
    }

    const glyphs = group.glyphIndices
    for (let local = 0; local < glyphs.length; local++) {
      const globalIdx = glyphs[local]
      let scale: number

      if (local === 0) {
        // First contact — pressure is reduced
        scale = 1 - wordStartDrop
      } else if (recoveryGlyphs > 0 && local <= recoveryGlyphs) {
        // Linear recovery from (1 - wordStartDrop) back to 1.0
        scale = (1 - wordStartDrop) + wordStartDrop * (local / recoveryGlyphs)
      } else {
        scale = 1.0
      }

      result.set(globalIdx, scale)
    }
  }

  return result
}
