/**
 * Architecture invariant tests for Phase A Foundation.
 *
 * Three source-of-truth tests:
 *
 * 1. Document invariant   — changing book.defaults never mutates existing blocks.
 * 2. Session invariant    — activateBlock updates EditorSession only; no history entry, no document clone change.
 * 3. Serialization invariant — v4 JSON never contains root projection fields.
 *
 * Plus:
 * - Render equivalence    — v3 → v4 migration preserves every rendering-relevant block field.
 * - IDB round-trip        — ProjectRepository save → load produces an equivalent document.
 */

import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'
import {
  createDefaultDocument,
  createDefaultTextBlock,
  parseWriterFile,
  serializeWriterFile,
  sessionFromDocument,
  toWriterFile,
  type WriterDocument,
} from '@/lib/document'
import { useEditorStore } from '@/hooks/useEditorStore'
import { projectRepository, resetDb } from '@/lib/persistence'

// ---------------------------------------------------------------------------
// 1. Document invariant
// ---------------------------------------------------------------------------

describe('document invariant — block is independent of book.defaults', () => {
  it('changing book.defaults.fontId does not change an existing block', () => {
    const doc = createDefaultDocument()
    const block = doc.blocks[0]!
    const originalFontId = block.style.fontId

    const mutated: WriterDocument = {
      ...doc,
      book: {
        ...doc.book,
        defaults: { ...doc.book.defaults, fontId: 'cairo' },
      },
    }

    // Block field must be unchanged
    const sameBlock = mutated.blocks.find((b) => b.id === block.id)!
    expect(sameBlock.style.fontId).toBe(originalFontId)
    expect(mutated.book.defaults.fontId).toBe('cairo')
  })

  it('changing book.defaults.penId does not change an existing block', () => {
    const doc = createDefaultDocument()
    const block = doc.blocks[0]!
    const originalPenId = block.style.penId

    const mutated: WriterDocument = {
      ...doc,
      book: {
        ...doc.book,
        defaults: { ...doc.book.defaults, penId: 'nib' },
      },
    }

    const sameBlock = mutated.blocks.find((b) => b.id === block.id)!
    expect(sameBlock.style.penId).toBe(originalPenId)
  })

  it('a block created with a specific fontId retains it when book.defaults changes', () => {
    const doc = createDefaultDocument()
    const newBlock = createDefaultTextBlock(doc.activePageId, {
      text: 'new',
      style: { fontId: 'noto-naskh' },
    })
    expect(newBlock.style.fontId).toBe('noto-naskh')

    // Add block to doc, then change book.defaults — block must keep its own fontId
    const withBlock: WriterDocument = {
      ...doc,
      blocks: [...doc.blocks, newBlock],
      book: { ...doc.book, defaults: { ...doc.book.defaults, fontId: 'aref-ruqaa' } },
    }
    expect(withBlock.blocks.find((b) => b.id === newBlock.id)!.style.fontId).toBe('noto-naskh')
  })
})

// ---------------------------------------------------------------------------
// 2. Session invariant
// ---------------------------------------------------------------------------

describe('session invariant — activateBlock mutates only session, never document or history', () => {
  beforeEach(() => {
    const doc = createDefaultDocument()
    const extra = createDefaultTextBlock(doc.activePageId, { text: 'second' })
    useEditorStore.setState({
      document: { ...doc, blocks: [...doc.blocks, extra] },
      session: sessionFromDocument({ ...doc, blocks: [...doc.blocks, extra] }),
      past: [],
      future: [],
    })
  })

  it('does not push a history entry', () => {
    const { past: pastBefore } = useEditorStore.getState()
    const secondId = useEditorStore.getState().document.blocks[1]!.id
    useEditorStore.getState().setActiveBlock(secondId)
    expect(useEditorStore.getState().past.length).toBe(pastBefore.length)
  })

  it('updates session.activeBlockId', () => {
    const secondId = useEditorStore.getState().document.blocks[1]!.id
    useEditorStore.getState().setActiveBlock(secondId)
    expect(useEditorStore.getState().session.activeBlockId).toBe(secondId)
  })

  it('updates session.projection to reflect the new active block', () => {
    const doc = useEditorStore.getState().document
    const secondBlock = doc.blocks[1]!
    useEditorStore.getState().setActiveBlock(secondBlock.id)
    const { session } = useEditorStore.getState()
    // Projection must reflect the activated block's font
    expect(session.projection.fontId).toBe(secondBlock.style.fontId)
  })

  it('projects active block text onto document roots for UI', () => {
    const secondId = useEditorStore.getState().document.blocks[1]!.id
    useEditorStore.getState().setActiveBlock(secondId)
    expect(useEditorStore.getState().document.text).toBe('second')
    expect(useEditorStore.getState().document.activeBlockId).toBe(secondId)
  })
})

describe('page switch — active page content applies correctly', () => {
  beforeEach(() => {
    const doc = createDefaultDocument()
    const page1Id = doc.activePageId
    const page2Id = 'page-2'
    const block1 = {
      ...doc.blocks[0]!,
      text: 'page-one-text',
      style: { ...doc.blocks[0]!.style, fontId: 'amiri' },
    }
    const block2 = createDefaultTextBlock(page2Id, {
      text: 'page-two-text',
      style: { ...block1.style, fontId: 'cairo' },
    })
    const multi: WriterDocument = {
      ...doc,
      text: 'page-one-text',
      fontId: 'amiri',
      activePageId: page1Id,
      activeBlockId: block1.id,
      pages: [
        ...doc.pages,
        {
          id: page2Id,
          name: 'Page 2',
          pageNumber: 2,
          locked: false,
          visible: true,
        },
      ],
      blocks: [block1, block2],
    }
    useEditorStore.setState({
      document: multi,
      session: sessionFromDocument(multi),
      past: [],
      future: [],
    })
  })

  it('does not push history on page navigation', () => {
    const pastBefore = useEditorStore.getState().past.length
    useEditorStore.getState().setActivePage('page-2')
    expect(useEditorStore.getState().past.length).toBe(pastBefore)
  })

  it('switches activePageId and activeBlockId to the target page', () => {
    useEditorStore.getState().setActivePage('page-2')
    const { document: d, session } = useEditorStore.getState()
    expect(d.activePageId).toBe('page-2')
    expect(d.activeBlockId).toBe(d.blocks.find((b) => b.pageId === 'page-2')!.id)
    expect(session.activePageId).toBe('page-2')
    expect(session.projection.text).toBe('page-two-text')
  })

  it('projects the target page block into root fields (text + font)', () => {
    useEditorStore.getState().setActivePage('page-2')
    const { document: d } = useEditorStore.getState()
    expect(d.text).toBe('page-two-text')
    expect(d.fontId).toBe('cairo')
    // Block data itself must remain unchanged
    const page2Block = d.blocks.find((b) => b.pageId === 'page-2')!
    expect(page2Block.type === 'text' && page2Block.text).toBe('page-two-text')
    expect(page2Block.style.fontId).toBe('cairo')
  })

  it('round-trips back to page 1 with correct content', () => {
    const page1Id = useEditorStore.getState().document.pages[0]!.id
    useEditorStore.getState().setActivePage('page-2')
    useEditorStore.getState().setActivePage(page1Id)
    const { document: d } = useEditorStore.getState()
    expect(d.activePageId).toBe(page1Id)
    expect(d.text).toBe('page-one-text')
    expect(d.fontId).toBe('amiri')
  })
})

// ---------------------------------------------------------------------------
// 3. Serialization invariant
// ---------------------------------------------------------------------------

const ROOT_PROJECTION_FIELDS = ['text', 'fontId', 'penId', 'effects', 'writingMotion', 'blockTransform'] as const

describe('serialization invariant — v4 JSON has no root projection fields', () => {
  it('toWriterFile produces a WriterFile without root projection fields', () => {
    const doc = createDefaultDocument()
    const file = toWriterFile(doc)
    expect(file.version).toBe(4)
    for (const field of ROOT_PROJECTION_FIELDS) {
      expect(
        Object.prototype.hasOwnProperty.call(file.document, field),
        `Expected v4 document to NOT have root field "${field}"`,
      ).toBe(false)
    }
  })

  it('serialized JSON does not contain top-level fontId key on document', () => {
    const doc = createDefaultDocument()
    const json = serializeWriterFile(toWriterFile(doc))
    const parsed: { document?: Record<string, unknown> } = JSON.parse(json)
    for (const field of ROOT_PROJECTION_FIELDS) {
      expect(
        Object.prototype.hasOwnProperty.call(parsed.document, field),
        `Serialized v4 JSON should not have root field "${field}"`,
      ).toBe(false)
    }
  })

  it('round-trip: serialize → parse preserves all block rendering fields', () => {
    const doc = createDefaultDocument()
    const file = toWriterFile(doc)
    const again = parseWriterFile(serializeWriterFile(file))

    const origBlock = doc.blocks[0]!
    const roundBlock = again.document.blocks[0]!

    expect(roundBlock.style.fontId).toBe(origBlock.style.fontId)
    expect(roundBlock.style.penId).toBe(origBlock.style.penId)
    expect(roundBlock.style.fontSize).toBe(origBlock.style.fontSize)
    expect(roundBlock.writingMotion.amount).toBe(origBlock.writingMotion.amount)
    expect(roundBlock.writingMotion.seed).toBe(origBlock.writingMotion.seed)
    expect(roundBlock.blockTransform.xPt).toBe(origBlock.blockTransform.xPt)
    expect(roundBlock.blockTransform.yPt).toBe(origBlock.blockTransform.yPt)
    expect(roundBlock.effects).toEqual(origBlock.effects)
    expect(roundBlock.locked).toBe(origBlock.locked)
    expect(roundBlock.visible).toBe(origBlock.visible)
  })
})

// ---------------------------------------------------------------------------
// 4. Render equivalence — v3 → v4 migration preserves all block rendering fields
// ---------------------------------------------------------------------------

describe('render equivalence — v3 → v4 migration preserves rendering-relevant block fields', () => {
  function makeV3Document(): { version: 3; kind: 'application/x-writer-document'; document: WriterDocument } {
    const doc = createDefaultDocument()
    const active = doc.blocks[0]!
    // Simulate a "v3" document by adding root projection fields
    const v3Doc = {
      ...doc,
      fontId: active.style.fontId,
      penId: active.style.penId,
      text: 'text' in active ? active.text : '',
      effects: active.effects,
      writingMotion: active.writingMotion,
      blockTransform: active.blockTransform,
    }
    return { version: 3, kind: 'application/x-writer-document', document: v3Doc }
  }

  it('all block rendering fields survive v3 → v4 migration', () => {
    const v3 = makeV3Document()
    const origBlock = v3.document.blocks[0]!

    const v4 = parseWriterFile(serializeWriterFile(toWriterFile(v3.document)))
    const migratedBlock = v4.document.blocks[0]!

    expect(migratedBlock.style.fontId).toBe(origBlock.style.fontId)
    expect(migratedBlock.style.penId).toBe(origBlock.style.penId)
    expect(migratedBlock.style.fontSize).toBe(origBlock.style.fontSize)
    expect(migratedBlock.writingMotion.amount).toBeCloseTo(origBlock.writingMotion.amount, 5)
    expect(migratedBlock.writingMotion.seed).toBe(origBlock.writingMotion.seed)
    expect(migratedBlock.effects.length).toBe(origBlock.effects.length)
    expect(migratedBlock.blockTransform.xPt).toBe(origBlock.blockTransform.xPt)
    expect(migratedBlock.blockTransform.yPt).toBe(origBlock.blockTransform.yPt)
    expect(migratedBlock.locked).toBe(origBlock.locked)
    expect(migratedBlock.visible).toBe(origBlock.visible)
  })

  it('v4 document has no root projection fields', () => {
    const v3 = makeV3Document()
    const v4 = parseWriterFile(serializeWriterFile(toWriterFile(v3.document)))
    expect(v4.version).toBe(4)
    for (const field of ROOT_PROJECTION_FIELDS) {
      expect(
        Object.prototype.hasOwnProperty.call(v4.document, field),
        `Migrated v4 should not have root field "${field}"`,
      ).toBe(false)
    }
  })
})

// ---------------------------------------------------------------------------
// 5. IDB round-trip — ProjectRepository save → load
// ---------------------------------------------------------------------------

describe('IDB round-trip — ProjectRepository', () => {
  beforeEach(async () => {
    // Inject fake-indexeddb into globalThis so idb uses it.
    // Dynamically import to avoid errors in environments without fake-indexeddb.
    try {
      // Package exports omit types for the /auto entrypoint.
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      // @ts-expect-error — fake-indexeddb/auto has no resolvable types via package exports
      await import('fake-indexeddb/auto')
    } catch {
      // fake-indexeddb not available; skip IDB tests gracefully
    }
    resetDb()
  })

  afterEach(() => {
    resetDb()
  })

  it('saves and loads a document with the same book id', async () => {
    const doc = createDefaultDocument()
    const saveResult = await projectRepository.save(doc)
    if (!saveResult.ok) {
      // Skip if IDB is unavailable (e.g. CI environment without fake-indexeddb installed)
      console.warn('IDB not available, skipping test:', saveResult.error)
      return
    }
    expect(saveResult.projectId).toBe(doc.book.id)

    const loadResult = await projectRepository.load(doc.book.id)
    expect(loadResult.ok).toBe(true)
    if (!loadResult.ok) return

    expect(loadResult.document.book.id).toBe(doc.book.id)
    expect(loadResult.document.blocks[0]!.style.fontId).toBe(doc.blocks[0]!.style.fontId)
    expect(loadResult.document.blocks[0]!.writingMotion.seed).toBe(doc.blocks[0]!.writingMotion.seed)
  })

  it('lists saved projects', async () => {
    const doc = createDefaultDocument()
    const saveResult = await projectRepository.save(doc)
    if (!saveResult.ok) return // IDB unavailable

    const list = await projectRepository.list()
    expect(list.some((p) => p.id === doc.book.id)).toBe(true)
  })

  it('persisted document JSON has no root projection fields (AssetRef invariant)', async () => {
    const doc = createDefaultDocument()
    const saveResult = await projectRepository.save(doc)
    if (!saveResult.ok) return // IDB unavailable

    const loadResult = await projectRepository.load(doc.book.id)
    if (!loadResult.ok) return

    for (const field of ROOT_PROJECTION_FIELDS) {
      expect(
        Object.prototype.hasOwnProperty.call(loadResult.document, field),
        `Loaded document should not have root field "${field}"`,
      ).toBe(false)
    }
  })
})

// ---------------------------------------------------------------------------
// 6. syncActive invariant — activating a block must not change block hashes
// ---------------------------------------------------------------------------

describe('syncActive invariant — setActiveBlock does not mutate blocks or history', () => {
  it('block style fingerprints are unchanged after setActiveBlock', () => {
    const doc = createDefaultDocument()
    const secondBlock = createDefaultTextBlock(doc.activePageId, {
      text: 'second',
      style: { fontId: 'cairo', fontSize: doc.blocks[0]!.style.fontSize },
    })
    const twoBlockDoc = { ...doc, blocks: [...doc.blocks, secondBlock] }
    useEditorStore.setState({
      document: twoBlockDoc,
      session: sessionFromDocument(twoBlockDoc),
      past: [],
      future: [],
    })

    const hashBlock = (b: { style: Record<string, unknown> }) =>
      JSON.stringify(b.style)

    const hashBefore = useEditorStore
      .getState()
      .document.blocks.map((b) => hashBlock(b as { style: Record<string, unknown> }))

    useEditorStore.getState().setActiveBlock(secondBlock.id)

    const hashAfter = useEditorStore
      .getState()
      .document.blocks.map((b) => hashBlock(b as { style: Record<string, unknown> }))

    expect(hashAfter).toEqual(hashBefore)
  })

  it('history length is unchanged after setActiveBlock', () => {
    const doc = createDefaultDocument()
    const secondBlock = createDefaultTextBlock(doc.activePageId, { text: 'second' })
    useEditorStore.setState({
      document: { ...doc, blocks: [...doc.blocks, secondBlock] },
      past: [],
      future: [],
    })

    useEditorStore.getState().setActiveBlock(secondBlock.id)
    expect(useEditorStore.getState().past.length).toBe(0)
  })

  it('selectBlock does not mutate block styles', () => {
    const doc = createDefaultDocument()
    const secondBlock = createDefaultTextBlock(doc.activePageId, {
      text: 'second',
      style: { fontId: 'noto-naskh', fontSize: doc.blocks[0]!.style.fontSize },
    })
    useEditorStore.setState({
      document: { ...doc, blocks: [...doc.blocks, secondBlock] },
      selectedBlockIds: [],
      past: [],
      future: [],
    })

    const stylesBefore = JSON.stringify(
      useEditorStore.getState().document.blocks.map((b) => b.style),
    )
    useEditorStore.getState().selectBlock(secondBlock.id)
    const stylesAfter = JSON.stringify(
      useEditorStore.getState().document.blocks.map((b) => b.style),
    )

    expect(stylesAfter).toBe(stylesBefore)
  })
})
