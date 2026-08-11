import type { GuidePrefs } from './types'
import { defaultGuidePrefs } from './snapTransform'
import type { BookGuideDefaults, BookSettings } from '@/lib/document/book'
import type { PageGuidesOverrides } from '@/lib/document/index'

type SessionToggles = Partial<GuidePrefs>

/**
 * Resolve final guide prefs.
 * Resolution order: hard defaults → book settings.guideDefaults → page guidesOverrides → session toggles.
 */
export function resolveGuidePrefs(opts: {
  bookSettings?: BookSettings
  pageOverrides?: PageGuidesOverrides
  session?: SessionToggles
}): GuidePrefs {
  const base = defaultGuidePrefs()
  const book: BookGuideDefaults = opts.bookSettings?.guideDefaults ?? {}
  const page: PageGuidesOverrides = opts.pageOverrides ?? {}
  const session: SessionToggles = opts.session ?? {}

  return {
    showGrid: session.showGrid ?? page.showGrid ?? book.showGrid ?? base.showGrid,
    showRulers: session.showRulers ?? page.showRulers ?? book.showRulers ?? base.showRulers,
    showSafeArea: session.showSafeArea ?? page.showSafeArea ?? book.showSafeArea ?? base.showSafeArea,
    showCenterGuides: session.showCenterGuides ?? page.showCenterGuides ?? book.showCenterGuides ?? base.showCenterGuides,
    showThirds: session.showThirds ?? page.showThirds ?? book.showThirds ?? base.showThirds,
    showMargins: session.showMargins ?? page.showMargins ?? book.showMargins ?? base.showMargins,
    snapEnabled: session.snapEnabled ?? page.snapEnabled ?? book.snapEnabled ?? base.snapEnabled,
    snapToGrid: session.snapToGrid ?? page.snapToGrid ?? book.snapToGrid ?? base.snapToGrid,
    gridStepPt: session.gridStepPt ?? page.gridStepPt ?? book.gridStepPt ?? base.gridStepPt,
    snapThresholdPt: session.snapThresholdPt ?? page.snapThresholdPt ?? book.snapThresholdPt ?? base.snapThresholdPt,
    safeArea: session.safeArea ?? page.safeArea ?? base.safeArea,
  }
}
