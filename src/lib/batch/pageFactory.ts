/**
 * Page factory — Phase E3.
 *
 * Creates a DocumentPage + WriterTextBlock from a normalized CSV row.
 * This is the shared step used by both CSV import and batch export.
 * The only difference between the two workflows is what happens after this call.
 *
 * Determinism: motion seed = (templateDoc.layout.seed XOR rowIndex) so that
 * two runs with the same CSV + template produce identical pages.
 */

import type { DocumentPage, WriterDocument, WriterTextBlock } from '@/lib/document/types'
import { createDefaultTextBlock } from '@/lib/document/blocks'
import { normalizeDocumentPage } from '@/lib/document/pages'
import type { CsvNormalizedRow } from './csvParse'

export type PageFromRowOptions = {
  /** Source of book.defaults, page size, paper, motion/effects defaults. */
  templateDoc: WriterDocument
  /** Deterministic ID prefix — import uses timestamp-based prefix; batch uses rowIndex. */
  idPrefix: string
}

export type CreatedPageWithBlock = {
  page: DocumentPage
  block: WriterTextBlock
}

/**
 * Build one DocumentPage + one WriterTextBlock from a normalized row.
 * Block style seeds from book.defaults; per-field overrides (fontId, penId,
 * writer, text) are applied when provided in the row.
 */
export function createPageFromRow(
  row: CsvNormalizedRow,
  opts: PageFromRowOptions,
): CreatedPageWithBlock {
  const { templateDoc, idPrefix } = opts
  const { rowIndex } = row

  const pageId = `${idPrefix}-page-${rowIndex}`
  const blockId = `${idPrefix}-block-${rowIndex}`

  // Determine the total number of existing pages so we can name the new one.
  const pageNumber = templateDoc.pages.length + rowIndex

  const page = normalizeDocumentPage(
    {
      id: pageId,
      name: row.writer ? `${row.writer} — ${rowIndex}` : `Page ${pageNumber}`,
      pageNumber,
      paperOverrides: templateDoc.pages[0]?.paperOverrides,
    },
    pageNumber - 1,
  )

  // Derive motion seed deterministically so the same CSV row always produces the same output.
  const motionSeed = deterministicSeed(templateDoc.layout.seed, rowIndex)

  // Base the block style on the book defaults + active-block style fallback.
  const activeBlock = templateDoc.blocks.find((b) => b.id === templateDoc.activeBlockId)

  const block = createDefaultTextBlock(pageId, {
    id: blockId,
    text: row.text,
    style: {
      fontId: row.fontId ?? activeBlock?.style.fontId ?? templateDoc.book.defaults.fontId,
      penId: row.penId ?? activeBlock?.style.penId ?? templateDoc.book.defaults.penId,
      textDirection: activeBlock?.style.textDirection ?? 'rtl',
      writingAngleDeg: activeBlock?.style.writingAngleDeg ?? 0,
      inkColor: activeBlock?.style.inkColor ?? templateDoc.layout.inkColor,
      fontSize: activeBlock?.style.fontSize ?? templateDoc.layout.fontSize,
      penPressure: activeBlock?.style.penPressure ?? templateDoc.layout.penPressure,
    },
    writingMotion: activeBlock
      ? { ...activeBlock.writingMotion, seed: motionSeed }
      : { ...(templateDoc.writingMotion), seed: motionSeed },
    effects: activeBlock?.effects,
    writer: row.writer,
  })

  return { page, block }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** XOR-based deterministic seed so (seed, rowIndex) → unique number. */
function deterministicSeed(baseSeed: number, rowIndex: number): number {
  // Simple but stable: mix baseSeed and rowIndex with a prime multiplier.
  return ((baseSeed ^ (rowIndex * 2654435761)) >>> 0)
}
