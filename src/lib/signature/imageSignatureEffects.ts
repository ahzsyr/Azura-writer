/**
 * Filter / opacity / subtle group motion for photo (raster) signature images
 * that cannot be expanded into stroke geometries.
 */

import type { WritingMotionConfig } from '@/lib/document'
import type { EffectStep } from '@/lib/effects/EffectGraph'
import { createRngFactory } from '@/lib/random/RNG'
import type { DocumentScene } from '@/types/SceneGraph'

export type ImageSignatureFilter = DocumentScene['defs']['filters'][number]

/**
 * Build SVG filter defs from the enabled effect steps (grain / bleed / feather / softEdge / roughness).
 * Mirrors EffectGraph filter params so image groups share the same look as typed ink.
 */
export function buildImageSignatureFilters(
  steps: EffectStep[],
  prefix: string,
): { filters: ImageSignatureFilter[]; filterIds: string[] } {
  const filters: ImageSignatureFilter[] = []
  const filterIds: string[] = []

  for (const step of steps) {
    const amount = Math.max(0, Math.min(1.5, step.amount))
    if (amount <= 0) continue
    const type = step.type

    if (type === 'grain' || type === 'edgeRoughness') {
      const id = `${prefix}${type}-${filters.length}`
      const grainAmt =
        type === 'edgeRoughness' ? 0.3 + amount * 0.5 : Math.max(0.25, amount)
      filters.push({ id, type: 'grain', params: { amount: grainAmt } })
      filterIds.push(id)
    } else if (type === 'bleed') {
      const id = `${prefix}bleed-${filters.length}`
      filters.push({
        id,
        type: 'bleed',
        params: { amount, blur: 0.4 + amount * 1.2 },
      })
      filterIds.push(id)
    } else if (type === 'feather' || type === 'writingSpeed') {
      const blur =
        type === 'writingSpeed'
          ? 0.2 + amount * 0.8
          : 0.35 + amount * 0.9
      if (type === 'writingSpeed' && amount <= 0.1) continue
      const id = `${prefix}${type}-${filters.length}`
      filters.push({
        id,
        type: 'feather',
        params: { amount, blur },
      })
      filterIds.push(id)
    } else if (type === 'softEdge') {
      const id = `${prefix}soft-${filters.length}`
      filters.push({
        id,
        type: 'softEdge',
        params: { blur: 0.25 + amount * 0.85 },
      })
      filterIds.push(id)
    }
  }

  return { filters, filterIds }
}

/**
 * Adjust image opacity from look effects (inkFade, grain, dry-ink style fades).
 */
export function imageOpacityFromEffects(
  baseOpacity: number,
  steps: EffectStep[],
): number {
  let op = Math.max(0, Math.min(1, baseOpacity))
  for (const step of steps) {
    const a = Math.max(0, Math.min(1, step.amount))
    if (step.type === 'inkFade') {
      op = Math.max(0.2, op * (1 - a * 0.55))
    } else if (step.type === 'grain') {
      op = Math.max(0.45, op - a * 0.12)
    } else if (step.type === 'dryInk') {
      op = Math.max(0.35, op * (1 - a * 0.15))
    }
  }
  return op
}

export type ImageGroupMotion = {
  dx: number
  dy: number
  scale: number
  rotationDeg: number
}

/** Subtle whole-image jitter from Writing Motion (does not mutate stored blockTransform). */
export function imageGroupMotionFromConfig(
  config: WritingMotionConfig | undefined | null,
): ImageGroupMotion {
  const none = { dx: 0, dy: 0, scale: 1, rotationDeg: 0 }
  if (!config || !config.enabled || config.preset === 'none') return none
  const amt = Math.max(0, Math.min(1.5, config.amount))
  if (amt <= 0) return none
  const rng = createRngFactory(config.seed || 42).root.fork(8800)
  return {
    dx: rng.nextSigned(4.5 * config.spacingVariation * amt),
    dy: rng.nextSigned(5.5 * config.baselineDrift * amt),
    scale: 1 + rng.nextSigned(0.06 * config.scaleVariation * amt),
    rotationDeg: rng.nextSigned(2.8 * config.rotationVariation * amt),
  }
}

/** Bake image group motion into a copy of blockTransform. */
export function applyImageGroupMotion(
  blockTransform: {
    xPt: number
    yPt: number
    scale: number
    rotationDeg: number
  },
  motion: ImageGroupMotion,
): typeof blockTransform {
  return {
    xPt: blockTransform.xPt + motion.dx,
    yPt: blockTransform.yPt + motion.dy,
    scale: blockTransform.scale * motion.scale,
    rotationDeg: blockTransform.rotationDeg + motion.rotationDeg,
  }
}
