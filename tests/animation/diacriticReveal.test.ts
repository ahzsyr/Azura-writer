/**
 * @vitest-environment jsdom
 */
import { describe, expect, it } from 'vitest'
import {
  buildRevealSchedule,
  collectGlyphs,
  glyphRevealMeta,
  type GlyphRevealMeta,
  type GlyphRole,
} from '@/lib/animation/writingReveal'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeGlyphEl(attrs: {
  idx: number
  x: number
  y: number
  w?: number
  role?: GlyphRole
  blockId?: string
  writeDir?: 'rtl' | 'ltr'
  line?: number
}): SVGElement {
  const ns = 'http://www.w3.org/2000/svg'
  const el = document.createElementNS(ns, 'path')
  el.setAttribute('class', 'ink-glyph')
  el.setAttribute('data-ink-glyph', '1')
  el.setAttribute('data-glyph-index', String(attrs.idx))
  el.setAttribute('data-line-index', String(attrs.line ?? 0))
  el.setAttribute('data-x', String(attrs.x))
  el.setAttribute('data-y', String(attrs.y))
  el.setAttribute('data-w', String(attrs.w ?? 10))
  if (attrs.role) el.setAttribute('data-role', attrs.role)
  const group = document.createElementNS(ns, 'g')
  group.setAttribute('data-block-id', attrs.blockId ?? 'b1')
  if (attrs.writeDir) group.setAttribute('data-write-dir', attrs.writeDir)
  group.appendChild(el)
  return el
}

/** Build a schedule from a simple role sequence. No geometry — mocked via GlyphRevealMeta. */
function scheduleFromMeta(
  metas: GlyphRevealMeta[],
  diacriticDelay?: number,
) {
  return buildRevealSchedule({
    glyphCount: metas.length,
    speed: 1,
    pauseBetweenLines: false,
    naturalPauses: false,
    seed: 0,
    glyphs: metas,
    diacriticDelay,
  })
}

function letterMeta(overrides?: Partial<GlyphRevealMeta>): GlyphRevealMeta {
  return { x: 100, y: 0, w: 10, dir: 'rtl', role: 'letter', ...overrides }
}

function diacriticMeta(overrides?: Partial<GlyphRevealMeta>): GlyphRevealMeta {
  return { x: 100, y: 0, w: 4, dir: 'rtl', role: 'diacritic', ...overrides }
}

// ---------------------------------------------------------------------------
// Schedule policy tests
// ---------------------------------------------------------------------------

describe('buildRevealSchedule diacritic timing', () => {
  it('diacriticDelay: 0 — mark appears at the same time as its base letter', () => {
    const metas = [letterMeta({ x: 200 }), diacriticMeta({ x: 200 })]
    const schedule = scheduleFromMeta(metas, 0)
    // base letter at revealAtMs[0]; mark with delay=0 adds 0ms
    expect(schedule.revealAtMs[1]).toBe(schedule.revealAtMs[0])
  })

  it('diacriticDelay: 1 — mark gets exactly one baseDelayMs added', () => {
    const metas = [letterMeta({ x: 200 }), diacriticMeta({ x: 200 })]
    const schedule = scheduleFromMeta(metas, 1)
    const gap = schedule.revealAtMs[1]! - schedule.revealAtMs[0]!
    expect(gap).toBeCloseTo(schedule.baseDelayMs, 6)
  })

  it('diacriticDelay: 0.3 (default) — mark gets 0.3 × baseDelayMs', () => {
    const metas = [letterMeta({ x: 200 }), diacriticMeta({ x: 200 })]
    const schedule = scheduleFromMeta(metas, 0.3)
    const gap = schedule.revealAtMs[1]! - schedule.revealAtMs[0]!
    expect(gap).toBeCloseTo(schedule.baseDelayMs * 0.3, 6)
  })

  it('diacriticDelay defaults to 0.3 when undefined', () => {
    const metas = [letterMeta({ x: 200 }), diacriticMeta({ x: 200 })]
    const explicitSchedule = scheduleFromMeta(metas, 0.3)
    const defaultSchedule = scheduleFromMeta(metas, undefined)
    expect(defaultSchedule.revealAtMs[1]).toBeCloseTo(explicitSchedule.revealAtMs[1]!, 6)
  })

  it('diacritics between letters keep surrounding letter timing intact', () => {
    // letter, diacritic, letter — the two letter gaps should be standard
    const metas = [
      letterMeta({ x: 300 }),
      diacriticMeta({ x: 300 }),
      letterMeta({ x: 200 }),
    ]
    const schedule = scheduleFromMeta(metas, 0.3)
    // Second letter must appear after the diacritic
    expect(schedule.revealAtMs[2]!).toBeGreaterThan(schedule.revealAtMs[1]!)
    // Second letter gap should be full base-delay range, not the tiny mark gap
    const markGap = schedule.revealAtMs[1]! - schedule.revealAtMs[0]!
    const letterGap = schedule.revealAtMs[2]! - schedule.revealAtMs[1]!
    expect(letterGap).toBeGreaterThan(markGap)
  })

  it('multiple consecutive diacritics each add their fractional delay', () => {
    const delay = 0.25
    const metas = [
      letterMeta({ x: 200 }),
      diacriticMeta({ x: 200 }),
      diacriticMeta({ x: 200 }),
    ]
    const schedule = scheduleFromMeta(metas, delay)
    const gap1 = schedule.revealAtMs[1]! - schedule.revealAtMs[0]!
    const gap2 = schedule.revealAtMs[2]! - schedule.revealAtMs[1]!
    expect(gap1).toBeCloseTo(schedule.baseDelayMs * delay, 6)
    expect(gap2).toBeCloseTo(schedule.baseDelayMs * delay, 6)
  })

  it('diacriticDelay is clamped to [0, 1]', () => {
    const metas = [letterMeta({ x: 200 }), diacriticMeta({ x: 200 })]
    const overSchedule = scheduleFromMeta(metas, 5)
    const clampedSchedule = scheduleFromMeta(metas, 1)
    expect(overSchedule.revealAtMs[1]).toBeCloseTo(clampedSchedule.revealAtMs[1]!, 6)

    const negSchedule = scheduleFromMeta(metas, -1)
    const zeroSchedule = scheduleFromMeta(metas, 0)
    expect(negSchedule.revealAtMs[1]).toBeCloseTo(zeroSchedule.revealAtMs[1]!, 6)
  })

  it('all-letter schedule is unaffected by diacriticDelay setting', () => {
    const metas = [letterMeta({ x: 300 }), letterMeta({ x: 200 })]
    const noDelay = scheduleFromMeta(metas, 0)
    const withDelay = scheduleFromMeta(metas, 1)
    // Pure-letter schedules should be identical regardless of diacriticDelay
    expect(noDelay.revealAtMs).toEqual(withDelay.revealAtMs)
  })
})

// ---------------------------------------------------------------------------
// collectGlyphs sort: diacritic follows base letter
// ---------------------------------------------------------------------------

describe('collectGlyphs diacritic modes', () => {
  it('withCharacter: mark stays with its base after RTL unit reverse', () => {
    const ns = 'http://www.w3.org/2000/svg'
    const host = document.createElement('div')
    const svg = document.createElementNS(ns, 'svg')

    const base = makeGlyphEl({ idx: 0, x: 100, y: 0, role: 'letter', writeDir: 'rtl' })
    const mark = makeGlyphEl({ idx: 1, x: 101, y: 0, role: 'diacritic', writeDir: 'rtl' })

    const group = base.closest('[data-block-id]') as SVGElement
    const markGroup = mark.closest('[data-block-id]') as SVGElement
    svg.appendChild(group)
    svg.appendChild(markGroup)
    host.appendChild(svg)

    const glyphs = collectGlyphs(host, 'rtl', 'withCharacter')
    const roles = glyphs.map((el) => el.getAttribute('data-role'))
    expect(roles).toEqual(['letter', 'diacritic'])
  })

  it('afterLetters (default): all letters before all diacritics in RTL writing order', () => {
    const ns = 'http://www.w3.org/2000/svg'
    const host = document.createElement('div')
    const svg = document.createElementNS(ns, 'svg')

    // Visual LTR indices: left=0, right=2
    const letterA = makeGlyphEl({ idx: 0, x: 100, y: 0, role: 'letter', writeDir: 'rtl' })
    const markA = makeGlyphEl({ idx: 1, x: 100, y: 0, role: 'diacritic', writeDir: 'rtl' })
    const letterB = makeGlyphEl({ idx: 2, x: 200, y: 0, role: 'letter', writeDir: 'rtl' })
    const markB = makeGlyphEl({ idx: 3, x: 200, y: 0, role: 'diacritic', writeDir: 'rtl' })

    for (const el of [letterA, markA, letterB, markB]) {
      svg.appendChild(el.closest('[data-block-id]') as SVGElement)
    }
    host.appendChild(svg)

    const glyphs = collectGlyphs(host, 'rtl') // default afterLetters
    expect(glyphs.map((el) => el.getAttribute('data-glyph-index'))).toEqual([
      '2',
      '0',
      '3',
      '1',
    ])
    const roles = glyphs.map((el) => el.getAttribute('data-role'))
    expect(roles).toEqual(['letter', 'letter', 'diacritic', 'diacritic'])
  })

  it('glyphRevealMeta populates role from data-role attribute', () => {
    const ns = 'http://www.w3.org/2000/svg'
    const host = document.createElement('div')
    const svg = document.createElementNS(ns, 'svg')

    const base = makeGlyphEl({ idx: 0, x: 100, y: 0, role: 'letter' })
    const mark = makeGlyphEl({ idx: 1, x: 100, y: 0, role: 'diacritic' })
    const group = base.closest('[data-block-id]') as SVGElement
    const markGroup = mark.closest('[data-block-id]') as SVGElement
    svg.appendChild(group)
    svg.appendChild(markGroup)
    host.appendChild(svg)

    const glyphs = collectGlyphs(host, 'rtl')
    const meta = glyphRevealMeta(glyphs, 'rtl')
    const roles = meta.map((m) => m.role)
    expect(roles).toContain('letter')
    expect(roles).toContain('diacritic')
  })

  it('glyphs without data-role attribute get undefined role', () => {
    const ns = 'http://www.w3.org/2000/svg'
    const host = document.createElement('div')
    const svg = document.createElementNS(ns, 'svg')
    const el = makeGlyphEl({ idx: 0, x: 100, y: 0 }) // no role attr
    svg.appendChild(el.closest('[data-block-id]') as SVGElement)
    host.appendChild(svg)

    const glyphs = collectGlyphs(host, 'rtl')
    const meta = glyphRevealMeta(glyphs, 'rtl')
    expect(meta[0]?.role).toBeUndefined()
  })
})
