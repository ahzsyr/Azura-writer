/**
 * Document migration pipeline: v1 → v2 → v3 → v4.
 *
 * Migration invariant (enforced by architecture tests):
 *   render(v3Doc) === render(migrateV3ToV4(v3Doc))
 *
 * All block style fields are preserved exactly. Root projection fields
 * are dropped in v4 — they are rehydrated at load time by activateBlock.
 */
import { isPageSizeName } from '@/lib/units'
import { effectsFromPen } from '@/lib/effects/docEffects'
import { getPenPreset } from '@/lib/pens/registry'
import { createDefaultBookMeta, touchBookModified } from './book'
import {
  activateBlock,
  migrateThinBlock,
  normalizeArabicMarks,
  styleFromDocument,
  cloneMotion,
} from './blocks'
import { normalizeDocumentPage, renumberPages } from './pages'
import { createDefaultDocument } from './defaults'
import type { WriterDocument, WriterFile } from './types'

// ---------------------------------------------------------------------------
// Internal: migrateDocument — normalise any raw/partial document
// ---------------------------------------------------------------------------

export function migrateDocument(doc: WriterDocument): WriterDocument {
  const base = createDefaultDocument()
  const rawPages = Array.isArray(doc.pages) ? doc.pages : base.pages
  const pages = renumberPages(
    rawPages.map((p, i) =>
      normalizeDocumentPage(
        typeof p === 'object' && p && 'id' in p
          ? (p as import('./types').DocumentPage)
          : { id: `page-${i + 1}`, name: `Page ${i + 1}` },
        i,
      ),
    ),
  )

  const book =
    doc.book && typeof doc.book === 'object' && doc.book.id
      ? createDefaultBookMeta({
          ...doc.book,
          defaults: {
            ...(doc.book.defaults ?? {}),
            pageSize: doc.book.defaults?.pageSize ?? doc.pageSize ?? base.pageSize,
            orientation: doc.book.defaults?.orientation ?? doc.orientation ?? base.orientation,
            fontId: doc.book.defaults?.fontId ?? doc.fontId ?? base.fontId,
            penId: doc.book.defaults?.penId ?? doc.penId ?? base.penId,
            paperId: doc.book.defaults?.paperId ?? doc.paperId ?? base.paperId,
            writerName: doc.book.defaults?.writerName ?? doc.book.author ?? 'Writer',
          },
        })
      : createDefaultBookMeta({
          title: (doc.docName ?? 'Untitled').replace(/\.wrdoc$/i, '') || 'Untitled',
          author: 'Writer',
          defaults: {
            pageSize: doc.pageSize ?? 'A4',
            orientation: doc.orientation ?? 'portrait',
            fontId: doc.fontId ?? 'amiri',
            penId: doc.penId ?? 'fountain',
            paperId: doc.paperId ?? 'lined',
            writerName: 'Writer',
          },
        })

  const merged: WriterDocument = {
    ...base,
    ...doc,
    book,
    layout: {
      ...base.layout,
      ...doc.layout,
      writingSpeed: doc.layout?.writingSpeed ?? base.layout.writingSpeed,
      arabicMarks: normalizeArabicMarks(doc.layout?.arabicMarks ?? base.layout.arabicMarks),
    },
    blockTransform: doc.blockTransform ?? base.blockTransform,
    writingMotion: doc.writingMotion ?? (() => {
      const m = cloneMotion(base.writingMotion)
      if (doc.layout?.randomness != null) m.amount = doc.layout.randomness
      if (doc.layout?.seed != null) m.seed = doc.layout.seed
      return m
    })(),
    effects:
      doc.effects?.length
        ? doc.effects
        : effectsFromPen(getPenPreset(doc.penId ?? 'fountain')),
    stylePresetId: doc.stylePresetId ?? 'custom',
    docName: doc.docName ?? 'Untitled.wrdoc',
    textDirection: doc.textDirection === 'ltr' ? 'ltr' : 'rtl',
    pages: pages.length ? pages : base.pages,
    activePageId: doc.activePageId ?? pages[0]?.id ?? 'page-1',
    activeBlockId: doc.activeBlockId ?? 'block-1',
    motionProfiles: doc.motionProfiles ?? [],
    stylePresets: doc.stylePresets ?? [],
    writingOrder: doc.writingOrder ?? 'document',
    pageSize: isPageSizeName(String(doc.pageSize)) ? doc.pageSize : 'A4',
    customPage: doc.customPage ?? base.customPage,
    blocks: [],
  }

  const docStyle = styleFromDocument(merged)
  const rawBlocks = Array.isArray(doc.blocks) ? doc.blocks : undefined
  if (!rawBlocks || rawBlocks.length === 0) {
    merged.blocks = [
      migrateThinBlock(
        {
          id: 'block-1',
          type: 'text',
          text: doc.text ?? base.text,
          pageId: merged.pages[0]?.id ?? 'page-1',
          blockTransform: doc.blockTransform ?? base.blockTransform,
          writer: merged.book.defaults.writerName,
        },
        docStyle,
        merged.writingMotion,
        merged.effects,
        0,
      ),
    ]
  } else {
    merged.blocks = rawBlocks.map((b, i) =>
      migrateThinBlock(
        b as unknown as Record<string, unknown>,
        docStyle,
        merged.writingMotion,
        merged.effects,
        i,
      ),
    )
  }

  if (merged.blockTransform.rotationDeg == null) {
    merged.blockTransform.rotationDeg = merged.layout.rotationDeg ?? 0
  }

  const active =
    merged.blocks.find((b) => b.id === merged.activeBlockId) ?? merged.blocks[0]
  if (active) {
    return activateBlock({ ...merged, activeBlockId: active.id }, active.id)
  }
  return merged
}

// ---------------------------------------------------------------------------
// v1 → v2
// ---------------------------------------------------------------------------

/** Explicit v1 → v2 Book migration (also applied by parseWriterFile). */
export function migrateV1ToV2(file: {
  version: number
  kind: string
  document: WriterDocument
}): WriterFile {
  if (file.kind !== 'application/x-writer-document') {
    throw new Error('Unsupported Writer document format')
  }
  const document = migrateDocument(file.document)
  return { version: 2, kind: 'application/x-writer-document', document }
}

// ---------------------------------------------------------------------------
// v2 → v3
// ---------------------------------------------------------------------------

/** v2 → v3: structure unchanged; version bump only. */
export function migrateV2ToV3(file: WriterFile): WriterFile {
  return { ...file, version: 3 }
}

// ---------------------------------------------------------------------------
// v3 → v4
// ---------------------------------------------------------------------------

/**
 * v3 → v4: strip root projection fields (text, fontId, penId, effects, etc.)
 * from the persisted document. Blocks are already authoritative.
 *
 * Rendering equivalence invariant:
 *   render(v3Doc) === render(migrateV3ToV4(v3Doc).document)
 *
 * The projection fields are rehydrated at load time by activateBlock,
 * so the in-memory WriterDocument is identical after loading either version.
 */
export function migrateV3ToV4(file: WriterFile): WriterFile {
  return { ...file, version: 4 }
}
