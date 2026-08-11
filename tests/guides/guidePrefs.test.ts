import { describe, expect, it } from 'vitest'
import { resolveGuidePrefs } from '@/lib/guides/resolveGuidePrefs'
import { defaultGuidePrefs } from '@/lib/guides/snapTransform'
import { pt } from '@/lib/units'

describe('resolveGuidePrefs', () => {
  it('returns defaults when no overrides supplied', () => {
    const prefs = resolveGuidePrefs({})
    const d = defaultGuidePrefs()
    expect(prefs.showCenterGuides).toBe(d.showCenterGuides)
    expect(prefs.snapEnabled).toBe(d.snapEnabled)
    expect(prefs.gridStepPt).toBe(d.gridStepPt)
  })

  it('book defaults override hard defaults', () => {
    const prefs = resolveGuidePrefs({
      bookSettings: { guideDefaults: { showGrid: true, gridStepPt: 24 } },
    })
    expect(prefs.showGrid).toBe(true)
    expect(prefs.gridStepPt).toBe(24)
  })

  it('page overrides win over book defaults', () => {
    const prefs = resolveGuidePrefs({
      bookSettings: { guideDefaults: { showCenterGuides: false } },
      pageOverrides: { showCenterGuides: true },
    })
    expect(prefs.showCenterGuides).toBe(true)
  })

  it('session toggles win over everything', () => {
    const prefs = resolveGuidePrefs({
      bookSettings: { guideDefaults: { snapEnabled: false } },
      pageOverrides: { snapEnabled: false },
      session: { snapEnabled: true },
    })
    expect(prefs.snapEnabled).toBe(true)
  })

  it('page custom safe area is preserved', () => {
    const prefs = resolveGuidePrefs({
      pageOverrides: {
        safeArea: {
          mode: 'custom',
          insetPt: { top: pt(80), right: pt(40), bottom: pt(80), left: pt(40) },
        },
      },
    })
    expect(prefs.safeArea.mode).toBe('custom')
    expect(prefs.safeArea.insetPt?.top).toBe(80)
  })
})
