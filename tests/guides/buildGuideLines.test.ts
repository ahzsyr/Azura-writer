import { describe, expect, it } from 'vitest'
import { buildGuideLines } from '@/lib/guides/buildGuideLines'
import { defaultGuidePrefs } from '@/lib/guides/snapTransform'
import type { GuidePrefs } from '@/lib/guides/types'

const ALL_ON: GuidePrefs = {
  ...defaultGuidePrefs(),
  showCenterGuides: true,
  showThirds: true,
  showSafeArea: true,
  showMargins: true,
}

const A4 = { widthPt: 595.28, heightPt: 841.89 }
const margins = { top: 48, right: 48, bottom: 48, left: 48 }

describe('buildGuideLines A4', () => {
  it('produces center guides', () => {
    const lines = buildGuideLines({ ...A4, margins, pageSize: 'A4', prefs: ALL_ON })
    const cx = lines.find((l) => l.axis === 'x' && l.kind === 'center')
    const cy = lines.find((l) => l.axis === 'y' && l.kind === 'center')
    expect(cx?.position).toBeCloseTo(595.28 / 2)
    expect(cy?.position).toBeCloseTo(841.89 / 2)
  })

  it('produces 4 thirds lines', () => {
    const lines = buildGuideLines({ ...A4, margins, pageSize: 'A4', prefs: ALL_ON })
    expect(lines.filter((l) => l.kind === 'thirds')).toHaveLength(4)
  })

  it('produces 4 safe area lines', () => {
    const lines = buildGuideLines({ ...A4, margins, pageSize: 'A4', prefs: ALL_ON })
    expect(lines.filter((l) => l.kind === 'safeArea')).toHaveLength(4)
  })

  it('safe area uses default fraction 0.06', () => {
    const lines = buildGuideLines({ ...A4, margins, pageSize: 'A4', prefs: ALL_ON })
    const safeLeft = lines.find((l) => l.kind === 'safeArea' && l.axis === 'x')
    const expectedInset = Math.min(A4.widthPt, A4.heightPt) * 0.06
    expect(safeLeft?.position).toBeCloseTo(expectedInset)
  })

  it('produces 4 margin lines', () => {
    const lines = buildGuideLines({ ...A4, margins, pageSize: 'A4', prefs: ALL_ON })
    expect(lines.filter((l) => l.kind === 'margin')).toHaveLength(4)
  })

  it('margin x-left equals margins.left', () => {
    const lines = buildGuideLines({ ...A4, margins, pageSize: 'A4', prefs: ALL_ON })
    const ml = lines.find((l) => l.kind === 'margin' && l.axis === 'x')
    expect(ml?.position).toBe(48)
  })

  it('omits hidden guide kinds', () => {
    const prefs: GuidePrefs = {
      ...ALL_ON,
      showCenterGuides: false,
      showThirds: false,
      showSafeArea: false,
      showMargins: false,
    }
    const lines = buildGuideLines({ ...A4, margins, pageSize: 'A4', prefs })
    expect(lines).toHaveLength(0)
  })
})

describe('buildGuideLines InstagramStory-like', () => {
  const IG = { widthPt: 1080, heightPt: 1920 }

  it('safe area respects preset fraction for social', () => {
    const prefs: GuidePrefs = {
      ...ALL_ON,
      safeArea: { mode: 'preset', insetFraction: 0.08 },
    }
    const lines = buildGuideLines({ ...IG, margins, pageSize: 'InstagramStory', prefs })
    const safeLeft = lines.find((l) => l.kind === 'safeArea' && l.axis === 'x')
    expect(safeLeft?.position).toBeCloseTo(1080 * 0.08)
  })

  it('custom safe area uses per-side pt values', () => {
    const prefs: GuidePrefs = {
      ...ALL_ON,
      safeArea: {
        mode: 'custom',
        insetPt: { top: 100 as any, right: 50 as any, bottom: 100 as any, left: 50 as any },
      },
    }
    const lines = buildGuideLines({ ...IG, margins, pageSize: 'InstagramStory', prefs })
    const safeX = lines.filter((l) => l.kind === 'safeArea' && l.axis === 'x')
    expect(safeX.find((l) => l.position === 50)).toBeTruthy()
    expect(safeX.find((l) => l.position === IG.widthPt - 50)).toBeTruthy()
  })
})
