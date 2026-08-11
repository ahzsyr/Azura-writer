/**
 * Shared writing-order glyph reveal for Preview Write animation and video export.
 * Layout stores glyphs in visual LTR; Arabic handwriting reveals RTL within lines.
 *
 * All ink glyphs soft-fade with a writing-direction wipe.
 * Schedule uses geometry (line breaks, gaps, width) for more natural timing.
 */

import { createRng } from '@/lib/random/RNG'

export type WriteDir = 'rtl' | 'ltr'
export type GlyphRole = 'letter' | 'diacritic' | 'punctuation' | 'other'

export type GlyphRevealMeta = {
  x: number
  y: number
  w: number
  dir: WriteDir
  role?: GlyphRole
}

const LINE_TOL = 6
/** Gap in pt (data-x space) that counts as a word break. */
const WORD_GAP = 14
/**
 * Spatial tolerance (pt) for clustering a diacritic to its preceding base
 * letter. Marks whose centroid lands within this distance are pinned to follow
 * the preceding non-diacritic rather than sorting purely by x/y.
 */
const DIACRITIC_CLUSTER_TOL = 4

function readRole(el: SVGElement): GlyphRole | undefined {
  const v = el.getAttribute('data-role')
  if (v === 'diacritic' || v === 'punctuation' || v === 'other') return v
  if (v === 'letter') return 'letter'
  return undefined
}

export function collectGlyphs(
  host: ParentNode,
  fallbackDir: WriteDir = 'rtl',
): SVGElement[] {
  const nodes = host.querySelectorAll('[data-ink-glyph="1"], .ink-glyph')
  type Entry = {
    el: SVGElement
    blockOrd: number
    dir: WriteDir
    x: number
    y: number
    idx: number
    role: GlyphRole | undefined
  }
  const blockOrder = new Map<string, number>()
  let nextBlock = 0

  const entries: Entry[] = []
  for (const node of Array.from(nodes)) {
    const el = node as SVGElement
    const idx = Number(el.getAttribute('data-glyph-index'))
    if (!Number.isFinite(idx) || idx < 0) continue
    const x = Number(el.getAttribute('data-x'))
    const y = Number(el.getAttribute('data-y'))
    const group = el.closest('[data-block-id]') as Element | null
    const blockId = group?.getAttribute('data-block-id') ?? '__default__'
    const writeDirAttr = group?.getAttribute('data-write-dir')
    const dir: WriteDir =
      writeDirAttr === 'ltr' || writeDirAttr === 'rtl' ? writeDirAttr : fallbackDir
    if (!blockOrder.has(blockId)) blockOrder.set(blockId, nextBlock++)
    entries.push({
      el,
      blockOrd: blockOrder.get(blockId)!,
      dir,
      x: Number.isFinite(x) ? x : 0,
      y: Number.isFinite(y) ? y : 0,
      idx,
      role: readRole(el),
    })
  }

  entries.sort((a, b) => {
    if (a.blockOrd !== b.blockOrd) return a.blockOrd - b.blockOrd
    if (Math.abs(a.y - b.y) > LINE_TOL) return a.y - b.y
    const xDir = a.dir === 'rtl' ? -1 : 1
    if (a.x !== b.x) return (a.x - b.x) * xDir
    return a.idx - b.idx
  })

  // Post-sort: ensure each diacritic immediately follows its spatially-close
  // base letter. Marks can sort before their base in RTL (higher x = earlier),
  // so we search both backward and forward for the cluster base.
  for (let i = 0; i < entries.length; i++) {
    if (entries[i]!.role !== 'diacritic') continue
    const mark = entries[i]!

    // Prefer a preceding non-diacritic (backward search); fall back to
    // a following one (forward). Skip intervening diacritics.
    let baseIdx = -1
    for (let j = i - 1; j >= 0; j--) {
      const cand = entries[j]!
      if (cand.role === 'diacritic') continue
      if (
        Math.abs(mark.x - cand.x) <= DIACRITIC_CLUSTER_TOL &&
        Math.abs(mark.y - cand.y) <= DIACRITIC_CLUSTER_TOL
      ) {
        baseIdx = j
      }
      break // stop at first non-diacritic found backward
    }
    if (baseIdx === -1) {
      for (let j = i + 1; j < entries.length; j++) {
        const cand = entries[j]!
        if (cand.role === 'diacritic') continue
        if (
          Math.abs(mark.x - cand.x) <= DIACRITIC_CLUSTER_TOL &&
          Math.abs(mark.y - cand.y) <= DIACRITIC_CLUSTER_TOL
        ) {
          baseIdx = j
        }
        break // stop at first non-diacritic found forward
      }
    }

    if (baseIdx < 0) continue

    // Remove mark and reinsert immediately after the base. After removal,
    // indices above i shift down by one, so adjust baseIdx accordingly.
    entries.splice(i, 1)
    const adjustedBase = baseIdx > i ? baseIdx - 1 : baseIdx
    entries.splice(adjustedBase + 1, 0, mark)
    // If the mark moved backward (was after base), the entry now at position i
    // is different — step back to re-examine it.
    if (adjustedBase + 1 < i) i--
  }

  return entries.map((e) => e.el)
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
 * Uses an eased opacity curve so letters snap in quickly rather than
 * slowly fading — more "pen writing" than "gradual appearance".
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
    // Steeper S-curve: slow start, fast middle, hold end
    // Raises opacity faster once the glyph starts appearing
    const eased = progress < 0.25
      ? 0
      : progress < 0.75
        ? (progress - 0.25) * 2.0   // 0 → 1 across the 0.25–0.75 range
        : 1

    el.setAttribute('data-shown', progress > 0.15 ? '1' : '0')
    el.style.setProperty('opacity', String(Math.min(1, eased)), 'important')

    const hiddenPct = ((1 - progress) * 100).toFixed(2)
    const dir = writeDirOf(el)
    // Writing-direction wipe: RTL right→left, LTR left→right
    const clip =
      dir === 'rtl'
        ? `inset(0 0 0 ${hiddenPct}%)`
        : `inset(0 ${hiddenPct}% 0 0)`
    el.style.setProperty('clip-path', clip, 'important')
  })
}

/**
 * Returns the page-coordinate (pt) position of the glyph currently being
 * written — for rendering a pen-cursor overlay in Preview.
 * Returns null when not animating or count is out of range.
 */
export function getPenPosition(
  glyphs: SVGElement[],
  count: number,
): { x: number; y: number } | null {
  if (!glyphs.length || count <= 0) return null
  const idx = Math.min(Math.floor(count), glyphs.length - 1)
  const el = glyphs[idx]
  if (!el) return null
  const x = Number(el.getAttribute('data-x'))
  const y = Number(el.getAttribute('data-y'))
  const w = Number(el.getAttribute('data-w'))
  const dir = writeDirOf(el)
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null
  const progress = Math.max(0, Math.min(1, count - idx))
  // Cursor is at the leading edge of the current glyph
  const gw = Number.isFinite(w) && w > 0 ? w : 10
  const cx = dir === 'rtl' ? x + gw - gw * progress : x + gw * progress
  return { x: cx, y }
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
 * baseDelay = 48 / max(0.25, speed) ms per glyph, then geometry + jitter.
 */
export function buildRevealSchedule(options: RevealScheduleOptions): RevealSchedule {
  const glyphCount = Math.max(0, Math.floor(options.glyphCount))
  const baseDelayMs = 48 / Math.max(0.25, options.speed)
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
      widthFactor = 0.7 + 0.8 * Math.max(0, Math.min(1, nw))
    }

    // Mild always-on cadence jitter (handwriting never metronomic).
    const baseJitter = 0.75 + rng.next() * 0.6
    // Extra natural variation (micro-rhythm like breathing).
    const variation = naturalVariation > 0
      ? 1 + rng.next() * naturalVariation * 0.5 - naturalVariation * 0.25
      : 1
    t += baseDelayMs * widthFactor * baseJitter * accelFactor * variation

    if (options.naturalPauses && rng.next() < 0.055) {
      t += baseDelayMs * (2.2 + rng.next() * 1.8)
    }

    if (prev && g) {
      if (options.pauseBetweenLines && Math.abs(g.y - prev.y) > LINE_TOL) {
        t += baseDelayMs * 5 * linePauseMult
      } else if (Math.abs(g.x - prev.x) > WORD_GAP) {
        t += baseDelayMs * (0.85 + rng.next() * 0.6) * wordPauseMult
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
 */
export function revealedCountAtTime(schedule: RevealSchedule, timeMs: number): number {
  const { revealAtMs, baseDelayMs } = schedule
  if (!revealAtMs.length) return 0

  const firstAt = revealAtMs[0]!
  if (timeMs < firstAt) {
    const fadeIn = baseDelayMs * 1.5
    const start = firstAt - fadeIn
    if (timeMs <= start) return 0
    return Math.max(0, Math.min(1, (timeMs - start) / Math.max(1, firstAt - start)))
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
  const frac = (timeMs - t0) / Math.max(1, t1 - t0)
  return lo + Math.max(0, Math.min(1, frac))
}
