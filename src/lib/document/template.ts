import type { LayoutSettings, WriterDocument, WriterBlock, DocumentPage } from './index'
import {
  createDefaultDocument,
  createId,
  cloneBlock,
  cloneEffects,
  cloneMotion,
  cloneStyle,
  normalizeDocumentPage,
  renumberPages,
  updateBlocksByIds,
} from './index'
import { createDefaultBookMeta } from './book'
import { touchBookModified } from './book'

export type TemplateCategory = 'blank' | 'letter' | 'journal' | 'certificate' | 'social' | 'custom'

/** A serialisable document skeleton. Blocks carry placeholder content. */
export type DocumentTemplate = {
  id: string
  name: string
  description: string
  category: TemplateCategory
  tags?: string[]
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

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

export function isBlockModifiedFromOrigin(block: WriterBlock): boolean {
  const origin = block.templateOrigin
  if (!origin) return false
  if (!sameValue(block.blockTransform, origin.blockTransform)) return true
  for (const key of Object.keys(origin.style) as Array<keyof typeof origin.style>) {
    if (!sameValue(block.style[key], origin.style[key])) return true
  }
  if (origin.writingMotion && !sameValue(block.writingMotion, origin.writingMotion)) return true
  if (origin.effects && !sameValue(block.effects, origin.effects)) return true
  return false
}

export function resetBlockToTemplateOrigin(
  doc: WriterDocument,
  blockId: string,
  mode: 'position' | 'style' | 'all',
): WriterDocument {
  const block = doc.blocks.find((b) => b.id === blockId)
  const origin = block?.templateOrigin
  if (!block || !origin) return doc

  const next = updateBlocksByIds(doc, [blockId], (b) => {
    if (!b.templateOrigin) return b
    return {
      ...b,
      ...(mode === 'position' || mode === 'all'
        ? { blockTransform: { ...b.templateOrigin.blockTransform } }
        : {}),
      ...(mode === 'style' || mode === 'all'
        ? {
            style: cloneStyle({ ...b.style, ...b.templateOrigin.style }),
            ...(b.templateOrigin.writingMotion
              ? { writingMotion: cloneMotion(b.templateOrigin.writingMotion) }
              : {}),
            ...(b.templateOrigin.effects
              ? { effects: cloneEffects(b.templateOrigin.effects) }
              : {}),
          }
        : {}),
    }
  })

  return next === doc ? doc : { ...next, book: touchBookModified(next.book) }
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
    const block = cloneBlock(b, { offset: false, newSeed: true, pageId: newPageId })
    return {
      ...block,
      templateSlot: b.templateSlot,
      templateOrigin: {
        blockTransform: { ...block.blockTransform },
        style: cloneStyle(block.style),
        writingMotion: cloneMotion(block.writingMotion),
        effects: cloneEffects(block.effects),
      },
    }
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
