import type { Nib, NibType } from '@/lib/nibs'
import type { Material } from '@/types/SceneGraph'
import type { EffectStep } from '@/lib/effects/EffectGraph'
import { color, opacity } from '@/lib/units'
import pencil from '@/lib/pens/presets/pencil.json'
import ballpointBlue from '@/lib/pens/presets/ballpointBlue.json'
import ballpointBlack from '@/lib/pens/presets/ballpointBlack.json'
import fountain from '@/lib/pens/presets/fountain.json'
import gel from '@/lib/pens/presets/gel.json'
import marker from '@/lib/pens/presets/marker.json'
import brush from '@/lib/pens/presets/brush.json'
import calligraphy from '@/lib/pens/presets/calligraphy.json'

export type PenPreset = {
  id: string
  label: string
  nib: Nib
  material: Material
  effects: EffectStep[]
}

function normalize(raw: {
  id: string
  label: string
  nib: { type: string; angleDeg: number; minWidthPt: number; maxWidthPt: number }
  material: {
    id: string
    color: string
    opacity: number
    grain: number
    gloss: number
    bleed: number
    softEdge: number
  }
  effects: Array<{ type: string; amount: number }>
}): PenPreset {
  return {
    id: raw.id,
    label: raw.label,
    nib: {
      type: raw.nib.type as NibType,
      angleDeg: raw.nib.angleDeg,
      minWidthPt: raw.nib.minWidthPt,
      maxWidthPt: raw.nib.maxWidthPt,
    },
    material: {
      id: raw.material.id,
      color: color(raw.material.color),
      opacity: opacity(raw.material.opacity),
      grain: raw.material.grain,
      gloss: raw.material.gloss,
      bleed: raw.material.bleed,
      softEdge: raw.material.softEdge,
    },
    effects: raw.effects,
  }
}

export const PEN_PRESETS: PenPreset[] = [
  normalize(pencil),
  normalize(ballpointBlue),
  normalize(ballpointBlack),
  normalize(fountain),
  normalize(gel),
  normalize(marker),
  normalize(brush),
  normalize(calligraphy),
]

export function getPenPreset(id: string): PenPreset {
  return PEN_PRESETS.find((p) => p.id === id) ?? PEN_PRESETS[3]
}
