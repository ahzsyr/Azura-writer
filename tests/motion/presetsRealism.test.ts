import { describe, expect, it } from 'vitest'
import {
  MOTION_PRESET_VALUES,
  MOTION_PRESET_LABELS,
  applyMotionPreset,
} from '@/lib/motion/presets'
import { bleedEffect, grainEffect, poolingEffect, dryInkEffect, inkSkipEffect } from '@/lib/effects/EffectGraph'
import type { InkGeometrySet } from '@/lib/effects/EffectGraph'
import type { RenderContext } from '@/lib/rendering/RenderContext'
import { createCacheHub } from '@/lib/cache'
import { identityAffine } from '@/types/SceneGraph'
import { pt, opacity, color } from '@/lib/units'
import { createRngFactory } from '@/lib/random/RNG'
import { SVG_CAPABILITIES } from '@/lib/rendering/Renderer'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeBaseInk(): InkGeometrySet {
  return {
    geometries: [
      {
        id: 'g0',
        kind: 'glyph',
        path: 'M0 0 L10 0 L10 10 Z',
        transform: identityAffine(),
        bounds: { x: pt(0), y: pt(0), width: pt(10), height: pt(10) },
        glyphId: 1,
        cluster: 0,
      },
    ],
    materials: {
      ink: {
        id: 'ink',
        color: color('#111111'),
        opacity: opacity(1),
        grain: 0,
        gloss: 0,
        bleed: 0,
        softEdge: 0,
      },
    },
    ink: [{ geometryId: 'g0', materialId: 'ink' }],
    filters: [],
  }
}

function makeCtx(pressureScale?: number): RenderContext {
  return {
    document: {
      layout: { penPressure: 0.7, writingSpeed: 0.5, seed: 42 },
      writingMotion: { enabled: false },
    } as unknown as RenderContext['document'],
    fonts: {} as RenderContext['fonts'],
    rng: createRngFactory(42),
    cache: createCacheHub(),
    dpi: 72,
    pageUnit: 'pt',
    rendererCapabilities: SVG_CAPABILITIES,
    settings: { showDiagnostics: false, quality: 'high' },
    diagnostics: { record: () => {}, snapshot: () => ({}) } as unknown as RenderContext['diagnostics'],
    pressureScale,
  }
}

// ---------------------------------------------------------------------------
// Phase 6-1: new presets exist
// ---------------------------------------------------------------------------

describe('new motion presets', () => {
  it('messy exists in MOTION_PRESET_VALUES', () => {
    expect(MOTION_PRESET_VALUES).toHaveProperty('messy')
  })

  it('slow exists in MOTION_PRESET_VALUES', () => {
    expect(MOTION_PRESET_VALUES).toHaveProperty('slow')
  })

  it('messy has higher amount than expressive', () => {
    expect(MOTION_PRESET_VALUES.messy.amount).toBeGreaterThan(MOTION_PRESET_VALUES.expressive.amount)
  })

  it('slow has lower frequency than natural', () => {
    expect(MOTION_PRESET_VALUES.slow.frequency).toBeLessThan(MOTION_PRESET_VALUES.natural.frequency)
  })

  it('slow has higher pressureVariation than natural', () => {
    expect(MOTION_PRESET_VALUES.slow.pressureVariation).toBeGreaterThan(
      MOTION_PRESET_VALUES.natural.pressureVariation,
    )
  })

  it('applyMotionPreset messy returns enabled: true', () => {
    const cfg = applyMotionPreset('messy', 0)
    expect(cfg.enabled).toBe(true)
    expect(cfg.preset).toBe('messy')
  })

  it('applyMotionPreset slow returns enabled: true', () => {
    const cfg = applyMotionPreset('slow', 0)
    expect(cfg.enabled).toBe(true)
    expect(cfg.preset).toBe('slow')
  })

  it('MOTION_PRESET_LABELS has messy and slow', () => {
    expect(MOTION_PRESET_LABELS).toHaveProperty('messy')
    expect(MOTION_PRESET_LABELS).toHaveProperty('slow')
  })
})

// ---------------------------------------------------------------------------
// Phase 6-2: pressure wiring — ink effects scale with pressureScale
// ---------------------------------------------------------------------------

describe('pressure wiring in ink effects', () => {
  it('bleed: high pressureScale produces higher blur than low', () => {
    const highPsCtx = makeCtx(1.4)
    const lowPsCtx = makeCtx(0.6)

    const highResult = bleedEffect.apply(highPsCtx, makeBaseInk(), 0.5)
    const lowResult = bleedEffect.apply(lowPsCtx, makeBaseInk(), 0.5)

    const highBlur = highResult.filters[0]?.params?.blur ?? 0
    const lowBlur = lowResult.filters[0]?.params?.blur ?? 0
    expect(highBlur).toBeGreaterThan(lowBlur)
  })

  it('bleed: high pressureScale produces higher material bleed', () => {
    const highPsCtx = makeCtx(1.4)
    const lowPsCtx = makeCtx(0.6)

    const highResult = bleedEffect.apply(highPsCtx, makeBaseInk(), 0.5)
    const lowResult = bleedEffect.apply(lowPsCtx, makeBaseInk(), 0.5)

    const highBleed = highResult.materials['ink']?.bleed ?? 0
    const lowBleed = lowResult.materials['ink']?.bleed ?? 0
    expect(highBleed).toBeGreaterThan(lowBleed)
  })

  it('grain: high pressureScale adds more grain to material', () => {
    const highPsCtx = makeCtx(1.4)
    const lowPsCtx = makeCtx(0.6)

    const highResult = grainEffect.apply(highPsCtx, makeBaseInk(), 0.5)
    const lowResult = grainEffect.apply(lowPsCtx, makeBaseInk(), 0.5)

    const highGrain = highResult.materials['ink']?.grain ?? 0
    const lowGrain = lowResult.materials['ink']?.grain ?? 0
    expect(highGrain).toBeGreaterThan(lowGrain)
  })

  it('pooling: high pressureScale creates more pool geometries', () => {
    const highPsCtx = makeCtx(1.5)
    const lowPsCtx = makeCtx(0.5)

    // Use many glyphs so pools are likely to trigger
    const largeInk: InkGeometrySet = {
      ...makeBaseInk(),
      geometries: Array.from({ length: 20 }, (_, i) => ({
        id: `g${i}`,
        kind: 'glyph' as const,
        path: 'M0 0 L10 0',
        transform: { ...identityAffine(), e: i * 12, f: 0 },
        bounds: { x: pt(i * 12), y: pt(0), width: pt(10), height: pt(10) },
        glyphId: i + 1,
        cluster: i,
      })),
      ink: Array.from({ length: 20 }, (_, i) => ({ geometryId: `g${i}`, materialId: 'ink' })),
    }

    const highResult = poolingEffect.apply(highPsCtx, largeInk, 0.8)
    const lowResult = poolingEffect.apply(lowPsCtx, largeInk, 0.8)
    expect(highResult.geometries.length).toBeGreaterThanOrEqual(lowResult.geometries.length)
  })

  it('dryInk: low pressureScale (lighter strokes) triggers more dry ink', () => {
    const highPsCtx = makeCtx(1.4)
    const lowPsCtx = makeCtx(0.6)

    const largeInk: InkGeometrySet = {
      ...makeBaseInk(),
      geometries: Array.from({ length: 20 }, (_, i) => ({
        id: `g${i}`,
        kind: 'glyph' as const,
        path: 'M0 0 L10 0',
        transform: { ...identityAffine(), e: i * 12, f: 0 },
        bounds: { x: pt(i * 12), y: pt(0), width: pt(10), height: pt(10) },
        glyphId: i + 1,
        cluster: i,
      })),
      ink: Array.from({ length: 20 }, (_, i) => ({ geometryId: `g${i}`, materialId: 'ink' })),
    }

    const highResult = dryInkEffect.apply(highPsCtx, largeInk, 0.8)
    const lowResult = dryInkEffect.apply(lowPsCtx, largeInk, 0.8)
    // Low pressure = more dry ink = more unique materials
    const highUniqueMats = new Set(highResult.ink.map((i) => i.materialId)).size
    const lowUniqueMats = new Set(lowResult.ink.map((i) => i.materialId)).size
    expect(lowUniqueMats).toBeGreaterThanOrEqual(highUniqueMats)
  })

  it('pressureScale defaults to 1 (neutral) when undefined', () => {
    const noScaleCtx = makeCtx(undefined)
    const neutralCtx = makeCtx(1)
    const a = bleedEffect.apply(noScaleCtx, makeBaseInk(), 0.5)
    const b = bleedEffect.apply(neutralCtx, makeBaseInk(), 0.5)
    expect(a.filters[0]?.params?.blur).toBeCloseTo(b.filters[0]?.params?.blur ?? 0, 6)
  })
})
