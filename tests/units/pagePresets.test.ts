import { describe, expect, it } from 'vitest'
import {
  PAGE_SIZES,
  getPagePreset,
  listPresetsByCategory,
  listSocialExportResolutions,
  resolvePagePt,
  toPageUnits,
} from '@/lib/units'

describe('page presets', () => {
  it('converts social px at 72dpi to equal pt', () => {
    expect(toPageUnits(1080, 'px', 72)).toBe(1080)
    expect(PAGE_SIZES.InstagramSquare.widthPt).toBe(1080)
    expect(PAGE_SIZES.InstagramStory.heightPt).toBe(1920)
  })

  it('resolvePagePt ignores landscape for locked social presets', () => {
    const portrait = resolvePagePt({
      pageSize: 'InstagramStory',
      orientation: 'portrait',
    })
    const landscape = resolvePagePt({
      pageSize: 'InstagramStory',
      orientation: 'landscape',
    })
    expect(portrait).toEqual(landscape)
    expect(portrait.widthPt).toBe(1080)
    expect(portrait.heightPt).toBe(1920)
  })

  it('resolvePagePt swaps for paper landscape', () => {
    const p = resolvePagePt({ pageSize: 'A4', orientation: 'portrait' })
    const l = resolvePagePt({ pageSize: 'A4', orientation: 'landscape' })
    expect(l.widthPt).toBe(p.heightPt)
    expect(l.heightPt).toBe(p.widthPt)
  })

  it('Custom page uses customPage dims', () => {
    const dims = resolvePagePt({
      pageSize: 'Custom',
      orientation: 'portrait',
      customPage: { widthPt: 900, heightPt: 1600 },
    })
    expect(dims.widthPt).toBe(900)
    expect(dims.heightPt).toBe(1600)
  })

  it('lists paper and social categories with roadmap platforms', () => {
    const paper = listPresetsByCategory('paper').map((p) => p.id)
    expect(paper).toEqual(expect.arrayContaining(['A4', 'A5', 'Letter', 'Legal']))
    const social = listPresetsByCategory('social')
    expect(social.some((p) => p.id.startsWith('Instagram'))).toBe(true)
    expect(social.some((p) => p.id.startsWith('TikTok'))).toBe(true)
    expect(social.some((p) => p.id.startsWith('YouTube'))).toBe(true)
    expect(social.some((p) => p.id.startsWith('Facebook'))).toBe(true)
    expect(social.some((p) => p.id.startsWith('X'))).toBe(true)
    expect(getPagePreset('InstagramStory')?.lockOrientation).toBe(true)
  })

  it('unique social export resolutions include 1080x1350 and 1600x900', () => {
    const ids = listSocialExportResolutions().map((r) => r.id)
    expect(ids).toContain('1080x1080')
    expect(ids).toContain('1080x1350')
    expect(ids).toContain('1080x1920')
    expect(ids).toContain('1920x1080')
    expect(ids).toContain('1600x900')
  })
})
