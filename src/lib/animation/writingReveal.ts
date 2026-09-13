/**
 * Shared writing-order glyph reveal for Preview Write animation and video export.
 *
 * Layout stores glyphs in visual LTR (`data-glyph-index` rises left→right).
 * Write animation reorders by `data-write-dir`:
 * - LTR: left→right within each line
 * - RTL: right→left within each line (reverse letter units)
 * Lines always go top→bottom. Index (not motion-offset x) drives order so
 * handwriting motion cannot scramble the sequence.
 *
 * Diacritic modes:
 * - afterLetters (default): all base glyphs first, then all harakat
 * - withCharacter: each mark stays with its base letter unit
 *
 * Schedule still uses geometry (line breaks, gaps, width) for natural timing.
 */

import { createRng } from '@/lib/random/RNG'

export type WriteDir = 'rtl' | 'ltr'
export type GlyphRole = 'letter' | 'diacritic' | 'punctuation' | 'other'
/** How harakat are ordered relative to base letters in the Write animation. */
export type DiacriticMode = 'afterLetters' | 'withCharacter'

export type GlyphRevealMeta = {
  x: number
  y: number
  w: number
  dir: WriteDir
  role?: GlyphRole
}

const LINE_TOL = 18
/** Gap in pt (data-x space) that counts as a word break. */
const WORD_GAP = 14

type GlyphEntry = {
  el: SVGElement
  blockOrd: number
  dir: WriteDir
  x: number
  y: number
  idx: number
  line: number
  role: GlyphRole | undefined
}

function readRole(el: SVGElement): GlyphRole | undefined {
  const v = el.getAttribute('data-role')
  if (v === 'diacritic' || v === 'punctuation' || v === 'other') return v
  if (v === 'letter') return 'letter'
  return undefined
}

function isDiacritic(role: GlyphRole | undefined): boolean {
  return role === 'diacritic'
}

/**
 * Group a visual-LTR index-sorted line into base+mark units.
 * Contiguous diacritics after a base stay with that base.
 * Leading orphan diacritics form their own unit.
 */
function buildLetterUnits(line: GlyphEntry[]): GlyphEntry[][] {
  const units: GlyphEntry[][] = []
  let i = 0
  while (i < line.length) {
    const el = line[i]!
    if (isDiacritic(el.role)) {
      units.push([el])
      i++
      continue
    }
    const unit: GlyphEntry[] = [el]
    i++
    while (i < line.length && isDiacritic(line[i]!.role)) {
      unit.push(line[i]!)
      i++
    }
    units.push(unit)
  }
  return units
}

/**
 * Split block glyphs into lines (top→bottom).
 * Prefer layout `data-line-index` (immune to motion/diacritic y).
 * Fallback: consecutive base-glyph y jumps only (never diacritic y).
 */
function splitIntoLines(block: GlyphEntry[]): GlyphEntry[][] {
  if (!block.length) return []
  const sorted = [...block].sort((a, b) => a.idx - b.idx)

  const hasLineAttr = sorted.some((e) => e.el.hasAttribute('data-line-index'))
  if (hasLineAttr) {
    const byLine = new Map<number, GlyphEntry[]>()
    for (const e of sorted) {
      const list = byLine.get(e.line)
      if (list) list.push(e)
      else byLine.set(e.line, [e])
    }
    return [...byLine.keys()]
      .sort((a, b) => a - b)
      .map((k) => byLine.get(k)!)
  }

  // Fallback for older markup without data-line-index
  const lines: GlyphEntry[][] = []
  let current: GlyphEntry[] = []
  let prevBaseY: number | null = null
  for (const e of sorted) {
    if (isDiacritic(e.role)) {
      if (!current.length) {
        current = [e]
      } else {
        current.push(e)
      }
      continue
    }
    if (!current.length || prevBaseY === null) {
      current = [e]
      prevBaseY = e.y
      continue
    }
    if (Math.abs(e.y - prevBaseY) > LINE_TOL) {
      lines.push(current)
      current = [e]
      prevBaseY = e.y
    } else {
      current.push(e)
      prevBaseY = e.y
    }
  }
  if (current.length) lines.push(current)
  return lines
}

/**
 * Order one block for Write: lines top→bottom; within each line, LTR or RTL
 * by reversing letter units for RTL (visual LTR indices → handwriting RTL).
 */
function orderBlockForWriting(block: GlyphEntry[]): GlyphEntry[] {
  const dir = block[0]?.dir ?? 'rtl'
  const out: GlyphEntry[] = []
  for (const line of splitIntoLines(block)) {
    const units = buildLetterUnits(line)
    if (dir === 'rtl') units.reverse()
    for (const unit of units) out.push(...unit)
  }
  return out
}

/** Preserve writing order of bases, then marks, within each block. */
function reorderAfterLetters(writingOrder: GlyphEntry[]): GlyphEntry[] {
  const byBlock = new Map<number, GlyphEntry[]>()
  for (const e of writingOrder) {
    const list = byBlock.get(e.blockOrd)
    if (list) list.push(e)
    else byBlock.set(e.blockOrd, [e])
  }
  const out: GlyphEntry[] = []
  const blockOrds = [...byBlock.keys()].sort((a, b) => a - b)
  for (const ord of blockOrds) {
    const block = byBlock.get(ord)!
    const bases = block.filter((e) => !isDiacritic(e.role))
    const marks = block.filter((e) => isDiacritic(e.role))
    out.push(...bases, ...marks)
  }
  return out
}

export function collectGlyphs(
  host: ParentNode,
  fallbackDir: WriteDir = 'rtl',
  diacriticMode: DiacriticMode = 'afterLetters',
): SVGElement[] {
  const nodes = host.querySelectorAll('[data-ink-glyph="1"], .ink-glyph')

  type RawEntry = GlyphEntry & { zIndex: number }
  const entries: RawEntry[] = []
  for (const node of Array.from(nodes)) {
    const el = node as SVGElement
    const idx = Number(el.getAttribute('data-glyph-index'))
    if (!Number.isFinite(idx) || idx < 0) continue
    const x = Number(el.getAttribute('data-x'))
    const y = Number(el.getAttribute('data-y'))
    const lineRaw = Number(el.getAttribute('data-line-index'))
    const group = el.closest('[data-block-id]') as Element | null
    const blockId = group?.getAttribute('data-block-id') ?? '__default__'
    const writeDirAttr = group?.getAttribute('data-write-dir')
    const dir: WriteDir =
      writeDirAttr === 'ltr' || writeDirAttr === 'rtl' ? writeDirAttr : fallbackDir
    const zRaw = Number(group?.getAttribute('data-z-index'))
    const zIndex = Number.isFinite(zRaw) ? zRaw : 0
    entries.push({
      el,
      blockOrd: 0, // filled after z-sort
      zIndex,
      dir,
      x: Number.isFinite(x) ? x : 0,
      y: Number.isFinite(y) ? y : 0,
      idx,
      line: Number.isFinite(lineRaw) && lineRaw >= 0 ? Math.floor(lineRaw) : 0,
      role: readRole(el),
    })
  }

  // Layers panel: Top = front (higher z). Write back→front so animation follows stack order.
  const blockIdsByZ = [
    ...new Map(
      entries.map((e) => {
        const group = e.el.closest('[data-block-id]') as Element | null
        const id = group?.getAttribute('data-block-id') ?? '__default__'
        return [id, e.zIndex] as const
      }),
    ).entries(),
  ].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))

  const blockOrder = new Map<string, number>()
  blockIdsByZ.forEach(([id], i) => blockOrder.set(id, i))

  for (const e of entries) {
    const group = e.el.closest('[data-block-id]') as Element | null
    const id = group?.getAttribute('data-block-id') ?? '__default__'
    e.blockOrd = blockOrder.get(id) ?? 0
  }

  // Group by block z-order, then apply writing-direction order per block.
  const byBlock = new Map<number, GlyphEntry[]>()
  for (const e of entries) {
    const list = byBlock.get(e.blockOrd)
    if (list) list.push(e)
    else byBlock.set(e.blockOrd, [e])
  }

  const writingOrder: GlyphEntry[] = []
  const blockOrds = [...byBlock.keys()].sort((a, b) => a - b)
  for (const ord of blockOrds) {
    writingOrder.push(...orderBlockForWriting(byBlock.get(ord)!))
  }

  const ordered =
    diacriticMode === 'withCharacter'
      ? writingOrder
      : reorderAfterLetters(writingOrder)

  return ordered.map((e) => e.el)
}

/** Geometry metadata in the same order as `collectGlyphs`. */
export function glyphRevealMeta(
  glyphs: SVGElement[],
  fallbackDir: WriteDir = 'rtl',
): GlyphRevealMeta[] {
  return glyphs.map((el) => {
    const x = Number(el.getAttribute('data-x'))
    const y = Number(el.getAttribute('data-y'))
    const w = Number(el.getAttribute('data-w'))
    const group = el.closest('[data-block-id]') as Element | null
    const writeDirAttr = group?.getAttribute('data-write-dir')
    const dir: WriteDir =
      writeDirAttr === 'ltr' || writeDirAttr === 'rtl' ? writeDirAttr : fallbackDir
    return {
      x: Number.isFinite(x) ? x : 0,
      y: Number.isFinite(y) ? y : 0,
      w: Number.isFinite(w) && w > 0 ? w : 8,
      dir,
      role: readRole(el),
    }
  })
}

function writeDirOf(el: SVGElement, fallback: WriteDir = 'rtl'): WriteDir {
  const group = el.closest('[data-block-id]') as Element | null
  const attr = group?.getAttribute('data-write-dir')
  if (attr === 'ltr' || attr === 'rtl') return attr
  return fallback
}

function clearRevealStyles(el: SVGElement): void {
  el.style.removeProperty('opacity')
  el.style.removeProperty('clip-path')
  el.removeAttribute('data-shown')
}

/**
 * Apply reveal count onto ordered glyphs.
 * `count` may be fractional (soft progress between glyphs).
 * When animating=false, clears reveal styling (fully visible).
 *
 * Direction wipe carries the writing motion; opacity tracks the same
 * progress so letters appear as ink is drawn (no pop-in).
 */
export function applyReveal(
  glyphs: SVGElement[],
  count: number,
  animating: boolean,
): void {
  glyphs.forEach((el, i) => {
    if (!animating) {
      clearRevealStyles(el)
      return
    }

    const progress = Math.max(0, Math.min(1, count - i))

    if (progress <= 0) {
      el.setAttribute('data-shown', '0')
      el.style.setProperty('opacity', '0', 'important')
      const dir = writeDirOf(el)
      const clip = dir === 'rtl' ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)'
      el.style.setProperty('clip-path', clip, 'important')
      return
    }
    if (progress >= 1) {
      el.setAttribute('data-shown', '1')
      el.style.setProperty('opacity', '1', 'important')
      el.style.removeProperty('clip-path')
      return
    }

    // Smoothstep wipe — eases in/out so the leading edge doesn't stutter
    const wipe = progress * progress * (3 - 2 * progress)
    el.setAttribute('data-shown', '1')
    // Opacity leads the wipe slightly so stroke feels present while drawing
    const opacity = Math.min(1, 0.2 + wipe * 0.8)
    el.style.setProperty('opacity', String(opacity), 'important')

    const hiddenPct = ((1 - wipe) * 100).toFixed(3)
    const dir = writeDirOf(el)
    const clip =
      dir === 'rtl'
        ? `inset(0 0 0 ${hiddenPct}%)`
        : `inset(0 ${hiddenPct}% 0 0)`
    el.style.setProperty('clip-path', clip, 'important')
  })
}

export type RevealScheduleOptions = {
  glyphCount: number
  speed: number
  pauseBetweenLines: boolean
  naturalPauses: boolean
  seed?: number
  /** Per-glyph geometry in reveal order (from glyphRevealMeta). */
  glyphs?: GlyphRevealMeta[]
  /**
   * Fraction of baseDelayMs added for each diacritic (harakat) glyph.
   * 0 = mark appears simultaneously with base letter.
   * 1 = mark gets a full baseDelayMs gap (same as a regular letter).
   * Diacritics skip width/jitter — their timing is purely this fraction.
   * Default: 0.3
   */
  diacriticDelay?: number
  /**
   * Extra pause inserted after each completed letter unit (base + its diacritics).
   * Expressed as a fraction of baseDelayMs. Default: 0 (no extra pause).
   */
  letterDelay?: number
  /**
   * Multiplier applied to the inter-word pause. Default: 1.
   * Higher values create more breathing room between words.
   */
  wordPause?: number
  /**
   * Multiplier applied to the inter-line pause. Default: 1.
   * Higher values create longer pauses between lines.
   */
  linePause?: number
  /**
   * Acceleration: how much each successive letter speeds up (0..1).
   * 0 = no acceleration, 0.5 = noticeable speedup across the text.
   */
  acceleration?: number
  /**
   * Natural variation in writing speed (0..1).
   * Adds Perlin-like micro-rhythm variation per letter.
   */
  naturalVariation?: number
  /** Hold full page with no reveal before writing starts (ms). Default 0. */
  pauseBeforeMs?: number
  /** Hold completed frame after writing finishes (ms). Default 0. */
  pauseAfterMs?: number
}

export type RevealSchedule = {
  /** Cumulative time (ms) when each glyph index becomes fully visible (length = glyphCount). */
  revealAtMs: number[]
  /** Total duration until all glyphs are shown (ms). */
  durationMs: number
  baseDelayMs: number
}

/**
 * Deterministic per-glyph reveal times matching Preview Write timing.
 * baseDelay = 72 / max(0.25, speed) ms per glyph, then geometry + mild jitter.
 */
export function buildRevealSchedule(options: RevealScheduleOptions): RevealSchedule {
  const glyphCount = Math.max(0, Math.floor(options.glyphCount))
  const baseDelayMs = 72 / Math.max(0.25, options.speed)
  const diacriticDelayFrac = Math.max(0, Math.min(1, options.diacriticDelay ?? 0.3))
  const letterDelayFrac = Math.max(0, Math.min(2, options.letterDelay ?? 0))
  const wordPauseMult = Math.max(0.1, options.wordPause ?? 1)
  const linePauseMult = Math.max(0.1, options.linePause ?? 1)
  const acceleration = Math.max(0, Math.min(1, options.acceleration ?? 0))
  const naturalVariation = Math.max(0, Math.min(1, options.naturalVariation ?? 0))
  const rng = createRng(options.seed ?? 42)
  const meta = options.glyphs
  const revealAtMs: number[] = []
  let t = 0

  // Width stats for weighting (computed from non-diacritic glyphs only to
  // avoid marks skewing the distribution).
  let minW = Infinity
  let maxW = -Infinity
  if (meta?.length) {
    for (let i = 0; i < glyphCount; i++) {
      if (meta[i]?.role === 'diacritic') continue
      const w = meta[i]?.w ?? 8
      minW = Math.min(minW, w)
      maxW = Math.max(maxW, w)
    }
  }
  if (!Number.isFinite(minW) || maxW <= minW) {
    minW = 4
    maxW = 16
  }

  // Track letter unit completion: a letter unit = one non-diacritic + all its following diacritics.
  // We insert a letterDelay after the last diacritic of each unit.
  let lastBaseIdx = -1
  let pendingLetterDelay = false

  for (let i = 0; i < glyphCount; i++) {
    const g = meta?.[i]
    const prev = i > 0 ? meta?.[i - 1] : undefined

    // Acceleration factor: writing speeds up over the text.
    // At index 0: factor = 1. At last glyph: factor = 1 - acceleration * 0.5.
    const progress = glyphCount > 1 ? i / (glyphCount - 1) : 0
    const accelFactor = 1 - acceleration * progress * 0.5

    // Diacritics (harakat) are quick accents: fixed fraction of base delay,
    // no width weighting, jitter, or line/word pauses.
    if (g?.role === 'diacritic') {
      // Flush pending letter delay before the diacritic (diacritics are part of the letter unit)
      pendingLetterDelay = false
      t += baseDelayMs * diacriticDelayFrac * accelFactor
      // Consume an RNG value to keep seeds stable for non-diacritic positions.
      rng.next()
      revealAtMs.push(t)
      // Mark that a diacritic just completed — letter delay goes after the last diacritic in the run.
      pendingLetterDelay = true
      continue
    }

    // Flush letter delay from the previous letter unit (base was at lastBaseIdx).
    if (pendingLetterDelay && lastBaseIdx >= 0 && letterDelayFrac > 0) {
      t += baseDelayMs * letterDelayFrac
      pendingLetterDelay = false
    }

    lastBaseIdx = i

    let widthFactor = 1
    if (g) {
      const nw = (g.w - minW) / Math.max(1e-6, maxW - minW)
      widthFactor = 0.75 + 0.7 * Math.max(0, Math.min(1, nw))
    }

    // Mild cadence jitter — keep narrow so motion stays fluid (not stop-start).
    const baseJitter = 0.9 + rng.next() * 0.25
    // Extra natural variation (micro-rhythm like breathing).
    const variation = naturalVariation > 0
      ? 1 + rng.next() * naturalVariation * 0.35 - naturalVariation * 0.175
      : 1
    t += baseDelayMs * widthFactor * baseJitter * accelFactor * variation

    if (options.naturalPauses && rng.next() < 0.035) {
      t += baseDelayMs * (1.4 + rng.next() * 1.1)
    }

    if (prev && g) {
      if (options.pauseBetweenLines && Math.abs(g.y - prev.y) > LINE_TOL) {
        t += baseDelayMs * 4.2 * linePauseMult
      } else if (Math.abs(g.x - prev.x) > WORD_GAP) {
        t += baseDelayMs * (0.55 + rng.next() * 0.35) * wordPauseMult
      }
    }

    revealAtMs.push(t)
    // Base letter done — next glyph will flush letter delay if it is not a diacritic.
    pendingLetterDelay = letterDelayFrac > 0
  }

  return {
    revealAtMs,
    durationMs: glyphCount === 0 ? 0 : revealAtMs[glyphCount - 1]!,
    baseDelayMs,
  }
}

/**
 * Offset reveal times by an intro pause and extend total duration by an outro pause.
 * Writing cadence itself is unchanged — only the timeline envelope expands.
 */
export function applyIntroOutroPauses(
  schedule: RevealSchedule,
  pauseBeforeMs: number,
  pauseAfterMs: number,
): RevealSchedule {
  const before = Math.max(0, pauseBeforeMs)
  const after = Math.max(0, pauseAfterMs)
  if (before === 0 && after === 0) return schedule
  const revealAtMs = schedule.revealAtMs.map((t) => t + before)
  const writingMs = schedule.revealAtMs.length === 0 ? 0 : schedule.durationMs
  return {
    ...schedule,
    revealAtMs,
    durationMs: writingMs + before + after,
  }
}

/**
 * Scale a schedule so writing completes at `targetDurationMs`.
 * If target is longer than natural duration, writing finishes early and
 * the video holds the last frame for the remainder (caller uses max time).
 * If target is shorter, times are compressed so the write still finishes.
 */
export function scaleRevealSchedule(
  schedule: RevealSchedule,
  targetDurationMs: number,
): RevealSchedule {
  const target = Math.max(1, targetDurationMs)
  const natural = schedule.durationMs
  if (!schedule.revealAtMs.length || natural <= 0) {
    return { ...schedule, durationMs: target }
  }
  // Only compress when fixed duration is shorter; never stretch past natural
  // cadence (hold last frame instead — durationMs becomes target for frame count).
  if (target >= natural) {
    return { ...schedule, durationMs: target }
  }
  const scale = target / natural
  const revealAtMs = schedule.revealAtMs.map((t) => t * scale)
  return {
    revealAtMs,
    durationMs: target,
    baseDelayMs: schedule.baseDelayMs * scale,
  }
}

/**
 * How many glyphs should be visible at timeMs.
 * Returns a float so glyphs can soft-fade between slots.
 * Fractional progress is smoothstep-eased for fluid wipe motion.
 */
export function revealedCountAtTime(schedule: RevealSchedule, timeMs: number): number {
  const { revealAtMs, baseDelayMs } = schedule
  if (!revealAtMs.length) return 0

  const smoothstep = (x: number) => {
    const t = Math.max(0, Math.min(1, x))
    return t * t * (3 - 2 * t)
  }

  const firstAt = revealAtMs[0]!
  if (timeMs < firstAt) {
    const fadeIn = baseDelayMs * 2
    const start = firstAt - fadeIn
    if (timeMs <= start) return 0
    return smoothstep((timeMs - start) / Math.max(1, firstAt - start))
  }

  let lo = 0
  let hi = revealAtMs.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (revealAtMs[mid]! <= timeMs) lo = mid + 1
    else hi = mid
  }

  if (lo >= revealAtMs.length) return revealAtMs.length

  const t0 = revealAtMs[lo - 1]!
  const t1 = revealAtMs[lo]!
  const frac = smoothstep((timeMs - t0) / Math.max(1, t1 - t0))
  return lo + frac
}
