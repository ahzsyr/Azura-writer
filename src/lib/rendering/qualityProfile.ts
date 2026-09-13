/**
 * Render quality profile — Phase D3.
 *
 * Maps quality tiers to effect intensity multipliers and DPI values.
 * The frozen EffectGraph already accepts an `overrides` map — this module
 * produces that map without touching any frozen module.
 */

import type { QualityTier } from '@/lib/rendering/RenderContext'
import type { EffectStep } from '@/lib/effects/EffectGraph'

export type ExportQualityProfile = 'preview' | 'standard' | 'production' | 'maximum'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/**
 * Per-tier effect intensity multiplier.
 * Applied to every active effect's `amount` via `runEffectGraph`'s overrides map.
 */
export const QUALITY_EFFECT_SCALE: Record<QualityTier, number> = {
  draft:      0.25,
  standard:   0.65,
  high:       1.0,
  production: 1.0,  // same as high — production adds DPI/multi-pass, not intensity
}

/**
 * Render DPI per quality tier.
 * Used by callers that control canvas/export resolution.
 */
export const QUALITY_DPI: Record<QualityTier, number> = {
  draft:      72,
  standard:   96,
  high:       144,
  production: 300,
}

/**
 * Product-facing export quality labels mapped onto the existing renderer tiers.
 *
 * Preview    → draft: fast checks and small previews.
 * Standard   → high: normal user export without production DPI cost.
 * Production → production: print/export defaults at 300 DPI.
 * Maximum    → production: same renderer tier, callers may opt into higher DPI.
 */
export const EXPORT_QUALITY_PROFILE_TIER: Record<ExportQualityProfile, QualityTier> = {
  preview: 'draft',
  standard: 'high',
  production: 'production',
  maximum: 'production',
}

export const EXPORT_QUALITY_PROFILE_DPI: Record<ExportQualityProfile, number> = {
  preview: QUALITY_DPI.standard,
  standard: QUALITY_DPI.high,
  production: QUALITY_DPI.production,
  maximum: 600,
}

// ---------------------------------------------------------------------------
// effectOverridesForQuality
// ---------------------------------------------------------------------------

/**
 * Build the `overrides` map for `runEffectGraph` from the current quality tier.
 *
 * For each active effect step, the override value = `step.amount × scale`.
 * Steps that are already at 0 remain 0 regardless of tier.
 *
 * The result is passed directly to `runEffectGraph(ctx, input, steps, overrides, nib)`.
 *
 * @example
 * const overrides = effectOverridesForQuality('draft', effectSteps)
 * const result = runEffectGraph(fxCtx, baseInk, steps, { ...penParamOverrides, ...overrides }, pen.nib)
 */
export function effectOverridesForQuality(
  tier: QualityTier,
  steps: EffectStep[],
): Record<string, number> {
  const scale = QUALITY_EFFECT_SCALE[tier]
  if (scale === 1.0) return {}  // no-op for high/production — don't override amounts

  const overrides: Record<string, number> = {}
  for (const step of steps) {
    overrides[step.type] = step.amount * scale
  }
  return overrides
}
