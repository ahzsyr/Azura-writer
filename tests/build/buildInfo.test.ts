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
})
