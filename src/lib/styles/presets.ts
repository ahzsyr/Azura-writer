import type { WriterDocument } from '@/lib/document'
import { applyMotionPreset } from '@/lib/motion/presets'
import { getPenPreset } from '@/lib/pens/registry'
import { color, opacity, pt } from '@/lib/units'
import { effectsFromPen } from '@/lib/effects/docEffects'

export type StylePresetId =
  | 'clean'
  | 'natural'
  | 'school'
  | 'fountain'
  | 'calligraphy'
  | 'messy'
  | 'custom'

export const STYLE_PRESET_LABELS: Record<StylePresetId, string> = {
  clean: 'Clean',
  natural: 'Natural',
  school: 'School',
  fountain: 'Fountain',
  calligraphy: 'Calligraphy',
  messy: 'Messy',
  custom: 'Custom',
}

type StyleBundle = {
  fontId: string
  penId: string
  paperId: string
  motionPreset: 'none' | 'natural' | 'neat' | 'expressive' | 'fast' | 'calligraphic'
  layout: Partial<WriterDocument['layout']>
  blockRotationDeg?: number
}

const BUNDLES: Record<Exclude<StylePresetId, 'custom'>, StyleBundle> = {
  clean: {
    fontId: 'noto-naskh',
    penId: 'gel',
    paperId: 'blank',
    motionPreset: 'neat',
    layout: {
      fontSize: pt(17),
      lineSpacing: 1.5,
      penPressure: 0.55,
      randomness: 0.1,
      inkColor: color('#1a1a1a'),
      opacity: opacity(1),
    },
    blockRotationDeg: 0,
  },
  natural: {
    fontId: 'amiri',
    penId: 'fountain',
    paperId: 'lined',
    motionPreset: 'natural',
    layout: {
      fontSize: pt(18),
      lineSpacing: 1.6,
      penPressure: 0.75,
      randomness: 0.35,
      inkColor: color('#1a3a6b'),
    },
    blockRotationDeg: -2,
  },
  school: {
    fontId: 'cairo',
    penId: 'ballpointBlue',
    paperId: 'school',
    motionPreset: 'neat',
    layout: {
      fontSize: pt(16),
      lineSpacing: 1.7,
      penPressure: 0.6,
      randomness: 0.15,
      inkColor: color('#1e3a8a'),
    },
    blockRotationDeg: -1,
  },
  fountain: {
    fontId: 'amiri',
    penId: 'fountain',
    paperId: 'vintage',
    motionPreset: 'calligraphic',
    layout: {
      fontSize: pt(19),
      lineSpacing: 1.65,
      penPressure: 0.85,
      randomness: 0.3,
      inkColor: color('#1a3a6b'),
    },
    blockRotationDeg: -3,
  },
  calligraphy: {
    fontId: 'aref-ruqaa',
    penId: 'calligraphy',
    paperId: 'kraft',
    motionPreset: 'calligraphic',
    layout: {
      fontSize: pt(22),
      lineSpacing: 1.8,
      penPressure: 0.9,
      randomness: 0.25,
      inkColor: color('#2c1810'),
    },
    blockRotationDeg: -4,
  },
  messy: {
    fontId: 'lateef',
    penId: 'ballpointBlack',
    paperId: 'yellow',
    motionPreset: 'expressive',
    layout: {
      fontSize: pt(17),
      lineSpacing: 1.45,
      penPressure: 0.7,
      randomness: 0.7,
      inkColor: color('#111111'),
    },
    blockRotationDeg: -6,
  },
}

export function applyStylePreset(
  doc: WriterDocument,
  id: Exclude<StylePresetId, 'custom'>,
): WriterDocument {
  const bundle = BUNDLES[id]
  const pen = getPenPreset(bundle.penId)
  const seed = doc.writingMotion?.seed ?? doc.layout.seed
  const writingMotion = applyMotionPreset(bundle.motionPreset, seed)
  return {
    ...doc,
    stylePresetId: id,
    fontId: bundle.fontId,
    penId: bundle.penId,
    paperId: bundle.paperId,
    penParamOverrides: {},
    effects: effectsFromPen(pen),
    writingMotion,
    layout: {
      ...doc.layout,
      ...bundle.layout,
      inkColor: bundle.layout.inkColor ?? color(pen.material.color as string),
      seed,
    },
    blockTransform: {
      ...doc.blockTransform,
      rotationDeg: bundle.blockRotationDeg ?? doc.blockTransform.rotationDeg,
    },
  }
}
