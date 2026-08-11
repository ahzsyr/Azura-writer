import type { SafeAreaConfig, SafeAreaRect } from './types'
import { pt } from '@/lib/units'

/** Default fractional safe inset when no config is provided. */
const DEFAULT_INSET_FRACTION = 0.06

/**
 * Resolve SafeAreaRect from page dimensions and user config.
 * Preset mode uses the uniform fraction; custom mode uses per-side pt values.
 */
export function computeSafeAreaRect(
  widthPt: number,
  heightPt: number,
  config: SafeAreaConfig,
): SafeAreaRect {
  if (config.mode === 'custom' && config.insetPt) {
    return {
      top: config.insetPt.top,
      right: config.insetPt.right,
      bottom: config.insetPt.bottom,
      left: config.insetPt.left,
    }
  }
  const frac = config.insetFraction ?? DEFAULT_INSET_FRACTION
  const short = Math.min(widthPt, heightPt)
  const inset = pt(short * frac)
  return { top: inset, right: inset, bottom: inset, left: inset }
}
