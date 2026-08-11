import type { GuideLine, GuidePrefs, SafeAreaRect } from './types'
import { computeSafeAreaRect } from './computeSafeAreaRect'

export type PageContext = {
  widthPt: number
  heightPt: number
  margins: { top: number; right: number; bottom: number; left: number }
  pageSize: string
  prefs: GuidePrefs
}

/**
 * Build all static guide lines for the given page context.
 * Returns only the kinds that are currently visible.
 */
export function buildGuideLines(ctx: PageContext): GuideLine[] {
  const lines: GuideLine[] = []
  const { widthPt, heightPt, margins, prefs } = ctx

  if (prefs.showCenterGuides) {
    lines.push({ axis: 'x', position: widthPt / 2, kind: 'center' })
    lines.push({ axis: 'y', position: heightPt / 2, kind: 'center' })
  }

  if (prefs.showThirds) {
    lines.push({ axis: 'x', position: widthPt / 3, kind: 'thirds' })
    lines.push({ axis: 'x', position: (widthPt * 2) / 3, kind: 'thirds' })
    lines.push({ axis: 'y', position: heightPt / 3, kind: 'thirds' })
    lines.push({ axis: 'y', position: (heightPt * 2) / 3, kind: 'thirds' })
  }

  if (prefs.showSafeArea) {
    const safe = computeSafeAreaRect(widthPt, heightPt, prefs.safeArea)
    lines.push({ axis: 'x', position: safe.left, kind: 'safeArea' })
    lines.push({ axis: 'x', position: widthPt - safe.right, kind: 'safeArea' })
    lines.push({ axis: 'y', position: safe.top, kind: 'safeArea' })
    lines.push({ axis: 'y', position: heightPt - safe.bottom, kind: 'safeArea' })
  }

  if (prefs.showMargins) {
    lines.push({ axis: 'x', position: margins.left, kind: 'margin' })
    lines.push({ axis: 'x', position: widthPt - margins.right, kind: 'margin' })
    lines.push({ axis: 'y', position: margins.top, kind: 'margin' })
    lines.push({ axis: 'y', position: heightPt - margins.bottom, kind: 'margin' })
  }

  return lines
}

/** Build all snap-eligible static lines (same as visible guides but always includes safe/margins/center/thirds
 * when snap is enabled, regardless of visibility toggle — because invisible guides still participate in snap). */
export function buildSnapLines(
  ctx: Omit<PageContext, 'prefs'> & { prefs: GuidePrefs; safe: SafeAreaRect },
): GuideLine[] {
  const { widthPt, heightPt, margins, prefs, safe } = ctx
  const lines: GuideLine[] = []

  // Page edges always
  lines.push({ axis: 'x', position: 0, kind: 'margin' })
  lines.push({ axis: 'x', position: widthPt, kind: 'margin' })
  lines.push({ axis: 'y', position: 0, kind: 'margin' })
  lines.push({ axis: 'y', position: heightPt, kind: 'margin' })

  // Center
  lines.push({ axis: 'x', position: widthPt / 2, kind: 'center' })
  lines.push({ axis: 'y', position: heightPt / 2, kind: 'center' })

  // Thirds
  lines.push({ axis: 'x', position: widthPt / 3, kind: 'thirds' })
  lines.push({ axis: 'x', position: (widthPt * 2) / 3, kind: 'thirds' })
  lines.push({ axis: 'y', position: heightPt / 3, kind: 'thirds' })
  lines.push({ axis: 'y', position: (heightPt * 2) / 3, kind: 'thirds' })

  // Safe area
  lines.push({ axis: 'x', position: safe.left, kind: 'safeArea' })
  lines.push({ axis: 'x', position: widthPt - safe.right, kind: 'safeArea' })
  lines.push({ axis: 'y', position: safe.top, kind: 'safeArea' })
  lines.push({ axis: 'y', position: heightPt - safe.bottom, kind: 'safeArea' })

  // Margins
  lines.push({ axis: 'x', position: margins.left, kind: 'margin' })
  lines.push({ axis: 'x', position: widthPt - margins.right, kind: 'margin' })
  lines.push({ axis: 'y', position: margins.top, kind: 'margin' })
  lines.push({ axis: 'y', position: heightPt - margins.bottom, kind: 'margin' })

  // Grid lines (only a representative set for snap — not all cells, just the nearest would be calculated in snapPoint)
  // Grid snap is handled separately in snapToGridStep.

  if (!prefs.snapEnabled) return []
  return lines
}
