/**
 * Quality profile tests — Phase D3
 *
 * Verifies:
 * - draft reduces all effect override amounts to ≤0.3×
 * - production and high return empty overrides (1.0× — no scaling)
 * - standard scales amounts to ~0.65×
 * - QUALITY_DPI has correct values for each tier
 * - effectOverridesForQuality with empty steps returns {}
 */

import { describe, it, expect } from 'vitest'
import {
  QUALITY_EFFECT_SCALE,
  QUALITY_DPI,
  effectOverridesForQuality,
} from '@/lib/rendering/qualityProfile'
import type { EffectStep } from '@/lib/effects/EffectGraph'

const FIXTURE_STEPS: EffectStep[] = [
  { type: 'bleed',   amount: 1.0 },
  { type: 'grain',   amount: 0.8 },
  { type: 'jitter',  amount: 0.5 },
  { type: 'pressure', amount: 0.0 },
]

describe('QUALITY_EFFECT_SCALE', () => {
  it('draft scale is 0.25', () => {
    expect(QUALITY_EFFECT_SCALE.draft).toBe(0.25)
  })
  it('standard scale is 0.65', () => {
    expect(QUALITY_EFFECT_SCALE.standard).toBe(0.65)
  })
  it('high scale is 1.0', () => {
    expect(QUALITY_EFFECT_SCALE.high).toBe(1.0)
  })
  it('production scale equals high (1.0)', () => {
    expect(QUALITY_EFFECT_SCALE.production).toBe(QUALITY_EFFECT_SCALE.high)
  })
})

describe('QUALITY_DPI', () => {
  it('draft DPI is 72', () => expect(QUALITY_DPI.draft).toBe(72))
  it('standard DPI is 96', () => expect(QUALITY_DPI.standard).toBe(96))
  it('high DPI is 144', () => expect(QUALITY_DPI.high).toBe(144))
  it('production DPI is 300', () => expect(QUALITY_DPI.production).toBe(300))
})

describe('effectOverridesForQuality', () => {
  it('returns {} for high (no scaling needed)', () => {
    const result = effectOverridesForQuality('high', FIXTURE_STEPS)
    expect(result).toEqual({})
  })

  it('returns {} for production (same as high)', () => {
    const result = effectOverridesForQuality('production', FIXTURE_STEPS)
    expect(result).toEqual({})
  })

  it('draft reduces every non-zero effect to ≤0.30 of original', () => {
    const result = effectOverridesForQuality('draft', FIXTURE_STEPS)
    for (const step of FIXTURE_STEPS) {
      if (step.amount > 0) {
        expect(result[step.type]).toBeLessThanOrEqual(step.amount * 0.30)
      }
    }
  })

  it('draft: bleed override = 0.25', () => {
    const result = effectOverridesForQuality('draft', FIXTURE_STEPS)
    expect(result['bleed']).toBeCloseTo(0.25, 5)
  })

  it('draft: grain override = 0.8 × 0.25 = 0.2', () => {
    const result = effectOverridesForQuality('draft', FIXTURE_STEPS)
    expect(result['grain']).toBeCloseTo(0.2, 5)
  })

  it('standard: bleed override ≈ 0.65', () => {
    const result = effectOverridesForQuality('standard', FIXTURE_STEPS)
    expect(result['bleed']).toBeCloseTo(0.65, 5)
  })

  it('draft: zero-amount effect stays at 0', () => {
    const result = effectOverridesForQuality('draft', FIXTURE_STEPS)
    expect(result['pressure']).toBe(0)
  })

  it('returns {} for empty steps list', () => {
    const result = effectOverridesForQuality('draft', [])
    expect(result).toEqual({})
  })
})
