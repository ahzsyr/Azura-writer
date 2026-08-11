import { describe, expect, it, beforeEach } from 'vitest'
import {
  containsArabic,
  resetHarfBuzzForTests,
  resolveHarfBuzzModuleUrl,
  shapeArabicFallback,
} from '@/lib/typography/HarfBuzz'

describe('HarfBuzz load helpers', () => {
  beforeEach(() => {
    resetHarfBuzzForTests()
  })

  it('resolves vendor module against page origin (not a relative nest)', () => {
    expect(resolveHarfBuzzModuleUrl('https://app.example.com/editor')).toBe(
      'https://app.example.com/vendor/harfbuzz/index.mjs',
    )
    expect(resolveHarfBuzzModuleUrl('https://app.example.com/editor/')).toBe(
      'https://app.example.com/vendor/harfbuzz/index.mjs',
    )
  })

  it('detects Arabic', () => {
    expect(containsArabic('Hello')).toBe(false)
    expect(containsArabic('أهلاً')).toBe(true)
  })

  it('fallback returns one glyph per code point without joining', () => {
    const text = 'با'
    const glyphs = shapeArabicFallback(
      text,
      (cp) => cp,
      () => 500,
      'rtl',
    )
    expect(glyphs).toHaveLength(2)
    // RTL fallback reverses for visual LTR placement
    expect(glyphs[0]!.glyphId).toBe('ا'.codePointAt(0))
    expect(glyphs[1]!.glyphId).toBe('ب'.codePointAt(0))
  })
})
