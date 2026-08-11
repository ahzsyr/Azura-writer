import type { Color, Opacity } from '@/lib/units'
import { color, opacity } from '@/lib/units'
import type { Material } from '@/types/SceneGraph'

export type MaterialPreset = Material

export const MATERIAL_PRESETS: Record<string, MaterialPreset> = {
  graphite: {
    id: 'graphite',
    color: color('#2a2a2a'),
    opacity: opacity(0.85),
    grain: 0.65,
    gloss: 0.05,
    bleed: 0.05,
    softEdge: 0.35,
  },
  blueInk: {
    id: 'blueInk',
    color: color('#1e4fd6'),
    opacity: opacity(0.92),
    grain: 0.08,
    gloss: 0.15,
    bleed: 0.2,
    softEdge: 0.12,
  },
  blackInk: {
    id: 'blackInk',
    color: color('#111111'),
    opacity: opacity(0.95),
    grain: 0.05,
    gloss: 0.1,
    bleed: 0.1,
    softEdge: 0.08,
  },
  wetInk: {
    id: 'wetInk',
    color: color('#1a3a6b'),
    opacity: opacity(0.92),
    grain: 0.12,
    gloss: 0.2,
    bleed: 0.4,
    softEdge: 0.25,
  },
  gelInk: {
    id: 'gelInk',
    color: color('#0b1f4a'),
    opacity: opacity(0.98),
    grain: 0.02,
    gloss: 0.55,
    bleed: 0.05,
    softEdge: 0.05,
  },
  markerInk: {
    id: 'markerInk',
    color: color('#111827'),
    opacity: opacity(0.88),
    grain: 0.1,
    gloss: 0.08,
    bleed: 0.45,
    softEdge: 0.4,
  },
  brushInk: {
    id: 'brushInk',
    color: color('#1f2937'),
    opacity: opacity(0.9),
    grain: 0.2,
    gloss: 0.12,
    bleed: 0.3,
    softEdge: 0.35,
  },
  calligraphyInk: {
    id: 'calligraphyInk',
    color: color('#0f172a'),
    opacity: opacity(0.94),
    grain: 0.08,
    gloss: 0.18,
    bleed: 0.22,
    softEdge: 0.15,
  },
}

export function resolveMaterial(
  presetId: string,
  overrides?: Partial<Material> & { color?: Color; opacity?: Opacity },
): Material {
  const base = MATERIAL_PRESETS[presetId] ?? MATERIAL_PRESETS.blackInk
  return { ...base, ...overrides, id: overrides?.id ?? base.id }
}
