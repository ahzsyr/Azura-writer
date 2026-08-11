import { describe, expect, it } from 'vitest'
import { BUILT_IN_TEMPLATES, getTemplate, listTemplates } from '@/lib/templates/registry'
import { createDocumentFromTemplate } from '@/lib/document/template'

describe('built-in template registry', () => {
  it('has exactly 5 templates', () => {
    expect(BUILT_IN_TEMPLATES).toHaveLength(5)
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
    expect(listTemplates()).toHaveLength(5)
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

  it('certificate template is landscape', () => {
    expect(getTemplate('certificate')?.book.orientation).toBe('landscape')
  })

  it('social-story template uses InstagramStory page size', () => {
    expect(getTemplate('social-story')?.book.pageSize).toBe('InstagramStory')
  })
})
