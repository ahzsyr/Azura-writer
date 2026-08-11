import type { WritingMotionConfig, WritingMotionPreset } from '@/lib/document'
import type { GlyphGeometry } from '@/types/SceneGraph'
import { createRngFactory, type RngFactory } from '@/lib/random/RNG'
import { pt } from '@/lib/units'

function cloneGlyph(g: GlyphGeometry): GlyphGeometry {
  return {
    ...g,
    transform: { ...g.transform },
    bounds: { ...g.bounds },
    localBBox: g.localBBox ? { ...g.localBBox } : undefined,
  }
}

/** Per-preset structural behavior flags on top of the shared parameter values. */
type MotionBehavior = {
  /** Completely suppress baseline and rotation (rigid, machine-like). */
  lockBaseline: boolean
  /** Directional drift along writing axis (simulates forward hand motion). */
  directionalDrift: boolean
  /** Progressive baseline slope (hand angles across the line). */
  baselineSlope: boolean
  /** Strong alternating pressure envelope (calligraphic thick/thin transitions). */
  pressureEnvelope: boolean
  /** Irregular burst rhythm + random spatial displacement (messy). */
  burstRhythm: boolean
  /** Very low-freq global slope (slow deliberate tilt). */
  deliberateTilt: boolean
  /** Consistent rightward lean/shear added to every glyph (fast writing tilt). */
  forwardLean: boolean
  /** Extra random y-axis displacement on top of baseline wave (messy chaos). */
  spatialJitter: boolean
}

const PRESET_BEHAVIOR: Record<Exclude<WritingMotionPreset, 'none' | 'custom'>, MotionBehavior> = {
  natural: {
    lockBaseline: false,
    directionalDrift: false,
    baselineSlope: false,
    pressureEnvelope: false,
    burstRhythm: false,
    deliberateTilt: false,
    forwardLean: false,
    spatialJitter: false,
  },
  neat: {
    lockBaseline: true,
    directionalDrift: false,
    baselineSlope: false,
    pressureEnvelope: false,
    burstRhythm: false,
    deliberateTilt: false,
    forwardLean: false,
    spatialJitter: false,
  },
  expressive: {
    lockBaseline: false,
    directionalDrift: false,
    baselineSlope: true,
    pressureEnvelope: false,
    burstRhythm: false,
    deliberateTilt: true,
    forwardLean: false,
    spatialJitter: false,
  },
  fast: {
    lockBaseline: false,
    directionalDrift: true,
    baselineSlope: false,
    pressureEnvelope: false,
    burstRhythm: false,
    deliberateTilt: false,
    forwardLean: true,
    spatialJitter: false,
  },
  calligraphic: {
    lockBaseline: false,
    directionalDrift: false,
    baselineSlope: false,
    pressureEnvelope: true,
    burstRhythm: false,
    deliberateTilt: false,
    forwardLean: false,
    spatialJitter: false,
  },
  messy: {
    lockBaseline: false,
    directionalDrift: false,
    baselineSlope: true,
    pressureEnvelope: false,
    burstRhythm: true,
    deliberateTilt: false,
    forwardLean: false,
    spatialJitter: true,
  },
  slow: {
    lockBaseline: false,
    directionalDrift: false,
    baselineSlope: false,
    pressureEnvelope: true,
    burstRhythm: false,
    deliberateTilt: true,
    forwardLean: false,
    spatialJitter: false,
  },
}

/**
 * Deterministic transform/variation layer applied after typography.
 * Does not mutate TextEngine caches — clones geometries.
 *
 * Each preset uses both shared parameter values AND preset-specific structural
 * behavior to produce visually distinct handwriting styles:
 *
 * - Natural: gentle undulation and organic jitter
 * - Neat: locked baseline, near-zero rotation, very consistent spacing
 * - Expressive: sweeping baseline arc, strong rotation, progressive slope
 * - Fast: rightward lean, compressed spacing, directional drift
 * - Calligraphic: alternating thick/thin scale envelope, smooth pen-angle rotation
 * - Messy: burst clustering, random y-displacement, erratic baseline
 * - Slow: deliberate global tilt, calligraphic pressure envelope, wide strokes
 */
export function applyWritingMotion(
  glyphs: GlyphGeometry[],
  config: WritingMotionConfig | undefined | null,
  rngFactory?: RngFactory,
): GlyphGeometry[] {
  if (!config || !config.enabled || config.preset === 'none') {
    return glyphs.map(cloneGlyph)
  }

  const rng = rngFactory ?? createRngFactory(config.seed || 42)
  const amt = Math.max(0, Math.min(1.5, config.amount))
  const freq = Math.max(0.2, config.frequency || 1)
  const preset = config.preset as WritingMotionPreset
  const behavior: MotionBehavior = (preset !== 'none' && preset !== 'custom' && PRESET_BEHAVIOR[preset])
    ? PRESET_BEHAVIOR[preset]
    : {
        lockBaseline: false,
        directionalDrift: false,
        baselineSlope: false,
        pressureEnvelope: false,
        burstRhythm: false,
        deliberateTilt: false,
        forwardLean: false,
        spatialJitter: false,
      }

  const n = glyphs.length

  return glyphs.map((g, i) => {
    const out = cloneGlyph(g)
    const stream = rng.root.fork(8000 + i).fork(Math.floor(i * freq * 17))
    const progress = n > 1 ? i / (n - 1) : 0

    // ---- Baseline (y-axis drift) ----
    let baseline = 0

    if (behavior.lockBaseline) {
      // Neat: only tiny sub-pixel baseline — looks perfectly consistent
      baseline = stream.nextSigned(0.8 * config.baselineDrift * amt)
    } else {
      // All other presets: sinusoidal + noise
      baseline =
        Math.sin(i * 0.28 * freq) * 7.5 * config.baselineDrift * amt +
        Math.sin(i * 0.07 * freq) * 3.5 * config.baselineDrift * amt +
        Math.sin(i * 0.025 * freq) * 2.2 * config.baselineDrift * amt +
        stream.nextSigned(9 * config.baselineDrift * amt)

      if (behavior.baselineSlope) {
        // Expressive/messy: progressive arc — hand rises then falls
        baseline += Math.sin(progress * Math.PI) * 14 * config.baselineDrift * amt
      }
      if (behavior.deliberateTilt) {
        // Slow: gentle monotonic downward slope
        baseline += progress * 6 * config.baselineDrift * amt
      }
    }

    // Messy: additional chaotic y-displacement on top of the baseline wave
    if (behavior.spatialJitter) {
      const spatRng = rng.root.fork(8200 + i)
      baseline += spatRng.nextSigned(12 * config.baselineDrift * amt)
    }

    // ---- Rotation ----
    let rot = 0

    if (behavior.lockBaseline) {
      // Neat: near-zero rotation
      rot = stream.nextSigned(0.02 * config.rotationVariation * amt)
    } else {
      rot = stream.nextSigned(0.55 * config.rotationVariation * amt)
    }

    // Calligraphic / slow: rhythmic pen-angle rotation (classic broad-nib movement)
    if (behavior.pressureEnvelope) {
      rot += Math.sin(i * 0.45 * freq) * 0.25 * config.rotationVariation * amt
    }

    // Fast: all glyphs lean forward slightly (consistent rightward tilt)
    if (behavior.forwardLean) {
      rot -= 0.12 * config.rotationVariation * amt
    }

    // ---- Scale (simulates pressure / stroke width variation) ----
    let scaleJitter = 1 + stream.nextSigned(0.28 * config.scaleVariation * amt)

    if (behavior.pressureEnvelope) {
      // Calligraphic / slow: pronounced alternating thick/thin (every ~2 letters)
      const env = Math.sin(i * 0.52 * freq)
      scaleJitter *= 1 + env * 0.38 * config.pressureVariation * amt
    }

    if (behavior.lockBaseline) {
      // Neat: very uniform scale — minimal variation
      scaleJitter = 1 + stream.nextSigned(0.04 * config.scaleVariation * amt)
    }

    // ---- Spacing (x-axis) ----
    let spacingX = stream.nextSigned(7.5 * config.spacingVariation * amt)

    if (behavior.directionalDrift) {
      // Fast: letters drift forward (positive x = writing direction for LTR)
      spacingX += stream.next() * 6 * config.spacingVariation * amt
    }

    if (behavior.forwardLean) {
      // Fast: slight x-compression — letters feel closer together, rushed
      spacingX -= stream.next() * 3 * config.spacingVariation * amt
    }

    if (behavior.burstRhythm) {
      // Messy: groups of 2-4 letters cluster tightly, then suddenly spread apart
      const burstRng = rng.root.fork(8100 + Math.floor(i / 3))
      const burst = burstRng.nextSigned(1)
      if (burst > 0.55) spacingX += 12 * config.spacingVariation * amt * burst
      else if (burst < -0.55) spacingX -= 5 * config.spacingVariation * amt
    }

    if (behavior.lockBaseline) {
      // Neat: very even spacing — barely any x jitter
      spacingX = stream.nextSigned(1.5 * config.spacingVariation * amt)
    }

    // ---- Apply transform ----
    const cos = Math.cos(rot)
    const sin = Math.sin(rot)
    const { a, b, c, d, e, f } = out.transform

    const sa = a * scaleJitter
    const sb = b * scaleJitter
    const sc = c * scaleJitter
    const sd = d * scaleJitter

    out.transform = {
      a: sa * cos - sb * sin,
      b: sa * sin + sb * cos,
      c: sc * cos - sd * sin,
      d: sc * sin + sd * cos,
      e: e + spacingX,
      f: f + baseline,
    }

    out.bounds = {
      x: pt((out.bounds.x as number) + spacingX),
      y: pt((out.bounds.y as number) + baseline),
      width: pt((out.bounds.width as number) * Math.abs(scaleJitter)),
      height: pt((out.bounds.height as number) * Math.abs(scaleJitter)),
    }

    return out
  })
}

/** Derived pressure multiplier for effect graph (1 ± variation). */
export function motionPressureScale(config: WritingMotionConfig, glyphIndex: number): number {
  if (!config.enabled) return 1
  const rng = createRngFactory(config.seed).root.fork(9500 + glyphIndex)
  return 1 + rng.nextSigned(0.35 * config.pressureVariation * config.amount)
}

export function averageMotionPressureScale(config: WritingMotionConfig, glyphCount: number): number {
  if (!config?.enabled || glyphCount === 0) return 1
  let sum = 0
  const n = Math.min(glyphCount, 32)
  for (let i = 0; i < n; i++) sum += motionPressureScale(config, i)
  return sum / n
}
