import type { GlyphRole, GlyphGeometry } from '@/types/SceneGraph'

/** Split on newlines the same way LayoutEngine shapes paragraphs. */
export function splitParagraphs(text: string): string[] {
  return text.replace(/\r\n/g, '\n').split('\n')
}

/**
 * Classify a Unicode code point into a glyph semantic role.
 * Arabic combining marks (Harakat/Tashkeel) → diacritic.
 */
export function classifyCodePoint(cp: number): GlyphRole {
  if (!Number.isFinite(cp) || cp < 0) return 'other'

  // Arabic combining marks: Fatha, Damma, Kasra, tanween, Shadda, Sukun, etc.
  if (cp >= 0x064b && cp <= 0x065f) return 'diacritic'
  // Superscript Alef
  if (cp === 0x0670) return 'diacritic'
  // Arabic combining marks (Quranic annotation range + extras)
  if (cp >= 0x06d6 && cp <= 0x06ed) return 'diacritic'
  // Arabic letter mark / high hamza / small high marks often used as marks
  if (cp === 0x0615 || cp === 0x0616) return 'diacritic'
  if (cp >= 0x08d3 && cp <= 0x08ff) return 'diacritic'

  // Common punctuation (Arabic and ASCII)
  if (
    (cp >= 0x060c && cp <= 0x061b) ||
    cp === 0x061f ||
    cp === 0x06d4 ||
    (cp >= 0x0021 && cp <= 0x002f) ||
    (cp >= 0x003a && cp <= 0x0040) ||
    (cp >= 0x005b && cp <= 0x0060) ||
    (cp >= 0x007b && cp <= 0x007e)
  ) {
    return 'punctuation'
  }

  // Arabic letters / presentation forms
  if (
    (cp >= 0x0621 && cp <= 0x064a) ||
    (cp >= 0x0660 && cp <= 0x0669) ||
    (cp >= 0x0671 && cp <= 0x06d3) ||
    (cp >= 0x06ee && cp <= 0x06ff) ||
    (cp >= 0x0750 && cp <= 0x077f) ||
    (cp >= 0x08a0 && cp <= 0x08d2) ||
    (cp >= 0xfb50 && cp <= 0xfdff) ||
    (cp >= 0xfe70 && cp <= 0xfeff)
  ) {
    return 'letter'
  }

  // Latin letters / digits
  if (
    (cp >= 0x0041 && cp <= 0x005a) ||
    (cp >= 0x0061 && cp <= 0x007a) ||
    (cp >= 0x0030 && cp <= 0x0039)
  ) {
    return 'letter'
  }

  return 'other'
}

/**
 * Resolve role from HarfBuzz cluster index into the shaped paragraph string.
 * Do not use visual glyph index — clusters survive reordering.
 *
 * Requires HarfBuzz cluster level MONOTONE_CHARACTERS (not the default):
 * default grapheme clustering merges marks into the base letter cluster,
 * so every mark glyph would classify as `letter` and diacritic color would
 * never apply.
 */
export function roleFromCluster(paragraph: string, cluster: number): GlyphRole {
  if (!paragraph || cluster < 0 || cluster >= paragraph.length) return 'other'
  const cp = paragraph.codePointAt(cluster)
  if (cp === undefined) return 'other'
  return classifyCodePoint(cp)
}

export function classifyGlyphGeometries(
  geometries: GlyphGeometry[],
  paragraphs: string[],
  paragraphIndexByGlyph?: (g: GlyphGeometry, index: number) => number,
): GlyphGeometry[] {
  return geometries.map((g, i) => {
    const pi = paragraphIndexByGlyph?.(g, i) ?? 0
    const paragraph = paragraphs[pi] ?? paragraphs[0] ?? ''
    return {
      ...g,
      role: roleFromCluster(paragraph, g.cluster),
    }
  })
}

export const INK_BINDINGS = {
  letter: 'primaryInk',
  diacritic: 'diacriticInk',
} as const

export function inkMaterialIdForRole(
  role: GlyphRole | undefined,
  marksEnabled: boolean,
): typeof INK_BINDINGS.letter | typeof INK_BINDINGS.diacritic {
  return marksEnabled && role === 'diacritic'
    ? INK_BINDINGS.diacritic
    : INK_BINDINGS.letter
}
