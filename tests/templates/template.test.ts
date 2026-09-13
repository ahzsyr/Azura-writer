import { describe, expect, it } from 'vitest'
import {
  createDocumentFromTemplate,
  extractTemplateFromDocument,
  isBlockModifiedFromOrigin,
  resetBlockToTemplateOrigin,
} from '@/lib/document/template'
import { parseWriterFile, serializeWriterFile, toWriterFile } from '@/lib/document/serialize'
import type { DocumentTemplate } from '@/lib/document/template'
import { createDefaultDocument } from '@/lib/document/index'
import { pt, color } from '@/lib/units'

const SIMPLE_TEMPLATE: DocumentTemplate = {
  id: 'test-simple',
  name: 'Simple',
  description: 'One page, one text block',
  category: 'blank',
  thumbnailColor: '#f5f0e8',
  book: {
    pageSize: 'A4',
    orientation: 'portrait',
    fontId: 'amiri',
    penId: 'fountain',
    paperId: 'lined',
  },
  pages: [{ id: 'tpl-page-1', name: 'Page 1' }],
  blocks: [
    {
      id: 'tpl-block-1',
      type: 'text',
      role: 'paragraph',
      templateSlot: 'BodyBox',
      pageId: 'tpl-page-1',
      text: 'Hello from template',
      blockTransform: { xPt: 0, yPt: 0, scale: 1, rotationDeg: 0 },
      style: {
        fontId: 'amiri',
        fontSize: pt(18),
        penId: 'fountain',
        penParamOverrides: {},
        inkColor: color('#111111'),
        opacity: 1 as any,
        letterSpacing: pt(0),
        lineSpacing: 1.5,
        penPressure: 0.7,
        textDirection: 'ltr',
        alignment: 'start',
        writingAngleDeg: 0,
        arabicMarks: { enabled: false, color: color('#000'), opacity: 1 as any, inheritEffects: true },
      },
      writingMotion: { preset: 'natural', enabled: true, amount: 0.3, baselineDrift: 0.2, rotationVariation: 0.1, scaleVariation: 0.05, spacingVariation: 0.1, pressureVariation: 0.2, frequency: 1.5, seed: 42 },
      effects: [],
      locked: false,
      visible: true,
      zIndex: 0,
    } as any,
  ],
}

describe('createDocumentFromTemplate', () => {
  it('produces a valid WriterDocument', () => {
    const doc = createDocumentFromTemplate(SIMPLE_TEMPLATE)
    expect(doc.pages).toHaveLength(1)
    expect(doc.blocks).toHaveLength(1)
    expect(doc.blocks[0].type).toBe('text')
    expect(doc.pageSize).toBe('A4')
    expect(doc.fontId).toBe('amiri')
  })

  it('assigns fresh IDs — not template IDs', () => {
    const doc = createDocumentFromTemplate(SIMPLE_TEMPLATE)
    expect(doc.pages[0].id).not.toBe('tpl-page-1')
    expect(doc.blocks[0].id).not.toBe('tpl-block-1')
  })

  it('block pageId maps to new page id', () => {
    const doc = createDocumentFromTemplate(SIMPLE_TEMPLATE)
    expect(doc.blocks[0].pageId).toBe(doc.pages[0].id)
  })

  it('each instantiation gets independent IDs', () => {
    const doc1 = createDocumentFromTemplate(SIMPLE_TEMPLATE)
    const doc2 = createDocumentFromTemplate(SIMPLE_TEMPLATE)
    expect(doc1.pages[0].id).not.toBe(doc2.pages[0].id)
    expect(doc1.blocks[0].id).not.toBe(doc2.blocks[0].id)
  })

  it('docName is derived from template name', () => {
    const doc = createDocumentFromTemplate(SIMPLE_TEMPLATE)
    expect(doc.docName).toContain('Simple')
  })

  it('stamps template slot and origin on blocks', () => {
    const doc = createDocumentFromTemplate(SIMPLE_TEMPLATE)
    expect(doc.blocks[0].templateSlot).toBe('BodyBox')
    expect(doc.blocks[0].templateOrigin?.blockTransform).toEqual(doc.blocks[0].blockTransform)
    expect(isBlockModifiedFromOrigin(doc.blocks[0])).toBe(false)
  })

  it('round-trips text block roles through .wrdoc serialization', () => {
    const doc = createDocumentFromTemplate({
      ...SIMPLE_TEMPLATE,
      blocks: SIMPLE_TEMPLATE.blocks.map((block) =>
        block.type === 'text' ? { ...block, role: 'poem' as const } : block,
      ),
    })
    const parsed = parseWriterFile(serializeWriterFile(toWriterFile(doc))).document
    expect(parsed.blocks[0].type).toBe('text')
    if (parsed.blocks[0].type === 'text') {
      expect(parsed.blocks[0].role).toBe('poem')
    }
  })

  it('detects and resets template modifications', () => {
    const doc = createDocumentFromTemplate(SIMPLE_TEMPLATE)
    const block = doc.blocks[0]
    const moved = {
      ...doc,
      blocks: doc.blocks.map((b) =>
        b.id === block.id
          ? { ...b, blockTransform: { ...b.blockTransform, xPt: b.blockTransform.xPt + 24 } }
          : b,
      ),
    }
    expect(isBlockModifiedFromOrigin(moved.blocks[0])).toBe(true)
    const reset = resetBlockToTemplateOrigin(moved, block.id, 'position')
    expect(reset.blocks[0].blockTransform).toEqual(block.templateOrigin?.blockTransform)
  })
})

describe('extractTemplateFromDocument', () => {
  it('round-trips a document', () => {
    const original = createDefaultDocument()
    const tpl = extractTemplateFromDocument(original, {
      name: 'My Template',
      description: 'A test template',
      category: 'custom',
    })
    expect(tpl.pages).toHaveLength(original.pages.length)
    expect(tpl.blocks).toHaveLength(original.blocks.length)
    expect(tpl.name).toBe('My Template')
    expect(tpl.category).toBe('custom')
    expect(tpl.id.startsWith('user-')).toBe(true)
  })

  it('extracted template can be instantiated', () => {
    const original = createDefaultDocument()
    const tpl = extractTemplateFromDocument(original, {
      name: 'Round-trip',
      description: '',
      category: 'custom',
    })
    const doc = createDocumentFromTemplate(tpl)
    expect(doc.pages).toHaveLength(original.pages.length)
    expect(doc.blocks).toHaveLength(original.blocks.length)
  })

  it('page IDs in resulting template match original doc', () => {
    const original = createDefaultDocument()
    const tpl = extractTemplateFromDocument(original, { name: 'T', description: '', category: 'custom' })
    expect(tpl.pages[0].id).toBe(original.pages[0].id)
  })
})
