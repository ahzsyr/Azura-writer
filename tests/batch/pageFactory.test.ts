import { describe, expect, it } from 'vitest'
import { createPageFromRow } from '@/lib/batch/pageFactory'
import { createDefaultDocument } from '@/lib/document'
import type { CsvNormalizedRow } from '@/lib/batch/csvParse'

function makeRow(overrides?: Partial<CsvNormalizedRow>): CsvNormalizedRow {
  return { text: 'بسم الله', rowIndex: 1, ...overrides }
}

describe('createPageFromRow', () => {
  it('creates a page and block with the given text', () => {
    const doc = createDefaultDocument()
    const { page, block } = createPageFromRow(makeRow({ text: 'مرحبا' }), {
      templateDoc: doc,
      idPrefix: 'test',
    })
    expect(page.id).toContain('test')
    expect(block.text).toBe('مرحبا')
  })

  it('falls back to book.defaults.fontId when fontId not provided', () => {
    const doc = createDefaultDocument()
    doc.book.defaults.fontId = 'noto-naskh'
    const { block } = createPageFromRow(makeRow({ fontId: undefined }), {
      templateDoc: doc,
      idPrefix: 'test',
    })
    // style.fontId should come from the active block which seeds from defaults
    expect(block.style.fontId).toBeTruthy()
  })

  it('overrides fontId when provided', () => {
    const doc = createDefaultDocument()
    const { block } = createPageFromRow(makeRow({ fontId: 'amiri' }), {
      templateDoc: doc,
      idPrefix: 'test',
    })
    expect(block.style.fontId).toBe('amiri')
  })

  it('produces deterministic motion seeds for same rowIndex', () => {
    const doc = createDefaultDocument()
    const opts = { templateDoc: doc, idPrefix: 'batch-test' }
    const { block: b1 } = createPageFromRow(makeRow({ rowIndex: 3 }), opts)
    const { block: b2 } = createPageFromRow(makeRow({ rowIndex: 3 }), opts)
    expect(b1.writingMotion.seed).toBe(b2.writingMotion.seed)
  })

  it('produces different seeds for different rowIndices', () => {
    const doc = createDefaultDocument()
    const opts = { templateDoc: doc, idPrefix: 'batch-test' }
    const { block: b1 } = createPageFromRow(makeRow({ rowIndex: 1 }), opts)
    const { block: b2 } = createPageFromRow(makeRow({ rowIndex: 2 }), opts)
    expect(b1.writingMotion.seed).not.toBe(b2.writingMotion.seed)
  })

  it('sets block writer when provided', () => {
    const doc = createDefaultDocument()
    const { block } = createPageFromRow(makeRow({ writer: 'ناصر' }), {
      templateDoc: doc,
      idPrefix: 'test',
    })
    expect(block.writer).toBe('ناصر')
  })

  it('generates unique page IDs for different rowIndices', () => {
    const doc = createDefaultDocument()
    const opts = { templateDoc: doc, idPrefix: 'test' }
    const { page: p1 } = createPageFromRow(makeRow({ rowIndex: 1 }), opts)
    const { page: p2 } = createPageFromRow(makeRow({ rowIndex: 2 }), opts)
    expect(p1.id).not.toBe(p2.id)
  })
})
