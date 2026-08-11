// @vitest-environment jsdom
/**
 * Tests for prefers-reduced-motion behaviour.
 *
 * The reduced-motion guard in Preview.tsx calls:
 *   window.matchMedia('(prefers-reduced-motion: reduce)').matches
 *
 * When true, the Write animation skips the rAF loop and immediately calls
 * applyReveal(glyphs, Infinity, false) so all glyphs are visible.
 *
 * These tests verify:
 *  1. matchMedia mock shape is correct (what Preview.tsx consumes)
 *  2. applyReveal(glyphs, Infinity, false) clears all reveal styles
 *  3. applyReveal(glyphs, 0, true)   hides all glyphs (start of animation)
 *  4. The guard logic — a pure function extracted from the Preview effect
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { applyReveal } from '@/lib/animation/writingReveal'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeGlyphEl(dir: 'ltr' | 'rtl' = 'rtl'): SVGElement {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'g') as unknown as SVGElement
  el.setAttribute('data-dir', dir)
  el.setAttribute('data-glyph-index', '0')
  el.setAttribute('data-ink-glyph', '1')
  // Simulate inline reveal styles applied previously
  el.style.setProperty('opacity', '0.5', 'important')
  el.style.setProperty('clip-path', 'inset(0 50% 0 0)', 'important')
  return el
}

function mockMatchMedia(matches: boolean) {
  const impl = (query: string): MediaQueryList => ({
    matches: query === '(prefers-reduced-motion: reduce)' ? matches : false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  })
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: impl,
  })
  return impl
}

/** Simulates the guard logic from Preview.tsx. Returns true when animation should be skipped. */
function shouldSkipAnimation(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

afterEach(() => {
  vi.restoreAllMocks()
})

describe('prefers-reduced-motion guard', () => {
  it('returns false when matchMedia says no preference', () => {
    mockMatchMedia(false)
    expect(shouldSkipAnimation()).toBe(false)
  })

  it('returns true when matchMedia says reduce', () => {
    mockMatchMedia(true)
    expect(shouldSkipAnimation()).toBe(true)
  })

  it('matchMedia is called with the correct query string', () => {
    const calls: string[] = []
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: (query: string) => {
        calls.push(query)
        return { matches: false, media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(() => false) }
      },
    })
    shouldSkipAnimation()
    expect(calls).toContain('(prefers-reduced-motion: reduce)')
  })
})

describe('applyReveal — reduced-motion finished state', () => {
  it('applyReveal(glyphs, Infinity, false) clears all inline reveal styles', () => {
    const glyphs = [makeGlyphEl('rtl'), makeGlyphEl('ltr')]
    applyReveal(glyphs, Infinity, false)

    for (const el of glyphs) {
      // animating=false → clearRevealStyles is called, so no forced opacity/clip
      expect(el.style.getPropertyValue('opacity')).toBe('')
      expect(el.style.getPropertyValue('clip-path')).toBe('')
    }
  })

  it('applyReveal(glyphs, 0, true) hides all glyphs at start of animation', () => {
    const glyphs = [makeGlyphEl('rtl'), makeGlyphEl('ltr')]
    applyReveal(glyphs, 0, true)

    for (const el of glyphs) {
      expect(el.style.getPropertyPriority('opacity')).toBe('important')
      expect(el.style.getPropertyValue('opacity')).toBe('0')
    }
  })

  it('applyReveal(glyphs, glyphs.length, true) reveals all glyphs', () => {
    const glyphs = [makeGlyphEl('rtl'), makeGlyphEl('ltr')]
    applyReveal(glyphs, glyphs.length, true)

    for (const el of glyphs) {
      const opacity = Number(el.style.getPropertyValue('opacity'))
      expect(opacity).toBeGreaterThan(0.98)
    }
  })

  it('reduced-motion scenario: skip loop → apply Infinity → all glyphs fully visible', () => {
    mockMatchMedia(true)
    const glyphs = [makeGlyphEl('rtl'), makeGlyphEl('rtl'), makeGlyphEl('rtl')]

    // Simulate the guard in Preview.tsx:
    if (shouldSkipAnimation()) {
      applyReveal(glyphs, Infinity, false)
    }

    for (const el of glyphs) {
      // Styles cleared → browser defaults → glyphs naturally visible
      expect(el.style.getPropertyValue('opacity')).toBe('')
      expect(el.style.getPropertyValue('clip-path')).toBe('')
    }
  })

  it('normal mode: animation starts → glyphs start hidden', () => {
    mockMatchMedia(false)
    const glyphs = [makeGlyphEl('rtl'), makeGlyphEl('rtl')]

    if (!shouldSkipAnimation()) {
      applyReveal(glyphs, 0, true) // kick-off: hide all
    }

    for (const el of glyphs) {
      expect(el.style.getPropertyValue('opacity')).toBe('0')
    }
  })
})
