import { describe, expect, it } from 'vitest'
import { buildBatchDocument } from '@/lib/batch/batchDocument'
import { parseCsvToRows } from '@/lib/batch/csvParse'
import { createDefaultDocument } from '@/lib/document'
import { hashBlock, type BlockHashLayout } from '@/lib/rendering/blockHash'

const CSV = `text,fontId
بسم الله الرحمن الرحيم,amiri
الحمد لله رب العالمين,amiri
الرحمن الرحيم,amiri`

function layoutFrom(doc: ReturnType<typeof createDefaultDocument>): BlockHashLayout {
  return {
    penPressure: doc.layout.penPressure,
    writingSpeed: doc.layout.writingSpeed,
    pageSize: doc.pageSize,
    orientation: doc.orientation,
    margins: doc.layout.margins,
  }
}

describe('buildBatchDocument determinism', () => {
  it('produces identical documents for the same CSV + template', () => {
    const template = createDefaultDocument()
    const { rows } = parseCsvToRows(CSV)

    const doc1 = buildBatchDocument(template, rows)
    const doc2 = buildBatchDocument(template, rows)

    expect(doc1.pages).toHaveLength(doc2.pages.length)

    const layout = layoutFrom(template)
    const hashes1 = doc1.blocks.map((b) => hashBlock(b, layout))
    const hashes2 = doc2.blocks.map((b) => hashBlock(b, layout))
    expect(hashes1).toEqual(hashes2)
  })

  it('produces as many pages as CSV rows', () => {
    const template = createDefaultDocument()
    const { rows } = parseCsvToRows(CSV)
    const doc = buildBatchDocument(template, rows)
    expect(doc.pages).toHaveLength(rows.length)
    expect(doc.blocks).toHaveLength(rows.length)
  })

  it('does not include template pages', () => {
    const template = createDefaultDocument()
    const { rows } = parseCsvToRows(CSV)
    const doc = buildBatchDocument(template, rows)
    const templatePageIds = new Set(template.pages.map((p) => p.id))
    for (const page of doc.pages) {
      expect(templatePageIds.has(page.id)).toBe(false)
    }
  })

  it('changes hashes when template seed changes', () => {
    const template1 = createDefaultDocument()
    const template2 = { ...createDefaultDocument(), layout: { ...createDefaultDocument().layout, seed: 9999 } }
    const { rows } = parseCsvToRows(CSV)

    const doc1 = buildBatchDocument(template1, rows)
    const doc2 = buildBatchDocument(template2, rows)

    const hashes1 = doc1.blocks.map((b) => hashBlock(b, layoutFrom(template1)))
    const hashes2 = doc2.blocks.map((b) => hashBlock(b, layoutFrom(template2)))
    const anyDiff = hashes1.some((h, i) => h !== hashes2[i])
    expect(anyDiff).toBe(true)
  })
})
