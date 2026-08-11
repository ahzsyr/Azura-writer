import { describe, expect, it } from 'vitest'
import {
  applyImageGroupMotion,
  buildImageSignatureFilters,
  imageGroupMotionFromConfig,
  imageOpacityFromEffects,
} from '@/lib/signature/imageSignatureEffects'
import { createDefaultWritingMotion } from '@/lib/motion/presets'

describe('buildImageSignatureFilters', () => {
  it('emits grain and bleed filters with prefixed ids', () => {
    const { filters, filterIds } = buildImageSignatureFilters(
      [
        { type: 'grain', amount: 0.6 },
        { type: 'bleed', amount: 0.4 },
        { type: 'pressure', amount: 0.5 },
      ],
      'b0-',
    )
    expect(filterIds.length).toBe(2)
    expect(filters.map((f) => f.type).sort()).toEqual(['bleed', 'grain'])
    expect(filterIds.every((id) => id.startsWith('b0-'))).toBe(true)
  })

  it('maps softEdge and feather', () => {
    const { filters } = buildImageSignatureFilters(
      [
        { type: 'softEdge', amount: 0.5 },
        { type: 'feather', amount: 0.3 },
      ],
      'x-',
    )
    expect(filters.some((f) => f.type === 'softEdge')).toBe(true)
    expect(filters.some((f) => f.type === 'feather')).toBe(true)
  })
})

describe('imageOpacityFromEffects', () => {
  it('lowers opacity for inkFade and grain', () => {
    const op = imageOpacityFromEffects(1, [
      { type: 'inkFade', amount: 0.8 },
      { type: 'grain', amount: 0.5 },
    ])
    expect(op).toBeLessThan(1)
    expect(op).toBeGreaterThan(0.2)
  })
})

describe('imageGroupMotionFromConfig', () => {
  it('is identity when motion disabled', () => {
    const m = createDefaultWritingMotion()
    m.enabled = false
    expect(imageGroupMotionFromConfig(m)).toEqual({
      dx: 0,
      dy: 0,
      scale: 1,
      rotationDeg: 0,
    })
  })

  it('applies deterministic offsets when enabled', () => {
    const m = createDefaultWritingMotion()
    m.enabled = true
    m.preset = 'natural'
    m.amount = 1
    m.seed = 42
    const a = imageGroupMotionFromConfig(m)
    const b = imageGroupMotionFromConfig(m)
    expect(a).toEqual(b)
    expect(Math.abs(a.dx) + Math.abs(a.dy) + Math.abs(a.rotationDeg)).toBeGreaterThan(0)
    const bt = applyImageGroupMotion(
      { xPt: 10, yPt: 20, scale: 1, rotationDeg: 0 },
      a,
    )
    expect(bt.xPt).not.toBe(10)
  })
})
