import type { WritingMotionConfig, WritingMotionPreset } from '@/lib/document'

export type MotionPresetValues = Omit<WritingMotionConfig, 'enabled' | 'preset' | 'seed' | 'frequency' | 'amount'> & {
  amount: number
  frequency: number
}

export const MOTION_PRESET_VALUES: Record<
  Exclude<WritingMotionPreset, 'none' | 'custom'>,
  MotionPresetValues
> = {
  natural: {
    // Gentle hand-written feel: moderate everything, natural undulation
    amount: 0.42,
    baselineDrift: 0.22,
    rotationVariation: 0.12,
    scaleVariation: 0.06,
    spacingVariation: 0.1,
    pressureVariation: 0.25,
    frequency: 1.0,
  },
  neat: {
    // Very controlled: minimal all variation, consistent baseline
    amount: 0.14,
    baselineDrift: 0.03,
    rotationVariation: 0.02,
    scaleVariation: 0.01,
    spacingVariation: 0.03,
    pressureVariation: 0.06,
    frequency: 0.6,
  },
  expressive: {
    // Strong angular variation + deep baseline movement, exaggerated scale
    amount: 0.72,
    baselineDrift: 0.48,
    rotationVariation: 0.32,
    scaleVariation: 0.15,
    spacingVariation: 0.22,
    pressureVariation: 0.42,
    frequency: 1.3,
  },
  fast: {
    // Directional forward drift, wide spacing variation, less baseline — rushed writing
    amount: 0.58,
    baselineDrift: 0.14,
    rotationVariation: 0.10,
    scaleVariation: 0.05,
    spacingVariation: 0.38,
    pressureVariation: 0.48,
    frequency: 1.6,
  },
  calligraphic: {
    // Strong pressure envelope (thick/thin), low baseline drift, controlled rotation
    amount: 0.45,
    baselineDrift: 0.06,
    rotationVariation: 0.14,
    scaleVariation: 0.12,
    spacingVariation: 0.04,
    pressureVariation: 0.68,
    frequency: 0.8,
  },
  messy: {
    // Extreme everything: irregular spacing bursts, strong baseline, high variation
    amount: 0.88,
    baselineDrift: 0.62,
    rotationVariation: 0.44,
    scaleVariation: 0.22,
    spacingVariation: 0.42,
    pressureVariation: 0.38,
    frequency: 1.7,
  },
  slow: {
    // Very deliberate: low variation, prominent pressure envelope, gentle tilt
    amount: 0.28,
    baselineDrift: 0.08,
    rotationVariation: 0.06,
    scaleVariation: 0.03,
    spacingVariation: 0.04,
    pressureVariation: 0.65,
    frequency: 0.35,
  },
}

export const MOTION_PRESET_LABELS: Record<WritingMotionPreset, string> = {
  none: 'None',
  natural: 'Natural Handwriting',
  neat: 'Neat',
  expressive: 'Expressive',
  fast: 'Fast handwriting',
  calligraphic: 'Calligraphic',
  messy: 'Messy',
  slow: 'Slow & Deliberate',
  custom: 'Custom',
}

export function createDefaultWritingMotion(): WritingMotionConfig {
  const natural = MOTION_PRESET_VALUES.natural
  return {
    enabled: true,
    preset: 'natural',
    seed: 42,
    ...natural,
  }
}

export function applyMotionPreset(
  preset: Exclude<WritingMotionPreset, 'custom'>,
  seed: number,
): WritingMotionConfig {
  if (preset === 'none') {
    return {
      enabled: false,
      preset: 'none',
      amount: 0,
      baselineDrift: 0,
      rotationVariation: 0,
      scaleVariation: 0,
      spacingVariation: 0,
      pressureVariation: 0,
      frequency: 1,
      seed,
    }
  }
  return {
    enabled: true,
    preset,
    seed,
    ...MOTION_PRESET_VALUES[preset],
  }
}
