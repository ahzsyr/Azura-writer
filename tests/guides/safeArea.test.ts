import { describe, expect, it } from 'vitest'
import { computeSafeAreaRect } from '@/lib/guides/computeSafeAreaRect'
import { pt } from '@/lib/units'

describe('computeSafeAreaRect preset', () => {
  it('uniform inset based on shortest side', () => {
    const rect = computeSafeAreaRect(595, 841, { mode: 'preset', insetFraction: 0.1 })
    expect(rect.top).toBeCloseTo(595 * 0.1)
    expect(rect.left).toBeCloseTo(595 * 0.1)
    expect(rect.right).toBeCloseTo(595 * 0.1)
    expect(rect.bottom).toBeCloseTo(595 * 0.1)
  })

  it('defaults to 0.06 fraction when fraction not supplied', () => {
    const rect = computeSafeAreaRect(1080, 1920, { mode: 'preset' })
    expect(rect.left).toBeCloseTo(1080 * 0.06)
  })

  it('square page: inset equals fraction × side', () => {
    const rect = computeSafeAreaRect(1000, 1000, { mode: 'preset', insetFraction: 0.05 })
    expect(rect.top).toBeCloseTo(50)
  })
})

describe('computeSafeAreaRect custom', () => {
  it('returns per-side pt values', () => {
    const rect = computeSafeAreaRect(1080, 1920, {
      mode: 'custom',
      insetPt: { top: pt(100), right: pt(60), bottom: pt(200), left: pt(60) },
    })
    expect(rect.top).toBe(100)
    expect(rect.right).toBe(60)
    expect(rect.bottom).toBe(200)
    expect(rect.left).toBe(60)
  })

  it('falls back to preset fraction when insetPt missing', () => {
    const rect = computeSafeAreaRect(500, 500, { mode: 'custom', insetFraction: 0.08 })
    expect(rect.top).toBeCloseTo(500 * 0.08)
  })
})
