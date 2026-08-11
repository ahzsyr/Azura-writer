import type { EffectStep } from '@/lib/effects/EffectGraph'
import type { PenPreset } from '@/lib/pens/registry'

export type DocEffectStep = {
  id: string
  type: string
  amount: number
  enabled: boolean
}

let effectIdCounter = 0

export function nextEffectId(type: string): string {
  effectIdCounter += 1
  return `${type}-${Date.now().toString(36)}-${effectIdCounter}`
}

export function effectsFromPen(pen: PenPreset): DocEffectStep[] {
  return pen.effects.map((fx: EffectStep) => ({
    id: nextEffectId(fx.type),
    type: fx.type,
    amount: fx.amount,
    enabled: true,
  }))
}

export function effectsToSteps(effects: DocEffectStep[]): EffectStep[] {
  return effects.filter((e) => e.enabled).map((e) => ({ type: e.type, amount: e.amount }))
}

export const EFFECT_META: Record<
  string,
  { label: string; description: string }
> = {
  pressure: { label: 'Pressure', description: 'Variable stroke width' },
  jitter: { label: 'Jitter', description: 'Subtle positional noise' },
  bleed: { label: 'Bleed', description: 'Ink spreading' },
  grain: { label: 'Grain', description: 'Paper/ink texture' },
  feather: { label: 'Feather', description: 'Softens stroke edges' },
  pooling: { label: 'Pooling', description: 'Ink droplets at joints' },
  softEdge: { label: 'Soft edge', description: 'Soft glyph boundaries' },
  gloss: { label: 'Gloss', description: 'Wet ink sheen' },
  strokeVariation: { label: 'Stroke variation', description: 'Small width changes' },
  inkAccumulation: { label: 'Ink accumulation', description: 'Darker overlapping areas' },
  dryInk: { label: 'Dry ink', description: 'Occasional lighter strokes' },
  inkSkip: { label: 'Ink skip', description: 'Subtle missing ink' },
  edgeRoughness: { label: 'Edge roughness', description: 'Irregular glyph edges' },
  pressureToInk: { label: 'Pressure to ink', description: 'Pressure → opacity & width' },
  writingSpeed: { label: 'Writing speed', description: 'Speed drives pressure & feather' },
}

export type EffectMeta = { label: string; description: string }

/** Register or update UI metadata for an effect type (builtin or plugin). */
export function registerEffectMeta(type: string, meta: EffectMeta) {
  EFFECT_META[type] = meta
}

/** Live list of effect types available in the Add Effect UI. */
export function listAddableEffectTypes(): string[] {
  return Object.keys(EFFECT_META)
}

/** @deprecated Prefer listAddableEffectTypes() — kept as a snapshot alias for older imports */
export const ADDABLE_EFFECT_TYPES = Object.keys(EFFECT_META)
