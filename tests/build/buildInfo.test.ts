import { describe, expect, it } from 'vitest'
import { getAppVersion, getBuildLabel, getBuildTooltip } from '@/lib/buildInfo'

describe('buildInfo', () => {
  it('exposes a semver-like version label', () => {
    const v = getAppVersion()
    expect(v.length).toBeGreaterThan(0)
    expect(getBuildLabel()).toBe(`v${v}`)
  })

  it('includes version in tooltip', () => {
    expect(getBuildTooltip()).toContain(getBuildLabel())
  })

  it('formats build time deterministically', () => {
    const originalVersion = process.env.NEXT_PUBLIC_APP_VERSION
    const originalTime = process.env.NEXT_PUBLIC_BUILD_TIME
    process.env.NEXT_PUBLIC_APP_VERSION = '1.2.3'
    process.env.NEXT_PUBLIC_BUILD_TIME = '2026-08-12T10:25:33.764Z'

    expect(getBuildTooltip()).toBe('AZURA Writer v1.2.3 · built 2026-08-12 10:25:33 UTC')

    if (originalVersion === undefined) {
      delete process.env.NEXT_PUBLIC_APP_VERSION
    } else {
      process.env.NEXT_PUBLIC_APP_VERSION = originalVersion
    }
    if (originalTime === undefined) {
      delete process.env.NEXT_PUBLIC_BUILD_TIME
    } else {
      process.env.NEXT_PUBLIC_BUILD_TIME = originalTime
    }
  })
})
