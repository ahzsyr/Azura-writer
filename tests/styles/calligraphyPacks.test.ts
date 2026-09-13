import { describe, expect, it } from 'vitest'
import {
  applyCalligraphyPackToBlock,
  calligraphyPackPatch,
  resolvePackFontId,
  CALLIGRAPHY_PACKS,
} from '@/lib/styles/calligraphyPacks'
import { createDefaultTextBlock, textRoleDefaults } from '@/lib/document'
import { getTemplate, BUILT_IN_TEMPLATES } from '@/lib/templates/registry'

describe('calligraphy packs', () => {
  it('lists the five product packs', () => {
    expect(CALLIGRAPHY_PACKS.map((p) => p.id)).toEqual([
      'natural-hand',
      'formal',
      'brush',
      'ruqah',
      'diwani',
    ])
  })

  it('does not include effects in pack patches', () => {
    const patch = calligraphyPackPatch('diwani', 42, ['katibeh', 'amiri'])
    expect(patch.fontId).toBe('katibeh')
    expect(patch.penId).toBe('calligraphy')
    expect('effects' in patch).toBe(false)
  })

  it('preserves existing effects when applying a pack to a block', () => {
    const block = createDefaultTextBlock('page-1', {
      effects: [{ id: 'fx-1', type: 'bleed', amount: 0.5, enabled: true }],
    })
    const next = applyCalligraphyPackToBlock(block, 'formal', ['amiri'])
    expect(next.effects).toEqual(block.effects)
    expect(next.style.fontId).toBe('amiri')
    expect(next.style.penId).toBe('gel')
  })

  it('falls back when preferred font is missing', () => {
    expect(resolvePackFontId(CALLIGRAPHY_PACKS.find((p) => p.id === 'diwani')!, ['reem-kufi'])).toBe(
      'reem-kufi',
    )
  })
})

describe('verse role', () => {
  it('provides distinct typography defaults', () => {
    const verse = textRoleDefaults('verse')
    const poem = textRoleDefaults('poem')
    expect(verse.alignment).toBe('center')
    expect(verse.fontId).toBe('scheherazade')
    expect(verse.lineSpacing).toBeGreaterThan(poem.lineSpacing ?? 0)
  })

  it('ships a layout-verse template with verse role', () => {
    const tpl = getTemplate('layout-verse')
    expect(tpl).toBeDefined()
    expect(tpl!.tags).toContain('verse')
    expect(tpl!.blocks.some((b) => b.type === 'text' && b.role === 'verse')).toBe(true)
    expect(BUILT_IN_TEMPLATES.length).toBeGreaterThanOrEqual(15)
  })
})
