import type { LayoutSettings, WriterDocument, WriterBlock, DocumentPage } from './index'
import {
  createDefaultDocument,
  createId,
  cloneBlock,
  normalizeDocumentPage,
  renumberPages,
} from './index'
import { createDefaultBookMeta } from './book'
import { pt, color, opacity } from '@/lib/units'

export type TemplateCategory = 'blank' | 'letter' | 'journal' | 'certificate' | 'social' | 'custom'

/** A serialisable document skeleton. Blocks carry placeholder content. */
export type DocumentTemplate = {
  id: string
  name: string
  description: string
  category: TemplateCategory
  /** CSS color for the thumbnail swatch, e.g. '#f5f0e8' */
  thumbnailColor?: string
  book: {
    title?: string
    pageSize: string
    orientation: 'portrait' | 'landscape'
    fontId: string
    penId: string
    paperId: string
  }
  pages: Array<{
    id: string
    name: string
    paperOverrides?: DocumentPage['paperOverrides']
  }>
  /** Block shapes matching WriterBlock but typed loosely for JSON compat */
  blocks: WriterBlock[]
  layout?: Partial<LayoutSettings>
}

/**
 * Instantiate a template into a fresh WriterDocument.
 * All page + block IDs are replaced with new ones so multiple instances
 * of the same template never share IDs.
 */
export function createDocumentFromTemplate(tpl: DocumentTemplate): WriterDocument {
  const base = createDefaultDocument()

  // Build new ID maps
  const pageIdMap = new Map<string, string>()
  const newPages: DocumentPage[] = tpl.pages.map((p, i) => {
    const newId = createId('page')
    pageIdMap.set(p.id, newId)
    return normalizeDocumentPage(
      {
        id: newId,
        name: p.name,
        paperOverrides: p.paperOverrides,
      },
      i,
    )
  })
  const pages = renumberPages(newPages)

  // Clone blocks with fresh IDs, remapping pageIds
  const newBlocks: WriterBlock[] = tpl.blocks.map((b) => {
    const newPageId = pageIdMap.get(b.pageId) ?? pages[0]?.id ?? createId('page')
    return cloneBlock(b, { offset: false, newSeed: true, pageId: newPageId })
  })

  const firstPage = pages[0]
  const firstBlock = newBlocks[0]

  const book = createDefaultBookMeta({
    title: tpl.book.title ?? 'Untitled',
    defaults: {
      pageSize: tpl.book.pageSize as WriterDocument['pageSize'],
      orientation: tpl.book.orientation,
      fontId: tpl.book.fontId,
      penId: tpl.book.penId,
      paperId: tpl.book.paperId,
      writerName: base.book.defaults.writerName,
    },
  })

  return {
    ...base,
    docName: `${tpl.name}.wrdoc`,
    book,
    fontId: tpl.book.fontId,
    penId: tpl.book.penId,
    paperId: tpl.book.paperId,
    pageSize: tpl.book.pageSize as WriterDocument['pageSize'],
    orientation: tpl.book.orientation,
    layout: tpl.layout
      ? { ...base.layout, ...tpl.layout }
      : base.layout,
    pages,
    blocks: newBlocks,
    activePageId: firstPage?.id ?? base.activePageId,
    activeBlockId: firstBlock?.id ?? base.activeBlockId,
    // Pick text / direction mirrors from first text block if available
    text: firstBlock?.type === 'text' ? firstBlock.text : base.text,
    textDirection:
      firstBlock?.style?.textDirection ?? base.textDirection,
  }
}

/**
 * Extract a DocumentTemplate from an existing WriterDocument.
 * Strips session state, keeps pages + blocks + book defaults.
 */
export function extractTemplateFromDocument(
  doc: WriterDocument,
  meta: Pick<DocumentTemplate, 'name' | 'description' | 'category'>,
): DocumentTemplate {
  return {
    id: `user-${createId('tpl')}`,
    name: meta.name,
    description: meta.description,
    category: meta.category,
    thumbnailColor: undefined,
    book: {
      title: meta.name,
      pageSize: doc.pageSize,
      orientation: doc.orientation,
      fontId: doc.fontId,
      penId: doc.penId,
      paperId: doc.paperId,
    },
    pages: doc.pages.map((p) => ({
      id: p.id,
      name: p.name,
      paperOverrides: p.paperOverrides,
    })),
    // Deep-clone blocks so the template is independent of the doc
    blocks: doc.blocks.map((b) => ({ ...b })),
    layout: {
      fontSize: doc.layout.fontSize,
      letterSpacing: doc.layout.letterSpacing,
      lineSpacing: doc.layout.lineSpacing,
      margins: { ...doc.layout.margins },
    },
  }
}
