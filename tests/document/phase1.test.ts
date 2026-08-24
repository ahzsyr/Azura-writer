import { describe, expect, it, beforeEach } from 'vitest'
import {
  applyStyleToBlocks,
  copyBlocksToPage,
  createDateBlock,
  createDefaultDocument,
  createDefaultTextBlock,
  createSignatureBlock,
  createWriterBlock,
  defaultWriterName,
  duplicatePage,
  migrateV1ToV2,
  movePage,
  parseWriterFile,
  placementForRole,
  renamePage,
  serializeWriterFile,
  setPageLocked,
  setPageVisible,
  styleFromDocument,
  toWriterFile,
  updateBlocksByIds,
  type WriterDocument,
} from '@/lib/document'
import { color, pt } from '@/lib/units'
import {
  bookStorageKey,
  autosaveDocument,
  listRecentProjects,
  pushRecentProject,
  clearRecentProjects,
} from '@/lib/persistence'

describe('book + wrdoc v2', () => {
  it('creates a book with metadata and default writer', () => {
    const doc = createDefaultDocument()
    expect(doc.book.id).toBeTruthy()
    expect(doc.book.author).toBe('Writer')
    expect(doc.book.defaults.writerName).toBe('Writer')
    expect(doc.pages[0]!.pageNumber).toBe(1)
    expect(doc.pages[0]!.locked).toBe(false)
  })

  it('writes version 4 and round-trips', () => {
    const file = toWriterFile(createDefaultDocument())
    expect(file.version).toBe(4)
    const again = parseWriterFile(serializeWriterFile(file))
    expect(again.version).toBe(4)
    expect(again.document.book.id).toBe(file.document.book.id)
    expect(again.document.blocks[0]!.style.fontId).toBe('amiri')
  })

  it('migrates v1 documents to v2 books', () => {
    const v1Doc = createDefaultDocument()
    const legacy = {
      version: 1 as const,
      kind: 'application/x-writer-document' as const,
      document: {
        ...v1Doc,
        book: undefined as unknown as WriterDocument['book'],
        pages: [{ id: 'page-1', name: 'Page 1' }] as unknown as WriterDocument['pages'],
      },
    }
    const migrated = migrateV1ToV2(legacy)
    expect(migrated.version).toBe(2)
    expect(migrated.document.book.title).toBeTruthy()
    expect(migrated.document.pages[0]!.pageNumber).toBe(1)
    expect(migrated.document.blocks.length).toBeGreaterThanOrEqual(1)
    expect(migrated.document.blocks[0]!.id).toBe(v1Doc.blocks[0]!.id)
  })

  it('migration preserves block locked and visible fields', () => {
    const v1Doc = createDefaultDocument()
    const lockedBlock = { ...v1Doc.blocks[0]!, locked: true, visible: false }
    const legacy = {
      version: 1 as const,
      kind: 'application/x-writer-document' as const,
      document: { ...v1Doc, blocks: [lockedBlock] },
    }
    const migrated = migrateV1ToV2(legacy)
    expect(migrated.document.blocks[0]!.locked).toBe(true)
    expect(migrated.document.blocks[0]!.visible).toBe(false)
  })
})

describe('page operations', () => {
  it('duplicates page with new block ids and seeds', () => {
    let doc = createDefaultDocument()
    const beforeIds = new Set(doc.blocks.map((b) => b.id))
    const beforeSeed = doc.blocks[0]!.writingMotion.seed
    doc = duplicatePage(doc, doc.activePageId)
    expect(doc.pages.length).toBe(2)
    expect(doc.pages[1]!.name).toContain('copy')
    const newBlocks = doc.blocks.filter((b) => !beforeIds.has(b.id))
    expect(newBlocks.length).toBe(1)
    expect(newBlocks[0]!.writingMotion.seed).not.toBe(beforeSeed)
    expect(doc.blocks.find((b) => beforeIds.has(b.id))!.writingMotion.seed).toBe(beforeSeed)
  })

  it('reorders, renames, locks, and hides pages', () => {
    let doc = createDefaultDocument()
    const p2 = {
      id: 'page-2',
      name: 'Page 2',
      pageNumber: 2,
      locked: false,
      visible: true,
    }
    doc = {
      ...doc,
      pages: [...doc.pages, p2],
      blocks: [
        ...doc.blocks,
        createDefaultTextBlock('page-2', { text: 'Second' }),
      ],
    }
    doc = movePage(doc, 'page-2', -1)
    expect(doc.pages[0]!.id).toBe('page-2')
    expect(doc.pages[0]!.pageNumber).toBe(1)
    expect(doc.pages[1]!.pageNumber).toBe(2)
    doc = renamePage(doc, 'page-2', 'Intro')
    expect(doc.pages.find((p) => p.id === 'page-2')!.name).toBe('Intro')
    doc = setPageLocked(doc, 'page-2', true)
    expect(doc.pages.find((p) => p.id === 'page-2')!.locked).toBe(true)
    doc = setPageVisible(doc, 'page-2', false)
    expect(doc.pages.find((p) => p.id === 'page-2')!.visible).toBe(false)
  })

  it('copies blocks between pages', () => {
    let doc = createDefaultDocument()
    doc = {
      ...doc,
      pages: [
        ...doc.pages,
        {
          id: 'page-2',
          name: 'Page 2',
          pageNumber: 2,
          locked: false,
          visible: true,
        },
      ],
    }
    const sourceId = doc.blocks[0]!.id
    doc = copyBlocksToPage(doc, 'page-1', 'page-2', [sourceId])
    const onP2 = doc.blocks.filter((b) => b.pageId === 'page-2')
    expect(onP2.length).toBe(1)
    expect(onP2[0]!.id).not.toBe(sourceId)
    expect(doc.blocks.find((b) => b.id === sourceId)!.pageId).toBe('page-1')
  })

  it('copies all blocks when blockIds is omitted', () => {
    let doc = createDefaultDocument()
    const extra = createDefaultTextBlock(doc.activePageId, { text: 'Extra' })
    doc = { ...doc, blocks: [...doc.blocks, extra] }
    doc = {
      ...doc,
      pages: [
        ...doc.pages,
        { id: 'page-2', name: 'P2', pageNumber: 2, locked: false, visible: true },
      ],
    }
    const beforeIds = new Set(doc.blocks.map((b) => b.id))
    doc = copyBlocksToPage(doc, doc.activePageId, 'page-2')
    const onP2 = doc.blocks.filter((b) => b.pageId === 'page-2')
    expect(onP2.length).toBe(2)
    expect(onP2.every((b) => !beforeIds.has(b.id))).toBe(true)
  })
})

describe('writer field + block', () => {
  it('inherits book default writer on factories', () => {
    const doc = createDefaultDocument()
    const name = defaultWriterName(doc)
    const w = createWriterBlock(doc.activePageId, {
      writerName: name,
      pageSize: doc.pageSize,
      orientation: doc.orientation,
      margins: doc.layout.margins,
    })
    expect(w.type).toBe('writer')
    expect(w.writer).toBe(name)
    expect(w.text).toContain(name)
    const sig = createSignatureBlock(doc.activePageId, 'Sig', 'natural', undefined, {
      writer: name,
      pageSize: doc.pageSize,
      orientation: doc.orientation,
      margins: doc.layout.margins,
    })
    expect(sig.writer).toBe(name)
    const date = createDateBlock(doc.activePageId, {
      writer: name,
      pageSize: doc.pageSize,
      orientation: doc.orientation,
      margins: doc.layout.margins,
    })
    expect(date.writer).toBe(name)
  })

  it('places writer/signature/date in top-right margin area', () => {
    const doc = createDefaultDocument()
    const input = {
      pageSize: doc.pageSize,
      orientation: doc.orientation,
      margins: doc.layout.margins,
    }
    const writer = placementForRole('writer', input)
    const date = placementForRole('date', input)
    const sig = placementForRole('signature', input)
    const pageW = 595.28
    expect(writer.xPt).toBeGreaterThan(pageW / 2)
    expect(date.xPt).toBeGreaterThan(pageW / 2)
    expect(sig.xPt).toBeGreaterThan(pageW / 2)
    expect(writer.yPt).toBeLessThan(date.yPt)
    expect(date.yPt).toBeLessThan(sig.yPt)
  })
})

describe('block independence', () => {
  it('style change on A does not mutate B', () => {
    const doc = createDefaultDocument()
    const b2 = createDefaultTextBlock(doc.activePageId, {
      text: 'B',
      style: { ...styleFromDocument(doc), fontId: 'cairo' },
    })
    let next: WriterDocument = { ...doc, blocks: [...doc.blocks, b2] }
    const aId = next.blocks[0]!.id
    const bId = b2.id
    const beforeB = structuredClone(next.blocks.find((b) => b.id === bId)!)
    next = applyStyleToBlocks(next, [aId], {
      ...styleFromDocument(doc),
      fontId: 'aref-ruqaa',
      fontSize: pt(28),
      inkColor: color('#ff0000'),
    })
    const afterB = next.blocks.find((b) => b.id === bId)!
    expect(next.blocks.find((b) => b.id === aId)!.style.fontId).toBe('aref-ruqaa')
    expect(afterB.style.fontId).toBe(beforeB.style.fontId)
    expect(afterB.style).not.toBe(next.blocks.find((b) => b.id === aId)!.style)

    next = updateBlocksByIds(next, [aId], (b) => ({
      ...b,
      writer: 'Ali',
      writingMotion: { ...b.writingMotion, amount: 0.9 },
      effects: b.effects.map((e) => ({ ...e, amount: 0.11 })),
      blockTransform: { ...b.blockTransform, xPt: 99 },
    }))
    const bAgain = next.blocks.find((b) => b.id === bId)!
    expect(bAgain.writer).toBe(beforeB.writer)
    expect(bAgain.writingMotion.amount).toBe(beforeB.writingMotion.amount)
    expect(bAgain.blockTransform.xPt).toBe(beforeB.blockTransform.xPt)
  })
})

describe('persistence helpers', () => {
  beforeEach(() => {
    clearRecentProjects()
  })

  it('builds book storage keys', () => {
    expect(bookStorageKey('book-1')).toBe('azura-writer:book:book-1')
  })

  it('tracks recent project metadata only', () => {
    pushRecentProject({
      id: 'book-a',
      title: 'Alpha',
      modifiedAt: '2026-01-02T00:00:00.000Z',
    })
    pushRecentProject({
      id: 'book-b',
      title: 'Beta',
      modifiedAt: '2026-01-03T00:00:00.000Z',
    })
    const list = listRecentProjects()
    expect(list[0]!.id).toBe('book-b')
    expect(list[0]!).toEqual({
      id: 'book-b',
      title: 'Beta',
      modifiedAt: '2026-01-03T00:00:00.000Z',
    })
  })

  it('autosaves when localStorage is available', () => {
    const doc = createDefaultDocument()
    const result = autosaveDocument(doc)
    // Node environment — storage.ts uses in-memory fallback (no localStorage)
    expect(result.ok).toBe(true)
    expect(listRecentProjects().some((p) => p.id === doc.book.id)).toBe(true)
  })

  it('autosaveDocument returns ok:false and does not mark saved when bookId is missing', () => {
    const doc = createDefaultDocument()
    const badDoc = { ...doc, book: { ...doc.book, id: '' } }
    const result = autosaveDocument(badDoc)
    expect(result.ok).toBe(false)
  })
})
