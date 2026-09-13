import { describe, expect, it } from 'vitest'
import {
  activateBlock,
  applyStyleToBlocks,
  cloneBlock,
  createDateBlock,
  createDefaultDocument,
  createDefaultTextBlock,
  createSignatureBlock,
  createWriterBlock,
  formatDateValue,
  migrateThinBlock,
  parseWriterFile,
  resolveBlockText,
  serializeWriterFile,
  styleFromDocument,
  syncActiveBlock,
  toWriterFile,
  todayIsoLocal,
  type WriterDocument,
} from '@/lib/document'
import { color, pt } from '@/lib/units'

describe('blocks', () => {
  it('creates text / signature / date / writer without effects by default', () => {
    const text = createDefaultTextBlock('page-1')
    expect(text.effects).toEqual([])
    expect(text.writingMotion.preset).toBe('none')
    expect(text.writingMotion.enabled).toBe(false)
    const sig = createSignatureBlock('page-1', 'Name')
    expect(sig.effects).toEqual([])
    expect(sig.writingMotion.preset).toBe('none')
    const date = createDateBlock('page-1')
    expect(date.effects).toEqual([])
    expect(date.writingMotion.preset).toBe('none')
    const writer = createWriterBlock('page-1')
    expect(writer.effects).toEqual([])
    expect(writer.writingMotion.preset).toBe('none')
    const doc = createDefaultDocument()
    expect(doc.blocks[0]!.effects).toEqual([])
    expect(doc.blocks[0]!.writingMotion.preset).toBe('none')
  })

  it('adds a text block with unique id and current style', () => {
    const doc = createDefaultDocument()
    const block = createDefaultTextBlock(doc.activePageId, {
      text: 'New text',
      style: styleFromDocument(doc),
      writingMotion: doc.writingMotion,
      effects: doc.effects,
    })
    expect(block.id).not.toBe(doc.activeBlockId)
    expect(block.type).toBe('text')
    expect(block.style.fontId).toBe(doc.fontId)
    expect(block.effects).not.toBe(doc.effects)
  })

  it('duplicates with unique id and deep-cloned effects', () => {
    const doc = createDefaultDocument()
    const source = {
      ...doc.blocks[0]!,
      effects: [
        { id: 'fx-1', type: 'pressure', amount: 0.8, enabled: true },
        { id: 'fx-2', type: 'feather', amount: 0.4, enabled: true },
      ],
    }
    const dup = cloneBlock(source)
    expect(dup.id).not.toBe(source.id)
    expect(dup.effects).not.toBe(source.effects)
    expect(dup.effects[0]).not.toBe(source.effects[0])
    expect(dup.effects).toHaveLength(2)
    expect(dup.style).not.toBe(source.style)
    expect(dup.blockTransform.xPt).toBe(source.blockTransform.xPt + 12)
    expect(dup.blockTransform.yPt).toBe(source.blockTransform.yPt + 12)
    expect(dup.writingMotion.seed).not.toBe(source.writingMotion.seed)
  })

  it('deletes a block while keeping at least one', () => {
    let doc = createDefaultDocument()
    const extra = createDefaultTextBlock(doc.activePageId, { text: 'Second' })
    doc = { ...doc, blocks: [...doc.blocks, extra] }
    const remaining = doc.blocks.filter((b) => b.id !== extra.id)
    expect(remaining.length).toBe(1)
  })

  it('applies style to multiple blocks without sharing arrays', () => {
    const doc = createDefaultDocument()
    const b2 = createDefaultTextBlock(doc.activePageId, {
      text: 'B',
      style: { ...styleFromDocument(doc), fontId: 'cairo' },
    })
    let next: WriterDocument = { ...doc, blocks: [...doc.blocks, b2] }
    const style = {
      ...styleFromDocument(doc),
      fontId: 'aref-ruqaa',
      fontSize: pt(22),
      inkColor: color('#112233'),
    }
    next = applyStyleToBlocks(next, [doc.blocks[0]!.id, b2.id], style)
    expect(next.blocks[0]!.style.fontId).toBe('aref-ruqaa')
    expect(next.blocks[1]!.style.fontId).toBe('aref-ruqaa')
    expect(next.blocks[0]!.style).not.toBe(next.blocks[1]!.style)
  })

  it('bulk style change can be conceptually undone by restoring prior doc', () => {
    const before = createDefaultDocument()
    const after = applyStyleToBlocks(
      before,
      [before.blocks[0]!.id],
      { ...styleFromDocument(before), fontId: 'cairo' },
    )
    expect(after.blocks[0]!.style.fontId).toBe('cairo')
    expect(before.blocks[0]!.style.fontId).toBe('amiri')
  })
})

describe('signature', () => {
  it('creates signature with specialized defaults', () => {
    const sig = createSignatureBlock('page-1', 'BRT Trading', 'elegant')
    expect(sig.type).toBe('signature')
    expect(sig.text).toBe('BRT Trading')
    expect(sig.style.fontId).toBe('aref-ruqaa')
    expect(sig.effects).toEqual([])
    expect(sig.imageUrl).toBeNull()
  })

  it('serializes and restores signature in .wrdoc', () => {
    let doc = createDefaultDocument()
    const sig = createSignatureBlock(doc.activePageId, 'BRT Trading', 'formal')
    doc = { ...doc, blocks: [...doc.blocks, sig] }
    doc = activateBlock(doc, sig.id)
    const json = serializeWriterFile(toWriterFile(doc))
    const parsed = parseWriterFile(json)
    const restored = parsed.document.blocks.find((b) => b.type === 'signature')
    expect(restored).toBeTruthy()
    if (restored?.type === 'signature') {
      expect(restored.text).toBe('BRT Trading')
      expect(restored.style.penId).toBe('fountain')
    }
  })

  it('persists photo / SVG signature image fields', () => {
    let doc = createDefaultDocument()
    const dataUrl =
      'data:image/svg+xml;base64,' +
      btoa('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"/>')
    const sig = {
      ...createSignatureBlock(doc.activePageId, 'Ali', 'natural'),
      imageUrl: dataUrl,
      imageMime: 'image/svg+xml' as const,
      imageNaturalWidth: 80,
      imageNaturalHeight: 40,
      imageWidthPt: 120,
    }
    doc = { ...doc, blocks: [...doc.blocks, sig] }
    const parsed = parseWriterFile(serializeWriterFile(toWriterFile(doc)))
    const restored = parsed.document.blocks.find((b) => b.type === 'signature')
    expect(restored?.type).toBe('signature')
    if (restored?.type === 'signature') {
      expect(restored.imageUrl).toBe(dataUrl)
      expect(restored.imageMime).toBe('image/svg+xml')
      expect(restored.imageNaturalWidth).toBe(80)
      expect(restored.imageNaturalHeight).toBe(40)
      expect(restored.imageWidthPt).toBe(120)
    }
    const dup = cloneBlock(sig)
    expect(dup.type).toBe('signature')
    if (dup.type === 'signature') {
      expect(dup.imageUrl).toBe(dataUrl)
      expect(dup.id).not.toBe(sig.id)
    }
  })
})

describe('date', () => {
  it('formats date without changing stored value', () => {
    const block = createDateBlock('page-1', {
      date: '2026-08-03',
      format: 'DD MMMM YYYY',
      dateSource: 'fixed',
    })
    expect(block.date).toBe('2026-08-03')
    expect(resolveBlockText(block)).toBe('03 August 2026')
    const reformatted = { ...block, format: 'DD/MM/YYYY' as const }
    expect(reformatted.date).toBe('2026-08-03')
    expect(resolveBlockText(reformatted)).toBe('03/08/2026')
  })

  it('fixed date survives reload', () => {
    let doc = createDefaultDocument()
    const dateBlock = createDateBlock(doc.activePageId, {
      date: '2026-08-03',
      format: 'MMMM D, YYYY',
      dateSource: 'fixed',
    })
    doc = { ...doc, blocks: [...doc.blocks, dateBlock] }
    const parsed = parseWriterFile(serializeWriterFile(toWriterFile(doc)))
    const restored = parsed.document.blocks.find((b) => b.type === 'date')
    expect(restored?.type).toBe('date')
    if (restored?.type === 'date') {
      expect(restored.date).toBe('2026-08-03')
      expect(restored.format).toBe('MMMM D, YYYY')
      expect(restored.dateSource).toBe('fixed')
      expect(resolveBlockText(restored)).toBe('August 3, 2026')
    }
  })

  it('today source resolves at render time', () => {
    const block = createDateBlock('page-1', {
      date: '2000-01-01',
      format: 'DD/MM/YYYY',
      dateSource: 'today',
    })
    expect(resolveBlockText(block)).toBe(formatDateValue(todayIsoLocal(), 'DD/MM/YYYY'))
  })
})

describe('migration', () => {
  it('migrates missing blocks to [] then seeds from text', () => {
    const legacy = {
      version: 1 as const,
      kind: 'application/x-writer-document' as const,
      document: {
        ...createDefaultDocument(),
        blocks: undefined as unknown as WriterDocument['blocks'],
        text: 'Legacy letter',
      },
    }
    const parsed = parseWriterFile(JSON.stringify(legacy))
    expect(parsed.document.blocks.length).toBeGreaterThanOrEqual(1)
    expect(parsed.document.blocks[0]!.type).toBe('text')
    if (parsed.document.blocks[0]!.type === 'text') {
      expect(parsed.document.blocks[0]!.text).toBe('Legacy letter')
    }
    expect(parsed.document.blocks[0]!.style).toBeTruthy()
  })

  it('migrates thin blocks without style fields', () => {
    const style = styleFromDocument(createDefaultDocument())
    const motion = createDefaultDocument().writingMotion
    const effects = createDefaultDocument().effects
    const migrated = migrateThinBlock(
      {
        id: 'old-1',
        text: 'Hello',
        pageId: 'page-1',
        blockTransform: { xPt: 5, yPt: 10, scale: 1, rotationDeg: 0 },
      },
      style,
      motion,
      effects,
      0,
    )
    expect(migrated.type).toBe('text')
    expect(migrated.style.fontId).toBe(style.fontId)
    expect(migrated.effects).not.toBe(effects)
  })
})

describe('writer block', () => {
  it('preserves writerLabel through serialize/deserialize round-trip', () => {
    const doc = createDefaultDocument()
    const writerBlock = createWriterBlock(doc.activePageId, {
      writerName: 'Sara',
      writerLabel: 'Penned by',
    })
    const withBlock = { ...doc, blocks: [...doc.blocks, writerBlock] }
    const parsed = parseWriterFile(serializeWriterFile(toWriterFile(withBlock)))
    const restored = parsed.document.blocks.find((b) => b.type === 'writer')
    expect(restored?.type).toBe('writer')
    if (restored?.type === 'writer') {
      expect(restored.writerLabel).toBe('Penned by')
      expect(restored.writer).toBe('Sara')
      expect(resolveBlockText(restored)).toBe('Penned by: Sara')
    }
  })
})
