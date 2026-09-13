/**
 * Page creation, normalization, and manipulation.
 */
import { touchBookModified, createDefaultBookMeta } from './book'
import { cloneBlock } from './blocks'
import type {
  DocumentPage,
  WriterDocument,
} from './types'
import type { BookMeta } from './book'
import { createId } from './blocks'


export function normalizeDocumentPage(
  raw: Partial<DocumentPage> & { id: string },
  index: number,
): DocumentPage {
  return {
    id: raw.id,
    name: raw.name ?? `Page ${index + 1}`,
    pageNumber: raw.pageNumber ?? index + 1,
    locked: raw.locked ?? false,
    visible: raw.visible !== false,
    paperOverrides: raw.paperOverrides,
    guidesOverrides: raw.guidesOverrides,
  }
}

export function renumberPages(pages: DocumentPage[]): DocumentPage[] {
  return pages.map((p, i) => ({ ...p, pageNumber: i + 1 }))
}

export function duplicatePage(doc: WriterDocument, pageId: string): WriterDocument {
  const page = doc.pages.find((p) => p.id === pageId)
  if (!page) return doc
  const newPageId = createId('page')
  const idx = doc.pages.findIndex((p) => p.id === pageId)
  const newPage = normalizeDocumentPage(
    { ...page, id: newPageId, name: `${page.name} copy`, locked: false },
    idx + 1,
  )
  const sourceBlocks = doc.blocks.filter((b) => b.pageId === pageId)
  const cloned = sourceBlocks.map((b) =>
    cloneBlock(b, { offset: false, newSeed: true, pageId: newPageId }),
  )
  const pages = [...doc.pages]
  pages.splice(idx + 1, 0, newPage)
  return {
    ...doc,
    pages: renumberPages(pages),
    blocks: [...doc.blocks, ...cloned],
    book: touchBookModified(doc.book),
  }
}

export function movePage(doc: WriterDocument, pageId: string, direction: -1 | 1): WriterDocument {
  const idx = doc.pages.findIndex((p) => p.id === pageId)
  if (idx < 0) return doc
  const target = idx + direction
  if (target < 0 || target >= doc.pages.length) return doc
  const pages = [...doc.pages]
  const [item] = pages.splice(idx, 1)
  if (!item) return doc
  pages.splice(target, 0, item)
  return { ...doc, pages: renumberPages(pages), book: touchBookModified(doc.book) }
}

export function reorderPages(doc: WriterDocument, orderedIds: string[]): WriterDocument {
  if (orderedIds.length !== doc.pages.length) return doc
  const byId = new Map(doc.pages.map((p) => [p.id, p]))
  if (!orderedIds.every((id) => byId.has(id))) return doc
  if (orderedIds.every((id, i) => doc.pages[i]?.id === id)) return doc

  return {
    ...doc,
    pages: renumberPages(orderedIds.map((id) => byId.get(id)!)),
    book: touchBookModified(doc.book),
  }
}

export function renamePage(doc: WriterDocument, pageId: string, name: string): WriterDocument {
  const pages = doc.pages.map((p) =>
    p.id === pageId ? { ...p, name: name.trim() || p.name } : p,
  )
  return { ...doc, pages, book: touchBookModified(doc.book) }
}

export function setPageLocked(
  doc: WriterDocument,
  pageId: string,
  locked: boolean,
): WriterDocument {
  const pages = doc.pages.map((p) => (p.id === pageId ? { ...p, locked } : p))
  return { ...doc, pages, book: touchBookModified(doc.book) }
}

export function setPageVisible(
  doc: WriterDocument,
  pageId: string,
  visible: boolean,
): WriterDocument {
  const pages = doc.pages.map((p) => (p.id === pageId ? { ...p, visible } : p))
  return { ...doc, pages, book: touchBookModified(doc.book) }
}

export function isPageLocked(doc: WriterDocument, pageId?: string): boolean {
  const pid = pageId ?? doc.activePageId
  return Boolean(doc.pages.find((p) => p.id === pid)?.locked)
}

export function copyBlocksToPage(
  doc: WriterDocument,
  sourcePageId: string,
  targetPageId: string,
  blockIds?: string[],
): WriterDocument {
  if (!doc.pages.some((p) => p.id === targetPageId)) return doc
  const idSet = blockIds?.length ? new Set(blockIds) : null
  const source = doc.blocks.filter(
    (b) => b.pageId === sourcePageId && (!idSet || idSet.has(b.id)),
  )
  if (!source.length) return doc
  const cloned = source.map((b) =>
    cloneBlock(b, { offset: true, newSeed: true, pageId: targetPageId }),
  )
  return { ...doc, blocks: [...doc.blocks, ...cloned], book: touchBookModified(doc.book) }
}

/**
 * Reorder blocks on a page by z-layer. `orderedIds` is front-to-back (index 0 = highest zIndex).
 */
export function reorderBlocksOnPage(
  doc: WriterDocument,
  pageId: string,
  orderedIds: string[],
): WriterDocument {
  const pageBlocks = doc.blocks.filter((b) => b.pageId === pageId)
  if (orderedIds.length !== pageBlocks.length) return doc
  const idSet = new Set(orderedIds)
  if (!pageBlocks.every((b) => idSet.has(b.id))) return doc
  const zById = new Map(orderedIds.map((id, i) => [id, orderedIds.length - i]))
  return {
    ...doc,
    blocks: doc.blocks.map((b) =>
      b.pageId === pageId && zById.has(b.id) ? { ...b, zIndex: zById.get(b.id)! } : b,
    ),
    book: touchBookModified(doc.book),
  }
}

/**
 * Reorder blocks on a page in document/write order.
 * `orderedIds` is top-to-bottom (index 0 = writes first).
 */
export function reorderBlocksDocumentOrder(
  doc: WriterDocument,
  pageId: string,
  orderedIds: string[],
): WriterDocument {
  const pageBlocks = doc.blocks.filter((b) => b.pageId === pageId)
  if (orderedIds.length !== pageBlocks.length) return doc
  const byId = new Map(pageBlocks.map((b) => [b.id, b]))
  if (!orderedIds.every((id) => byId.has(id))) return doc
  if (orderedIds.every((id, i) => pageBlocks[i]?.id === id)) return doc

  const orderedPageBlocks = orderedIds.map((id) => byId.get(id)!)
  let inserted = false
  const nextBlocks = doc.blocks.reduce<typeof doc.blocks>((acc, b) => {
    if (b.pageId !== pageId) {
      acc.push(b)
    } else if (!inserted) {
      acc.push(...orderedPageBlocks)
      inserted = true
    }
    return acc
  }, [])

  return { ...doc, blocks: nextBlocks, writingOrder: 'custom', book: touchBookModified(doc.book) }
}

export function updateBookMeta(
  doc: WriterDocument,
  partial: Partial<BookMeta> & { defaults?: Partial<BookMeta['defaults']> },
): WriterDocument {
  const book = createDefaultBookMeta({
    ...doc.book,
    ...partial,
    defaults: { ...doc.book.defaults, ...partial.defaults },
    id: doc.book.id,
    createdAt: doc.book.createdAt,
  })
  return {
    ...doc,
    book: touchBookModified(book),
    docName: partial.title
      ? `${partial.title.replace(/\.wrdoc$/i, '')}.wrdoc`
      : doc.docName,
  }
}
