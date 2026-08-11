import type { GuideLine, GuidePrefs, SnapResult } from './types'
import { snapPoint, type SelectionAabb } from './snapPoint'

/**
 * Snap a proposed (dx, dy) delta.
 * - Grid snap: rounds to nearest gridStepPt when snapToGrid is on.
 * - Smart snap: snaps selection edges/centers to guide lines when snapEnabled.
 * - Pass skipSnap=true (Alt held) to bypass both.
 */
export function snapTransform(opts: {
  dx: number
  dy: number
  baseAabb: SelectionAabb
  guideLines: GuideLine[]
  prefs: GuidePrefs
  skipSnap?: boolean
}): SnapResult {
  const { dx, dy, baseAabb, guideLines, prefs, skipSnap } = opts

  if (skipSnap) {
    return { xPt: dx, yPt: dy, activeLines: [] }
  }

  let resolvedX = dx
  let resolvedY = dy

  // Grid snap (always applied first when enabled)
  if (prefs.snapToGrid && prefs.gridStepPt > 0) {
    resolvedX = Math.round(dx / prefs.gridStepPt) * prefs.gridStepPt
    resolvedY = Math.round(dy / prefs.gridStepPt) * prefs.gridStepPt
  }

  // Smart snap (applies on top of grid)
  if (prefs.snapEnabled && guideLines.length > 0) {
    return snapPoint(resolvedX, resolvedY, baseAabb, guideLines, prefs.snapThresholdPt)
  }

  return { xPt: resolvedX, yPt: resolvedY, activeLines: [] }
}

/** Snap a single absolute pt value to grid step. Used for Inspector slider commits. */
export function snapToGridStep(value: number, stepPt: number): number {
  if (stepPt <= 0) return value
  return Math.round(value / stepPt) * stepPt
}

/** Default guide prefs to use when no page/book overrides exist. */
export function defaultGuidePrefs(): GuidePrefs {
  return {
    showGrid: false,
    showRulers: true,
    showSafeArea: true,
    showCenterGuides: true,
    showThirds: true,
    showMargins: false,
    snapEnabled: true,
    snapToGrid: false,
    gridStepPt: 12,
    snapThresholdPt: 4,
    safeArea: { mode: 'preset', insetFraction: 0.06 },
  }
}
