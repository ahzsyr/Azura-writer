import type { WriterBlock, TextBlockStyle, WritingMotionConfig } from '@/lib/document'
import { applyMotionPreset } from '@/lib/motion/presets'
import { getPenPreset } from '@/lib/pens/registry'
import { color, opacity, pt } from '@/lib/units'

export type CalligraphyPackId =
  | 'natural-hand'
  | 'formal'
  | 'brush'
  | 'ruqah'
  | 'diwani'

export type CalligraphyPack = {
  id: CalligraphyPackId
  label: string
  description: string
  /** Preferred font ids in order; first available wins. */
  fontIds: string[]
  penId: string
  motionPreset: 'natural' | 'neat' | 'expressive' | 'calligraphic'
  layout: Partial<Pick<
    TextBlockStyle,
    'fontSize' | 'lineSpacing' | 'letterSpacing' | 'penPressure' | 'inkColor' | 'opacity' | 'textDirection' | 'alignment'
  >>
  rotationDeg?: number
  /** Honest product copy when the pack uses an ornamental stand-in. */
  importHint?: string
}

export const CALLIGRAPHY_PACKS: CalligraphyPack[] = [
  {
    id: 'natural-hand',
    label: 'Natural Hand',
    description: 'Casual Arabic handwriting',
    fontIds: ['playpen-sans-arabic', 'amiri'],
    penId: 'fountain',
    motionPreset: 'natural',
    layout: {
      fontSize: pt(18),
      lineSpacing: 1.6,
      penPressure: 0.75,
      letterSpacing: pt(0),
      inkColor: color('#1a3a6b'),
      opacity: opacity(1),
      textDirection: 'rtl',
      alignment: 'start',
    },
    rotationDeg: -2,
  },
  {
    id: 'formal',
    label: 'Formal',
    description: 'Clean Naskh for letters and certificates',
    fontIds: ['amiri', 'noto-naskh'],
    penId: 'gel',
    motionPreset: 'neat',
    layout: {
      fontSize: pt(17),
      lineSpacing: 1.55,
      penPressure: 0.55,
      letterSpacing: pt(0),
      inkColor: color('#1a1a1a'),
      opacity: opacity(1),
      textDirection: 'rtl',
      alignment: 'start',
    },
    rotationDeg: 0,
  },
  {
    id: 'brush',
    label: 'Brush',
    description: 'Expressive brush strokes',
    fontIds: ['lemon-brush', 'lateef'],
    penId: 'brush',
    motionPreset: 'expressive',
    layout: {
      fontSize: pt(24),
      lineSpacing: 1.7,
      penPressure: 0.85,
      letterSpacing: pt(0),
      inkColor: color('#1c1917'),
      opacity: opacity(1),
      textDirection: 'rtl',
      alignment: 'center',
    },
    rotationDeg: -3,
  },
  {
    id: 'ruqah',
    label: "Ruq'ah",
    description: 'Clear Ruqʿah display hand',
    fontIds: ['aref-ruqaa'],
    penId: 'calligraphy',
    motionPreset: 'calligraphic',
    layout: {
      fontSize: pt(22),
      lineSpacing: 1.8,
      penPressure: 0.9,
      letterSpacing: pt(0),
      inkColor: color('#2c1810'),
      opacity: opacity(1),
      textDirection: 'rtl',
      alignment: 'start',
    },
    rotationDeg: -2,
  },
  {
    id: 'diwani',
    label: 'Diwani-style',
    description: 'Ornamental display calligraphy',
    fontIds: ['katibeh', 'mirza', 'reem-kufi', 'aref-ruqaa'],
    penId: 'calligraphy',
    motionPreset: 'calligraphic',
    layout: {
      fontSize: pt(26),
      lineSpacing: 1.9,
      penPressure: 0.92,
      letterSpacing: pt(0),
      inkColor: color('#1a1520'),
      opacity: opacity(1),
      textDirection: 'rtl',
      alignment: 'center',
    },
    rotationDeg: -4,
    importHint:
      'Diwani-style uses an OFL ornamental face when bundled; import a true Diwani TTF/OTF for authentic forms.',
  },
]

export function getCalligraphyPack(id: CalligraphyPackId): CalligraphyPack {
  return CALLIGRAPHY_PACKS.find((p) => p.id === id) ?? CALLIGRAPHY_PACKS[0]!
}

/** Resolve the first font id that exists in `available`, else the last preferred id. */
export function resolvePackFontId(
  pack: CalligraphyPack,
  availableIds?: ReadonlySet<string> | readonly string[],
): string {
  if (!availableIds) return pack.fontIds[0]!
  const set = availableIds instanceof Set ? availableIds : new Set(availableIds)
  for (const id of pack.fontIds) {
    if (set.has(id)) return id
  }
  return pack.fontIds[pack.fontIds.length - 1]!
}

export type CalligraphyPackPatch = {
  fontId: string
  penId: string
  style: Partial<TextBlockStyle>
  writingMotion: WritingMotionConfig
  rotationDeg?: number
}

/**
 * Build style/motion patch for a calligraphy pack.
 * Does **not** include effects — realism stays opt-in.
 */
export function calligraphyPackPatch(
  packId: CalligraphyPackId,
  seed: number,
  availableFontIds?: ReadonlySet<string> | readonly string[],
): CalligraphyPackPatch {
  const pack = getCalligraphyPack(packId)
  const fontId = resolvePackFontId(pack, availableFontIds)
  const pen = getPenPreset(pack.penId)
  const writingMotion = applyMotionPreset(pack.motionPreset, seed)
  return {
    fontId,
    penId: pack.penId,
    style: {
      fontId,
      penId: pack.penId,
      penParamOverrides: {},
      inkColor: pack.layout.inkColor ?? color(pen.material.color as string),
      opacity: pack.layout.opacity ?? opacity(1),
      fontSize: pack.layout.fontSize,
      lineSpacing: pack.layout.lineSpacing,
      letterSpacing: pack.layout.letterSpacing,
      penPressure: pack.layout.penPressure,
      textDirection: pack.layout.textDirection,
      alignment: pack.layout.alignment,
    },
    writingMotion,
    rotationDeg: pack.rotationDeg,
  }
}

/** Apply pack fields to a block without touching effects. */
export function applyCalligraphyPackToBlock(
  block: WriterBlock,
  packId: CalligraphyPackId,
  availableFontIds?: ReadonlySet<string> | readonly string[],
): WriterBlock {
  const seed = block.writingMotion.seed
  const patch = calligraphyPackPatch(packId, seed, availableFontIds)
  return {
    ...block,
    style: { ...block.style, ...patch.style },
    writingMotion: patch.writingMotion,
    blockTransform: {
      ...block.blockTransform,
      rotationDeg: patch.rotationDeg ?? block.blockTransform.rotationDeg,
    },
    // effects intentionally unchanged
  }
}
