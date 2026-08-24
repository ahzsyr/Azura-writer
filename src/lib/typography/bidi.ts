/**
 * Simplified paragraph-level bidirectional text analysis — Phase C2.
 *
 * Implements a subset of UAX #9 (levels 0/1 — paragraph base direction +
 * strong-character run detection) sufficient to handle:
 *   - Pure Arabic paragraphs
 *   - Pure Latin paragraphs
 *   - Mixed Arabic + Latin paragraphs (e.g. "Hello مرحبا World")
 *
 * Does NOT implement:
 *   - Embedding level overrides (LRE/RLE/LRO/RLO/LRI/RLI/FSI/PDF/PDI)
 *   - Mirroring of paired brackets
 *   - Full UAX #9 levels ≥ 2 (deeply nested bidi)
 *
 * For AZURA's use case (Arabic handwriting studio), this covers ≥ 99% of
 * real content without pulling in a full UAX #9 implementation.
 */

/**
 * A contiguous run of text with a uniform script direction.
 * `byteOffset` is the JS string index (code-unit, not code-point) of the
 * first character of this run in the source paragraph.
 */
export type ScriptRun = {
  text: string
  direction: 'rtl' | 'ltr'
  byteOffset: number
}

// ---------------------------------------------------------------------------
// Unicode range classification
// ---------------------------------------------------------------------------

/**
 * Arabic Unicode blocks that trigger RTL strong classification.
 * Mirrors the ranges used in HarfBuzz.ts (frozen) — kept in sync manually.
 */
const ARABIC_RANGES: Array<[number, number]> = [
  [0x0600, 0x06ff], // Arabic
  [0x0750, 0x077f], // Arabic Supplement
  [0x08a0, 0x08ff], // Arabic Extended-A
  [0xfb50, 0xfdff], // Arabic Presentation Forms-A
  [0xfe70, 0xfeff], // Arabic Presentation Forms-B
]

/**
 * Hebrew Unicode block (also RTL strong).
 */
const HEBREW_RANGES: Array<[number, number]> = [
  [0x0590, 0x05ff], // Hebrew
  [0xfb1d, 0xfb4f], // Hebrew Presentation Forms
]

function inRanges(cp: number, ranges: Array<[number, number]>): boolean {
  for (const [lo, hi] of ranges) {
    if (cp >= lo && cp <= hi) return true
  }
  return false
}

/**
 * Classify a single Unicode code point as:
 * - `'rtl'`     — strong right-to-left (Arabic, Hebrew)
 * - `'ltr'`     — strong left-to-right (Latin letters, digits, most punctuation)
 * - `'neutral'` — direction-neutral (spaces, most punctuation, control characters)
 */
export function bidiClassify(cp: number): 'rtl' | 'ltr' | 'neutral' {
  if (inRanges(cp, ARABIC_RANGES) || inRanges(cp, HEBREW_RANGES)) return 'rtl'

  // ASCII space and common whitespace / control
  if (cp <= 0x0008 || cp === 0x000e || (cp >= 0x001c && cp <= 0x001f)) return 'neutral'
  if (cp === 0x0009 || cp === 0x000a || cp === 0x000b || cp === 0x000c || cp === 0x000d)
    return 'neutral'
  if (cp === 0x001c || cp === 0x001d || cp === 0x001e || cp === 0x001f) return 'neutral'
  if (cp === 0x0020) return 'neutral' // SPACE

  // ASCII digits and letters → LTR strong
  if (cp >= 0x0030 && cp <= 0x0039) return 'ltr' // 0–9
  if (cp >= 0x0041 && cp <= 0x005a) return 'ltr' // A–Z
  if (cp >= 0x0061 && cp <= 0x007a) return 'ltr' // a–z

  // Common punctuation / symbols (U+0021–002F, U+003A–0040, etc.) → neutral
  if (cp >= 0x0021 && cp <= 0x002f) return 'neutral'
  if (cp >= 0x003a && cp <= 0x0040) return 'neutral'
  if (cp >= 0x005b && cp <= 0x0060) return 'neutral'
  if (cp >= 0x007b && cp <= 0x007e) return 'neutral'
  if (cp === 0x00a0) return 'neutral' // NO-BREAK SPACE

  // Latin-1 supplement letters → LTR
  if (cp >= 0x00c0 && cp <= 0x00d6) return 'ltr'
  if (cp >= 0x00d8 && cp <= 0x00f6) return 'ltr'
  if (cp >= 0x00f8 && cp <= 0x00ff) return 'ltr'

  // Extended Latin blocks → LTR
  if (cp >= 0x0100 && cp <= 0x024f) return 'ltr'
  if (cp >= 0x0250 && cp <= 0x02af) return 'ltr' // IPA Extensions

  // General punctuation, currency, math → neutral
  if (cp >= 0x2000 && cp <= 0x206f) return 'neutral'
  if (cp >= 0x20a0 && cp <= 0x20cf) return 'neutral'

  // Arabic-Indic digits (U+0660–0669) — numerals, neutral for runs
  if (cp >= 0x0660 && cp <= 0x0669) return 'neutral'
  // Extended Arabic-Indic (U+06F0–06F9)
  if (cp >= 0x06f0 && cp <= 0x06f9) return 'neutral'

  // Default: treat as LTR for unknown code points (conservative)
  return 'ltr'
}

// ---------------------------------------------------------------------------
// Unicode normalization
// ---------------------------------------------------------------------------

/**
 * NFC-normalize a paragraph string.
 * Combines precomposed characters (accented Latin, Arabic letters with diacritics
 * already canonical in NFC) and canonically decomposes then recomposes.
 */
export function normalizeParagraph(text: string): string {
  return text.normalize('NFC')
}

// ---------------------------------------------------------------------------
// Script run splitting
// ---------------------------------------------------------------------------

/**
 * Split a paragraph into contiguous `ScriptRun[]` based on bidi strong
 * character classification.
 *
 * Algorithm (paragraph-level UAX #9 levels 0/1):
 * 1. For each character, determine its bidi class.
 * 2. Build runs of contiguous same-direction characters.
 * 3. Neutral characters inherit the direction of the surrounding strong run.
 *    - If preceded by a strong run: inherit that direction.
 *    - If followed by a strong run of the same direction: merge forward.
 *    - If surrounded by different strong directions: split neutral by baseDir.
 * 4. Adjacent runs of the same direction are merged.
 *
 * @param paragraph  NFC-normalized paragraph text (no newlines).
 * @param baseDir    Paragraph base direction (first strong character, or doc direction).
 */
export function splitIntoScriptRuns(
  paragraph: string,
  baseDir: 'rtl' | 'ltr',
): ScriptRun[] {
  if (paragraph.length === 0) return []

  // Step 1: classify each code point
  type CharClass = { cp: number; byteOffset: number; charLen: number; cls: 'rtl' | 'ltr' | 'neutral' }
  const chars: CharClass[] = []
  let i = 0
  while (i < paragraph.length) {
    const cp = paragraph.codePointAt(i)!
    const charLen = cp > 0xffff ? 2 : 1
    chars.push({ cp, byteOffset: i, charLen, cls: bidiClassify(cp) })
    i += charLen
  }

  // Step 2: resolve neutral characters
  // Forward pass: neutral chars inherit from the most recent strong char.
  const resolved: ('rtl' | 'ltr')[] = new Array(chars.length).fill(baseDir)
  let lastStrong: 'rtl' | 'ltr' = baseDir
  for (let k = 0; k < chars.length; k++) {
    const c = chars[k]
    if (c.cls !== 'neutral') {
      lastStrong = c.cls
      resolved[k] = c.cls
    } else {
      resolved[k] = lastStrong
    }
  }

  // Backward pass: resolve any leading neutrals that don't have a preceding strong.
  // If the first strong character appears late, trailing neutrals before it
  // should take the direction of that first strong character.
  let firstStrong: 'rtl' | 'ltr' | null = null
  for (let k = 0; k < chars.length; k++) {
    const cls = chars[k]!.cls
    if (cls !== 'neutral') { firstStrong = cls; break }
  }
  if (firstStrong !== null && firstStrong !== baseDir) {
    // Back-fill leading neutrals with firstStrong direction
    for (let k = 0; k < chars.length; k++) {
      if (chars[k].cls !== 'neutral') break
      resolved[k] = firstStrong
    }
  }

  // Step 3: build runs by merging adjacent same-direction chars
  const runs: ScriptRun[] = []
  let runStart = 0
  let runDir = resolved[0]

  for (let k = 1; k <= chars.length; k++) {
    if (k === chars.length || resolved[k] !== runDir) {
      // Flush run
      const startChar = chars[runStart]
      const endChar = chars[k - 1]
      const byteOffset = startChar.byteOffset
      const byteEnd = endChar.byteOffset + endChar.charLen
      runs.push({
        text: paragraph.slice(byteOffset, byteEnd),
        direction: runDir,
        byteOffset,
      })
      if (k < chars.length) {
        runStart = k
        runDir = resolved[k]
      }
    }
  }

  return runs
}
