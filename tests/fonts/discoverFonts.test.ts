import { describe, expect, it } from 'vitest'
import { fontAssetFromFilename, fontsFromFilenames } from '@/lib/fonts/fontFileMeta'
import { DISCOVERED_FONTS } from '@/lib/fonts/discoveredFonts.generated'

describe('font discovery from filenames', () => {
  it('maps PlaypenSansArabic-Regular.ttf to a stable id', () => {
    const asset = fontAssetFromFilename('PlaypenSansArabic-Regular.ttf')
    expect(asset.id).toBe('playpen-sans-arabic')
    expect(asset.label).toBe('Playpen Sans Arabic')
    expect(asset.url).toBe('/fonts/PlaypenSansArabic-Regular.ttf')
  })

  it('dedupes colliding ids', () => {
    const list = fontsFromFilenames(['Amiri-Regular.ttf', 'Amiri.otf'])
    expect(list.length).toBe(2)
    expect(new Set(list.map((f) => f.id)).size).toBe(2)
  })

  it('generated registry includes files currently in public/fonts', () => {
    expect(DISCOVERED_FONTS.length).toBeGreaterThan(0)
    expect(DISCOVERED_FONTS.some((f) => f.id === 'amiri')).toBe(true)
    expect(DISCOVERED_FONTS.every((f) => f.url.startsWith('/fonts/'))).toBe(true)
  })
})
