import { describe, expect, it, beforeEach } from 'vitest'
import {
  saveUserTemplate,
  listUserTemplates,
  getUserTemplate,
  deleteUserTemplate,
  clearUserTemplates,
} from '@/lib/templates/userTemplates'
import { clearMemoryStore } from '@/lib/persistence/storage'
import type { DocumentTemplate } from '@/lib/document/template'

function makeTemplate(id: string): DocumentTemplate {
  return {
    id,
    name: `Template ${id}`,
    description: 'Test template',
    category: 'custom',
    book: { pageSize: 'A4', orientation: 'portrait', fontId: 'amiri', penId: 'fountain', paperId: 'lined' },
    pages: [{ id: 'p1', name: 'Page 1' }],
    blocks: [],
  }
}

beforeEach(() => {
  clearMemoryStore()
  clearUserTemplates()
})

describe('userTemplates', () => {
  it('starts empty', () => {
    expect(listUserTemplates()).toHaveLength(0)
  })

  it('saves and retrieves a template', () => {
    const tpl = makeTemplate('user-test-1')
    saveUserTemplate(tpl)
    const result = getUserTemplate('user-test-1')
    expect(result?.name).toBe('Template user-test-1')
  })

  it('replaces template with same id', () => {
    saveUserTemplate(makeTemplate('user-test-1'))
    const updated = { ...makeTemplate('user-test-1'), name: 'Updated' }
    saveUserTemplate(updated)
    expect(listUserTemplates()).toHaveLength(1)
    expect(getUserTemplate('user-test-1')?.name).toBe('Updated')
  })

  it('saves multiple templates', () => {
    saveUserTemplate(makeTemplate('user-a'))
    saveUserTemplate(makeTemplate('user-b'))
    saveUserTemplate(makeTemplate('user-c'))
    expect(listUserTemplates()).toHaveLength(3)
  })

  it('newest template appears first', () => {
    saveUserTemplate(makeTemplate('user-first'))
    saveUserTemplate(makeTemplate('user-second'))
    const list = listUserTemplates()
    expect(list[0].id).toBe('user-second')
  })

  it('deletes a template', () => {
    saveUserTemplate(makeTemplate('user-del'))
    deleteUserTemplate('user-del')
    expect(getUserTemplate('user-del')).toBeUndefined()
    expect(listUserTemplates()).toHaveLength(0)
  })

  it('delete on unknown id is a no-op', () => {
    saveUserTemplate(makeTemplate('user-a'))
    deleteUserTemplate('user-does-not-exist')
    expect(listUserTemplates()).toHaveLength(1)
  })

  it('trims to max 50 templates', () => {
    for (let i = 0; i < 55; i++) {
      saveUserTemplate(makeTemplate(`user-${i}`))
    }
    expect(listUserTemplates().length).toBeLessThanOrEqual(50)
  })
})
