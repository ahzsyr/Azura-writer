import type { Pt } from '@/lib/units'

export type GuideAxis = 'x' | 'y'

export type GuideKind =
  | 'center'
  | 'thirds'
  | 'safeArea'
  | 'margin'
  | 'blockEdge'
  | 'blockCenter'
  | 'equalSpacing'
  | 'grid'

/** A single static or dynamic guide line (in page pt coords). */
export type GuideLine = {
  axis: GuideAxis
  /** Position in page pt (x = horizontal ruler position; y = vertical). */
  position: number
  kind: GuideKind
  /** Opposite-axis extent for rendering (page width/height). Optional — guide renders full-page by default. */
  from?: number
  to?: number
}

export type SnapTargetKind = Exclude<GuideKind, 'grid' | 'equalSpacing'>

/** Resolved safe area insets in pt. */
export type SafeAreaRect = {
  top: Pt
  right: Pt
  bottom: Pt
  left: Pt
}

/** User-configurable safe area definition (stored in PageGuidesOverrides). */
export type SafeAreaConfig = {
  mode: 'preset' | 'custom'
  /** Custom per-side insets in pt. Used when mode==='custom'. */
  insetPt?: { top: Pt; right: Pt; bottom: Pt; left: Pt }
  /** Uniform fractional inset. Used when mode==='preset' or as fallback. */
  insetFraction?: number
}

/** Guide visibility + snap preferences (per-page or book-level). */
export type GuidePrefs = {
  showGrid: boolean
  showRulers: boolean
  showSafeArea: boolean
  showCenterGuides: boolean
  showThirds: boolean
  showMargins: boolean
  snapEnabled: boolean
  snapToGrid: boolean
  gridStepPt: number
  snapThresholdPt: number
  safeArea: SafeAreaConfig
}

export type SnapResult = {
  xPt: number
  yPt: number
  /** Active guide lines (for ephemeral display during drag). */
  activeLines: GuideLine[]
}
