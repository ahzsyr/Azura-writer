import { describe, expect, it } from 'vitest'
import { BUILT_IN_TEMPLATES, getTemplate, listTemplates } from '@/lib/templates/registry'
import { createDocumentFromTemplate } from '@/lib/document/template'

describe('built-in template registry', () => {
  it('has the built-in template set including layout presets', () => {
    expect(BUILT_IN_TEMPLATES.length).toBeGreaterThanOrEqual(15)
    expect(getTemplate('layout-centered-quote')?.tags).toContain('layout')
    expect(getTemplate('layout-poem')?.tags).toContain('poetry')
    expect(getTemplate('layout-verse')?.tags).toContain('verse')
    expect(getTemplate('layout-header-footer')?.tags).toContain('header-footer')
    expect(getTemplate('layout-letter-close')?.tags).toContain('formal-close')
    expect(getTemplate('layout-title-body')?.tags).toContain('layout')
  })

  it('all templates have required fields', () => {
    for (const tpl of BUILT_IN_TEMPLATES) {
      expect(tpl.id).toBeTruthy()
      expect(tpl.name).toBeTruthy()
      expect(tpl.category).toBeTruthy()
      expect(tpl.pages.length).toBeGreaterThan(0)
      expect(tpl.blocks.length).toBeGreaterThan(0)
      expect(tpl.book.pageSize).toBeTruthy()
    }
  })

  it('getTemplate finds by id', () => {
    expect(getTemplate('blank')?.name).toBe('Blank')
    expect(getTemplate('journal')?.name).toBe('Journal')
    expect(getTemplate('does-not-exist')).toBeUndefined()
  })

  it('listTemplates without category returns all', () => {
    expect(listTemplates()).toHaveLength(BUILT_IN_TEMPLATES.length)
  })

  it('listTemplates filters by category', () => {
    const blanks = listTemplates('blank')
    expect(blanks.length).toBeGreaterThan(0)
    expect(blanks.every((t) => t.category === 'blank')).toBe(true)
  })

  it('all templates instantiate without throwing', () => {
    for (const tpl of BUILT_IN_TEMPLATES) {
      const doc = createDocumentFromTemplate(tpl)
      expect(doc.pages.length).toBeGreaterThan(0)
      expect(doc.blocks.length).toBeGreaterThan(0)
    }
  })

  it('layout templates carry roles and image signature slots', () => {
    const quote = getTemplate('layout-centered-quote')
    expect(quote?.blocks.some((b) => b.type === 'text' && b.role === 'quote')).toBe(true)

    const poem = getTemplate('layout-poem')
    expect(poem?.blocks.some((b) => b.type === 'text' && b.role === 'poem')).toBe(true)

    const verse = getTemplate('layout-verse')
    expect(verse?.blocks.some((b) => b.type === 'text' && b.role === 'verse')).toBe(true)

    const titleBody = createDocumentFromTemplate(getTemplate('layout-title-body')!)
    const imageSlot = titleBody.blocks.find((b) => b.templateSlot === 'signature-image')
    expect(imageSlot?.type).toBe('signature')
    expect(imageSlot && 'imageUrl' in imageSlot ? imageSlot.imageUrl : undefined).toBeNull()
  })

  it('certificate template is landscape', () => {
    expect(getTemplate('certificate')?.book.orientation).toBe('landscape')
  })

  it('social-story template uses InstagramStory page size', () => {
    expect(getTemplate('social-story')?.book.pageSize).toBe('InstagramStory')
  })
})
