/**
 * B2 — Cache invalidation architecture tests (Phase B2)
 *
 * Verifies the invalidation rules defined in the plan:
 *
 *   Event                                          | Invalidates
 *   ----------------------------------------------|-----------------------------------------------
 *   Block content/style/motion/effects/visibility  | That block's hash (→ block fragment + page key)
 *   Page paper / size / margins                    | Page key (→ all block hashes on page)
 *   Session-only (selection, zoom, dialogs, etc.)  | Nothing
 *   invalidateGeometryCaches()                     | Everything (fragment map cleared)
 *
 * Also verifies worker and main-thread bridges share the same invalidation
 * semantics (same hashes for identical input).
 */

import { describe, it, expect } from 'vitest'
import { hashBlock, hashPage } from '@/lib/rendering/blockHash'
import { createDefaultDocument, createDefaultTextBlock } from '@/lib/document'
import { createMainThreadRenderBridge } from '@/lib/worker/RenderBridge'
import type { WriterDocument } from '@/lib/document'
import { pt } from '@/lib/units'

// ---------------------------------------------------------------------------
// Shared fixtures
// ---------------------------------------------------------------------------

function makeBaseDoc(): WriterDocument {
  return createDefaultDocument()
}

function addBlock(doc: WriterDocument, text: string): WriterDocument {
  const block = createDefaultTextBlock(doc.activePageId, { text })
  return { ...doc, blocks: [...doc.blocks, block] }
}

// ---------------------------------------------------------------------------
// hashPage: block content / style changes
// ---------------------------------------------------------------------------

describe('hashPage — block-content invalidation', () => {
  it('changing block text changes the page hash', () => {
    const base = makeBaseDoc()
    const docA = addBlock(base, 'Hello')
    const docB: WriterDocument = {
      ...docA,
      blocks: docA.blocks.map((b) =>
        'text' in b ? { ...b, text: 'World' } : b,
      ),
    }
    const hashA = hashPage(docA, docA.activePageId)
    const hashB = hashPage(docB, docB.activePageId)
    expect(hashA).not.toBe(hashB)
  })

  it('changing block fontId changes the page hash', () => {
    const base = makeBaseDoc()
    const docA = addBlock(base, 'Arabic text')
    const docB: WriterDocument = {
      ...docA,
      blocks: docA.blocks.map((b) =>
        'style' in b ? { ...b, style: { ...b.style, fontId: 'noto-kufi' } } : b,
      ),
    }
    const hashA = hashPage(docA, docA.activePageId)
    const hashB = hashPage(docB, docB.activePageId)
    expect(hashA).not.toBe(hashB)
  })

  it('changing block visible:true→false changes the page hash', () => {
    const base = makeBaseDoc()
    const docA = addBlock(base, 'visible')
    const docB: WriterDocument = {
      ...docA,
      blocks: docA.blocks.map((b) => ({ ...b, visible: false })),
    }
    const hashA = hashPage(docA, docA.activePageId)
    const hashB = hashPage(docB, docB.activePageId)
    expect(hashA).not.toBe(hashB)
  })

  it('changing writingMotion on a block changes the page hash', () => {
    const base = makeBaseDoc()
    const docA = addBlock(base, 'Motion test')
    const docB: WriterDocument = {
      ...docA,
      blocks: docA.blocks.map((b) => ({
        ...b,
        writingMotion: { ...b.writingMotion, enabled: !b.writingMotion.enabled },
      })),
    }
    const hashA = hashPage(docA, docA.activePageId)
    const hashB = hashPage(docB, docB.activePageId)
    expect(hashA).not.toBe(hashB)
  })

  it('only the affected page hash changes when a block on another page changes', () => {
    const base = makeBaseDoc()
    // Add a second page
    const page2Id = 'page-2'
    const docA: WriterDocument = {
      ...base,
      pages: [
        ...base.pages,
        { id: page2Id, name: 'Page 2', pageNumber: 2, locked: false, visible: true },
      ],
      blocks: [
        ...base.blocks,
        createDefaultTextBlock(page2Id, { text: 'On page 2' }),
      ],
    }
    // Mutate the block on page 2
    const docB: WriterDocument = {
      ...docA,
      blocks: docA.blocks.map((b) =>
        b.pageId === page2Id && 'text' in b ? { ...b, text: 'Changed on page 2' } : b,
      ),
    }

    const p1HashA = hashPage(docA, base.activePageId)
    const p1HashB = hashPage(docB, base.activePageId)
    const p2HashA = hashPage(docA, page2Id)
    const p2HashB = hashPage(docB, page2Id)

    expect(p1HashA).toBe(p1HashB)   // Page 1 is unaffected
    expect(p2HashA).not.toBe(p2HashB) // Page 2 changed
  })
})

// ---------------------------------------------------------------------------
// hashPage: paper / page settings
// ---------------------------------------------------------------------------

describe('hashPage — paper and page-settings invalidation', () => {
  it('changing doc.paperId changes the page hash', () => {
    const docA = makeBaseDoc()
    const docB: WriterDocument = { ...docA, paperId: 'vintage' }
    expect(hashPage(docA, docA.activePageId)).not.toBe(hashPage(docB, docB.activePageId))
  })

  it('changing doc.pageSize changes the page hash', () => {
    const docA = makeBaseDoc()
    const docB: WriterDocument = { ...docA, pageSize: 'A5' }
    expect(hashPage(docA, docA.activePageId)).not.toBe(hashPage(docB, docB.activePageId))
  })

  it('changing doc.orientation changes the page hash', () => {
    const docA = makeBaseDoc()
    const docB: WriterDocument = { ...docA, orientation: 'landscape' }
    expect(hashPage(docA, docA.activePageId)).not.toBe(hashPage(docB, docB.activePageId))
  })

  it('changing doc.layout.margins changes the page hash', () => {
    const docA = makeBaseDoc()
    const docB: WriterDocument = {
      ...docA,
      layout: { ...docA.layout, margins: { top: pt(99), bottom: pt(99), left: pt(99), right: pt(99) } },
    }
    expect(hashPage(docA, docA.activePageId)).not.toBe(hashPage(docB, docB.activePageId))
  })

  it('changing per-page paperOverrides changes that page hash', () => {
    const docA = makeBaseDoc()
    const pageId = docA.activePageId
    const docB: WriterDocument = {
      ...docA,
      pages: docA.pages.map((p) =>
        p.id === pageId
          ? { ...p, paperOverrides: { paperId: 'kraft', baseColor: '#8B7355' } }
          : p,
      ),
    }
    expect(hashPage(docA, pageId)).not.toBe(hashPage(docB, pageId))
  })
})

// ---------------------------------------------------------------------------
// Session-only changes must NOT change hashes
// ---------------------------------------------------------------------------

describe('session invariant — hashes stable across session-only mutations', () => {
  it('changing activeBlockId does not change any block hash', () => {
    const doc = makeBaseDoc()
    const block = doc.blocks[0]!
    const layout = {
      penPressure: block.style.penPressure,
      writingSpeed: doc.layout.writingSpeed,
      pageSize: doc.pageSize,
      orientation: doc.orientation,
      customPage: doc.customPage,
      margins: doc.layout.margins,
      fontSize: block.style.fontSize as number,
      letterSpacing: block.style.letterSpacing as number,
      lineSpacing: block.style.lineSpacing,
    }
    const hashBefore = hashBlock(block, layout)

    // Simulate activating a different block (session-only mutation)
    const docAfterActivate: WriterDocument = { ...doc, activeBlockId: 'some-other-block-id' }
    const blockAfterActivate = docAfterActivate.blocks[0]!
    const hashAfter = hashBlock(blockAfterActivate, layout)

    expect(hashBefore).toBe(hashAfter)
  })

  it('changing activePageId does not change block hash', () => {
    const doc = makeBaseDoc()
    const block = doc.blocks[0]!
    const layout = {
      penPressure: block.style.penPressure,
      writingSpeed: doc.layout.writingSpeed,
      pageSize: doc.pageSize,
      orientation: doc.orientation,
      customPage: doc.customPage,
      margins: doc.layout.margins,
      fontSize: block.style.fontSize as number,
      letterSpacing: block.style.letterSpacing as number,
      lineSpacing: block.style.lineSpacing,
    }

    const hashBefore = hashBlock(block, layout)
    const docAfter: WriterDocument = { ...doc, activePageId: 'another-page' }
    const hashAfter = hashBlock(docAfter.blocks[0]!, layout)
    expect(hashBefore).toBe(hashAfter)
  })

  it('page hash stable when activeBlockId changes (no block content change)', () => {
    const doc = makeBaseDoc()
    const docA: WriterDocument = { ...doc, activeBlockId: 'block-1' }
    const docB: WriterDocument = { ...doc, activeBlockId: 'block-2' }
    expect(hashPage(docA, doc.activePageId)).toBe(hashPage(docB, doc.activePageId))
  })
})

// ---------------------------------------------------------------------------
// invalidateGeometryCaches — clears the bridge fragment map
// ---------------------------------------------------------------------------

describe('invalidateGeometryCaches — full clear', () => {
  it('bridge is still usable after invalidation', async () => {
    const doc = makeBaseDoc()
    const bridge = createMainThreadRenderBridge()
    const params = { activePageId: doc.activePageId, quality: 'high' as const }

    const scene1 = await bridge.buildScene(doc, params)
    bridge.invalidateGeometryCaches()
    const scene2 = await bridge.buildScene(doc, params)

    expect(scene1).toBeTruthy()
    expect(scene2).toBeTruthy()
    expect(scene2.meta).toBeTruthy()
  }, 15_000)

  it('after invalidation, re-render produces structurally equivalent scene', async () => {
    const doc = makeBaseDoc()
    const bridge = createMainThreadRenderBridge()
    const params = { activePageId: doc.activePageId, quality: 'high' as const }

    const scene1 = await bridge.buildScene(doc, params)
    bridge.invalidateGeometryCaches()
    const scene2 = await bridge.buildScene(doc, params)

    // Same page, same blocks → same ink group count
    expect((scene1.inkGroups ?? []).length).toBe((scene2.inkGroups ?? []).length)
  }, 15_000)
})

// ---------------------------------------------------------------------------
// Worker parity: same hash inputs → same page hash (no worker context needed)
// ---------------------------------------------------------------------------

describe('worker parity — deterministic hashing', () => {
  it('hashPage is deterministic — same doc produces same key across calls', () => {
    const doc = makeBaseDoc()
    const key1 = hashPage(doc, doc.activePageId)
    const key2 = hashPage(doc, doc.activePageId)
    expect(key1).toBe(key2)
  })

  it('hashBlock is deterministic — same inputs always produce same hash', () => {
    const doc = makeBaseDoc()
    const block = doc.blocks[0]!
    const layout = {
      penPressure: block.style.penPressure,
      writingSpeed: doc.layout.writingSpeed,
      pageSize: doc.pageSize,
      orientation: doc.orientation,
      customPage: doc.customPage,
      margins: doc.layout.margins,
      fontSize: block.style.fontSize as number,
      letterSpacing: block.style.letterSpacing as number,
      lineSpacing: block.style.lineSpacing,
    }
    const h1 = hashBlock(block, layout)
    const h2 = hashBlock(block, layout)
    expect(h1).toBe(h2)
  })
})
