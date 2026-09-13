/**
 * @vitest-environment jsdom
 */
import { describe, expect, it } from 'vitest'
import {
  applyReveal,
  applyIntroOutroPauses,
  buildRevealSchedule,
  collectGlyphs,
  glyphRevealMeta,
  revealedCountAtTime,
  scaleRevealSchedule,
} from '@/lib/animation/writingReveal'
import { totalFramesForDuration } from '@/lib/animation/AnimationRenderer'

function makeGlyphEl(attrs: {
  idx: number
  x: number
  y: number
  w?: number
  blockId?: string
  writeDir?: 'rtl' | 'ltr'
  line?: number
  role?: string
}): SVGElement {
  const ns = 'http://www.w3.org/2000/svg'
  const g = document.createElementNS(ns, 'path')
  g.setAttribute('class', 'ink-glyph')
  g.setAttribute('data-ink-glyph', '1')
  g.setAttribute('data-glyph-index', String(attrs.idx))
  g.setAttribute('data-line-index', String(attrs.line ?? 0))
  g.setAttribute('data-x', String(attrs.x))
  g.setAttribute('data-y', String(attrs.y))
  g.setAttribute('data-w', String(attrs.w ?? 10))
  if (attrs.role) g.setAttribute('data-role', attrs.role)
  const group = document.createElementNS(ns, 'g')
  group.setAttribute('data-block-id', attrs.blockId ?? 'b1')
  if (attrs.writeDir) group.setAttribute('data-write-dir', attrs.writeDir)
  group.appendChild(g)
  return g
}

describe('collectGlyphs writing order', () => {
  it('RTL: reveals right→left within a line (visual LTR indices reversed), then next line', () => {
    const host = document.createElement('div')
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    host.appendChild(svg)

    // Visual LTR storage: idx 0 left, idx 1 right — RTL write starts at idx 1
    const left = makeGlyphEl({ idx: 0, x: 10, y: 40, writeDir: 'rtl', line: 0 })
    const right = makeGlyphEl({ idx: 1, x: 80, y: 40, writeDir: 'rtl', line: 0 })
    const below = makeGlyphEl({ idx: 2, x: 80, y: 80, writeDir: 'rtl', line: 1 })
    for (const el of [left, right, below]) {
      svg.appendChild(el.parentNode as Element)
    }

    const ordered = collectGlyphs(host, 'rtl')
    expect(ordered.map((el) => el.getAttribute('data-glyph-index'))).toEqual([
      '1', // rightmost first
      '0',
      '2', // next line
    ])
  })

  it('does not split a line when diacritic y or motion y differs from bases', () => {
    const host = document.createElement('div')
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    host.appendChild(svg)
    // Same layout line; mark sits above; bases have motion-like y drift
    const L = makeGlyphEl({ idx: 0, x: 40, y: 40, writeDir: 'rtl', line: 0, role: 'letter' })
    const M = makeGlyphEl({ idx: 1, x: 40, y: 28, writeDir: 'rtl', line: 0, role: 'diacritic' })
    const R = makeGlyphEl({ idx: 2, x: 80, y: 52, writeDir: 'rtl', line: 0, role: 'letter' })
    for (const el of [L, M, R]) svg.appendChild(el.parentNode as Element)

    const ordered = collectGlyphs(host, 'rtl', 'withCharacter')
    // One line RTL: right unit then left unit (mark stays with left base)
    expect(ordered.map((el) => el.getAttribute('data-glyph-index'))).toEqual(['2', '0', '1'])
  })

  it('LTR: reveals left→right by ascending glyph index', () => {
    const host = document.createElement('div')
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    host.appendChild(svg)
    const left = makeGlyphEl({ idx: 0, x: 10, y: 40, writeDir: 'ltr' })
    const right = makeGlyphEl({ idx: 1, x: 80, y: 40, writeDir: 'ltr' })
    for (const el of [left, right]) {
      svg.appendChild(el.parentNode as Element)
    }
    const ordered = collectGlyphs(host, 'ltr')
    expect(ordered.map((el) => el.getAttribute('data-glyph-index'))).toEqual(['0', '1'])
  })

  it('keeps block document order', () => {
    const host = document.createElement('div')
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    host.appendChild(svg)
    const a = makeGlyphEl({ idx: 0, x: 50, y: 20, blockId: 'block-a', writeDir: 'ltr' })
    const b = makeGlyphEl({ idx: 1, x: 50, y: 20, blockId: 'block-b', writeDir: 'ltr' })
    svg.appendChild(a.parentNode as Element)
    svg.appendChild(b.parentNode as Element)
    const ordered = collectGlyphs(host, 'ltr')
    expect(ordered[0]!.getAttribute('data-glyph-index')).toBe('0')
    expect(ordered[1]!.getAttribute('data-glyph-index')).toBe('1')
  })

  it('afterLetters RTL: bases right→left, then marks in same writing order', () => {
    const host = document.createElement('div')
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    host.appendChild(svg)
    // Visual LTR: left letter idx0, right letter idx2
    const letterL = makeGlyphEl({ idx: 0, x: 40, y: 10, writeDir: 'rtl' })
    letterL.setAttribute('data-role', 'letter')
    const markL = makeGlyphEl({ idx: 1, x: 40, y: 4, writeDir: 'rtl' })
    markL.setAttribute('data-role', 'diacritic')
    const letterR = makeGlyphEl({ idx: 2, x: 80, y: 10, writeDir: 'rtl' })
    letterR.setAttribute('data-role', 'letter')
    const markR = makeGlyphEl({ idx: 3, x: 80, y: 4, writeDir: 'rtl' })
    markR.setAttribute('data-role', 'diacritic')
    for (const el of [letterL, markL, letterR, markR]) {
      svg.appendChild(el.parentNode as Element)
    }

    const ordered = collectGlyphs(host, 'rtl', 'afterLetters')
    expect(ordered.map((el) => el.getAttribute('data-glyph-index'))).toEqual([
      '2', // right letter first
      '0',
      '3', // right mark, then left mark
      '1',
    ])
  })

  it('withCharacter RTL: each unit right→left with mark after its base', () => {
    const host = document.createElement('div')
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    host.appendChild(svg)
    const letterL = makeGlyphEl({ idx: 0, x: 40, y: 10, writeDir: 'rtl' })
    letterL.setAttribute('data-role', 'letter')
    const markL = makeGlyphEl({ idx: 1, x: 40, y: 10, writeDir: 'rtl' })
    markL.setAttribute('data-role', 'diacritic')
    const letterR = makeGlyphEl({ idx: 2, x: 80, y: 10, writeDir: 'rtl' })
    letterR.setAttribute('data-role', 'letter')
    const markR = makeGlyphEl({ idx: 3, x: 80, y: 10, writeDir: 'rtl' })
    markR.setAttribute('data-role', 'diacritic')
    for (const el of [letterL, markL, letterR, markR]) {
      svg.appendChild(el.parentNode as Element)
    }

    const ordered = collectGlyphs(host, 'rtl', 'withCharacter')
    expect(ordered.map((el) => el.getAttribute('data-glyph-index'))).toEqual([
      '2',
      '3',
      '0',
      '1',
    ])
  })
})

function makeImageEl(attrs: {
  idx: number
  x: number
  y: number
  blockId?: string
}): SVGElement {
  const ns = 'http://www.w3.org/2000/svg'
  const img = document.createElementNS(ns, 'image')
  img.setAttribute('class', 'ink-glyph')
  img.setAttribute('data-ink-glyph', '1')
  img.setAttribute('data-ink-image', '1')
  img.setAttribute('data-glyph-index', String(attrs.idx))
  img.setAttribute('data-x', String(attrs.x))
  img.setAttribute('data-y', String(attrs.y))
  const group = document.createElementNS(ns, 'g')
  group.setAttribute('data-block-id', attrs.blockId ?? 'sig')
  group.setAttribute('data-write-dir', 'ltr')
  group.appendChild(img)
  return img
}

describe('applyReveal', () => {
  it('sets opacity for animating glyphs', () => {
    const host = document.createElement('div')
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    host.appendChild(svg)
    const a = makeGlyphEl({ idx: 0, x: 10, y: 10, writeDir: 'ltr' })
    const b = makeGlyphEl({ idx: 1, x: 20, y: 10, writeDir: 'ltr' })
    svg.appendChild(a.parentNode as Element)
    svg.appendChild(b.parentNode as Element)
    const glyphs = collectGlyphs(host, 'ltr')
    applyReveal(glyphs, 1, true)
    expect(glyphs[0]!.getAttribute('data-shown')).toBe('1')
    expect(glyphs[1]!.getAttribute('data-shown')).toBe('0')
    applyReveal(glyphs, Infinity, false)
    expect(glyphs[0]!.hasAttribute('data-shown')).toBe(false)
  })

  it('soft-fades and wipes image signatures; clears on stop', () => {
    const host = document.createElement('div')
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    host.appendChild(svg)
    const img = makeImageEl({ idx: 0, x: 40, y: 20 })
    svg.appendChild(img.parentNode as Element)
    const glyphs = collectGlyphs(host, 'ltr')
    applyReveal(glyphs, 0.4, true)
    const opacity = Number(glyphs[0]!.style.opacity)
    expect(opacity).toBeGreaterThan(0.2)
    expect(opacity).toBeLessThan(1)
    expect(glyphs[0]!.style.clipPath).toContain('inset')
    expect(glyphs[0]!.getAttribute('data-shown')).toBe('1')
    applyReveal(glyphs, 1, true)
    expect(glyphs[0]!.style.opacity).toBe('1')
    expect(glyphs[0]!.style.clipPath).toBe('')
    applyReveal(glyphs, Infinity, false)
    expect(glyphs[0]!.style.opacity).toBe('')
    expect(glyphs[0]!.style.clipPath).toBe('')
    expect(glyphs[0]!.hasAttribute('data-shown')).toBe(false)
  })

  it('soft-fades path glyphs with LTR wipe while count is fractional', () => {
    const host = document.createElement('div')
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    host.appendChild(svg)
    const a = makeGlyphEl({ idx: 0, x: 10, y: 10, writeDir: 'ltr' })
    const b = makeGlyphEl({ idx: 1, x: 20, y: 10, writeDir: 'ltr' })
    svg.appendChild(a.parentNode as Element)
    svg.appendChild(b.parentNode as Element)
    const glyphs = collectGlyphs(host, 'ltr')
    applyReveal(glyphs, 1.7, true)
    expect(glyphs[0]!.style.opacity).toBe('1')
    expect(Number(glyphs[1]!.style.opacity)).toBeGreaterThan(0.5)
    expect(Number(glyphs[1]!.style.opacity)).toBeLessThan(1)
    expect(glyphs[1]!.style.clipPath).toContain('inset(0')
    // LTR wipe hides from the right (smoothstep mid-progress)
    expect(glyphs[1]!.style.clipPath).toMatch(/inset\(0 [\d.]+% 0 0\)/)
  })

  it('uses RTL wipe direction for rtl blocks', () => {
    const host = document.createElement('div')
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    host.appendChild(svg)
    const a = makeGlyphEl({ idx: 0, x: 80, y: 10, writeDir: 'rtl' })
    svg.appendChild(a.parentNode as Element)
    const glyphs = collectGlyphs(host, 'rtl')
    applyReveal(glyphs, 0.5, true)
    // smoothstep(0.5) === 0.5 → 50% still hidden
    expect(glyphs[0]!.style.clipPath).toMatch(/inset\(0 0 0 50\.000%\)/)
  })
})

describe('buildRevealSchedule', () => {
  it('same seed yields identical pause pattern', () => {
    const a = buildRevealSchedule({
      glyphCount: 40,
      speed: 1,
      pauseBetweenLines: true,
      naturalPauses: true,
      seed: 99,
    })
    const b = buildRevealSchedule({
      glyphCount: 40,
      speed: 1,
      pauseBetweenLines: true,
      naturalPauses: true,
      seed: 99,
    })
    expect(a.revealAtMs).toEqual(b.revealAtMs)
    expect(a.durationMs).toBe(b.durationMs)
  })

  it('higher speed shortens duration', () => {
    const slow = buildRevealSchedule({
      glyphCount: 20,
      speed: 0.5,
      pauseBetweenLines: false,
      naturalPauses: false,
      seed: 1,
    })
    const fast = buildRevealSchedule({
      glyphCount: 20,
      speed: 2,
      pauseBetweenLines: false,
      naturalPauses: false,
      seed: 1,
    })
    expect(fast.durationMs).toBeLessThan(slow.durationMs)
  })

  it('revealedCountAtTime is monotonic', () => {
    const schedule = buildRevealSchedule({
      glyphCount: 10,
      speed: 1,
      pauseBetweenLines: false,
      naturalPauses: false,
      seed: 1,
    })
    let prev = 0
    for (let t = 0; t <= schedule.durationMs + 50; t += 10) {
      const c = revealedCountAtTime(schedule, t)
      expect(c).toBeGreaterThanOrEqual(prev)
      prev = c
    }
    expect(revealedCountAtTime(schedule, schedule.durationMs)).toBe(10)
  })

  it('totalFramesForDuration scales with fps', () => {
    expect(totalFramesForDuration(1000, 24)).toBe(24)
    expect(totalFramesForDuration(1000, 30)).toBe(30)
    expect(totalFramesForDuration(0, 24)).toBe(1)
  })

  it('adds real line pauses from geometry Δy', () => {
    const glyphs = [
      { x: 10, y: 20, w: 8, dir: 'ltr' as const },
      { x: 20, y: 20, w: 8, dir: 'ltr' as const },
      { x: 10, y: 48, w: 8, dir: 'ltr' as const },
    ]
    const withLines = buildRevealSchedule({
      glyphCount: 3,
      speed: 1,
      pauseBetweenLines: true,
      naturalPauses: false,
      seed: 1,
      glyphs,
    })
    const noLines = buildRevealSchedule({
      glyphCount: 3,
      speed: 1,
      pauseBetweenLines: false,
      naturalPauses: false,
      seed: 1,
      glyphs,
    })
    expect(withLines.durationMs).toBeGreaterThan(noLines.durationMs)
  })

  it('scaleRevealSchedule compresses when target is shorter', () => {
    const natural = buildRevealSchedule({
      glyphCount: 20,
      speed: 1,
      pauseBetweenLines: false,
      naturalPauses: false,
      seed: 2,
    })
    const scaled = scaleRevealSchedule(natural, natural.durationMs / 2)
    expect(scaled.durationMs).toBeCloseTo(natural.durationMs / 2, 5)
    expect(revealedCountAtTime(scaled, scaled.durationMs)).toBe(20)
  })

  it('scaleRevealSchedule holds (does not stretch) when target is longer', () => {
    const natural = buildRevealSchedule({
      glyphCount: 8,
      speed: 1,
      pauseBetweenLines: false,
      naturalPauses: false,
      seed: 3,
    })
    const scaled = scaleRevealSchedule(natural, natural.durationMs * 2)
    expect(scaled.durationMs).toBe(natural.durationMs * 2)
    expect(scaled.revealAtMs).toEqual(natural.revealAtMs)
    expect(revealedCountAtTime(scaled, natural.durationMs)).toBe(8)
  })

  it('applyIntroOutroPauses keeps first second empty and last second fully revealed', () => {
    const writing = buildRevealSchedule({
      glyphCount: 8,
      speed: 1,
      pauseBetweenLines: false,
      naturalPauses: false,
      seed: 1,
    })
    const schedule = applyIntroOutroPauses(writing, 1000, 1000)
    expect(schedule.durationMs).toBe(writing.durationMs + 2000)
    expect(revealedCountAtTime(schedule, 0)).toBe(0)
    expect(revealedCountAtTime(schedule, 999)).toBe(0)
    expect(revealedCountAtTime(schedule, 1000 + writing.durationMs)).toBeGreaterThanOrEqual(8)
    expect(revealedCountAtTime(schedule, schedule.durationMs - 1)).toBeGreaterThanOrEqual(8)
  })

  it('glyphRevealMeta reads data-w', () => {
    const host = document.createElement('div')
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    host.appendChild(svg)
    const a = makeGlyphEl({ idx: 0, x: 10, y: 10, w: 22, writeDir: 'ltr' })
    svg.appendChild(a.parentNode as Element)
    const glyphs = collectGlyphs(host, 'ltr')
    expect(glyphRevealMeta(glyphs, 'ltr')[0]!.w).toBe(22)
  })
})
