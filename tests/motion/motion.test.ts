import { describe, expect, it } from 'vitest'
import { applyWritingMotion } from '@/lib/motion/WritingMotionEngine'
import { applyMotionPreset, createDefaultWritingMotion } from '@/lib/motion/presets'
import { identityAffine } from '@/types/SceneGraph'
import type { GlyphGeometry } from '@/types/SceneGraph'
import { pt } from '@/lib/units'
import { createRngFactory } from '@/lib/random/RNG'

function makeGlyphs(n: number): GlyphGeometry[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `g-${i}`,
    kind: 'glyph' as const,
    path: 'M0 0 L10 0 L10 10 Z',
    transform: { ...identityAffine(), e: i * 12, f: 40 },
    bounds: { x: pt(i * 12), y: pt(40), width: pt(10), height: pt(10) },
    glyphId: i + 1,
    cluster: i,
  }))
}

describe('WritingMotionEngine', () => {
  it('same seed yields identical transforms', () => {
    const config = { ...createDefaultWritingMotion(), seed: 42, enabled: true }
    const glyphs = makeGlyphs(5)
    const a = applyWritingMotion(glyphs, config, createRngFactory(42))
    const b = applyWritingMotion(glyphs, config, createRngFactory(42))
    expect(a.map((g) => g.transform)).toEqual(b.map((g) => g.transform))
  })

  it('disabled motion returns unchanged positions', () => {
    const config = { ...createDefaultWritingMotion(), enabled: false }
    const glyphs = makeGlyphs(3)
    const out = applyWritingMotion(glyphs, config)
    expect(out.map((g) => g.transform.e)).toEqual(glyphs.map((g) => g.transform.e))
    expect(out.map((g) => g.transform.f)).toEqual(glyphs.map((g) => g.transform.f))
  })

  it('presets apply expected parameter sets', () => {
    const neat = applyMotionPreset('neat', 1)
    expect(neat.baselineDrift).toBe(0.04)
    expect(neat.enabled).toBe(true)
    const none = applyMotionPreset('none', 1)
    expect(none.enabled).toBe(false)
  })

  it('enabled motion alters glyph transforms', () => {
    const config = { ...createDefaultWritingMotion(), seed: 7, enabled: true, amount: 0.8 }
    const glyphs = makeGlyphs(4)
    const out = applyWritingMotion(glyphs, config, createRngFactory(7))
    const moved = out.some(
      (g, i) =>
        g.transform.e !== glyphs[i].transform.e ||
        g.transform.f !== glyphs[i].transform.f ||
        g.transform.a !== glyphs[i].transform.a,
    )
    expect(moved).toBe(true)
  })
})
